import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAppEditor } from "@/lib/org";
import { loadOwnerThread } from "@/lib/client-requests/chat";
import { CLIENT_REQUEST_BUCKET, isClientRequestsApp } from "@/lib/client-requests/config";
import { buildStoragePath } from "@/lib/client-requests/paths";
import { emailClientReplyOnce } from "@/lib/client-requests/reply";
import { validateOwnerReply } from "@/lib/client-requests/validation";
import { siteOrigin } from "@/lib/site";

type Params = Promise<{ appId: string }>;

export const dynamic = "force-dynamic";

/**
 * The live conversation for the dashboard's 20-second refresh: editor-only, the current live link only, and the
 * owner's view (status and the private Qwen note included). No live link returns an empty conversation.
 */
export async function GET(_request: Request, context: { params: Params }) {
  const { appId } = await context.params;
  if (!isClientRequestsApp(appId)) return Response.json({ error: "Not found" }, { status: 404 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Sign in first" }, { status: 401 });
  if (!(await isAppEditor(supabase, appId))) return Response.json({ error: "You can't edit this app" }, { status: 403 });

  const admin = createAdminClient();
  const { data: link, error } = await admin
    .from("client_request_links")
    .select("id, token, client_name, client_email, created_at")
    .eq("app_id", appId)
    .is("revoked_at", null)
    .maybeSingle();
  if (error) {
    console.error("client chat link lookup failed:", error.message);
    return Response.json({ error: "Couldn't load the chat." }, { status: 500 });
  }
  if (!link) return Response.json({ link: null, messages: [] }, { headers: { "Cache-Control": "no-store" } });

  try {
    const messages = await loadOwnerThread(link.id, admin);
    return Response.json(
      {
        link: {
          id: link.id,
          clientName: link.client_name,
          clientEmail: link.client_email,
          createdAt: link.created_at,
          url: `${siteOrigin()}/request/${link.token}`,
        },
        messages,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("client chat lookup failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "Couldn't load the chat." }, { status: 500 });
  }
}

/**
 * Sends one owner reply into the app's current conversation. Editor-only, like the link itself, and it always writes
 * to the live link: after a replacement there is exactly one conversation, and it is the new one.
 *
 * A text-only reply is saved as `sent` and returned in this one call. A reply with files is saved as `uploading` with
 * server-chosen paths, and the response carries one signed upload URL per file; the browser uploads straight to
 * Supabase, then calls the submit route, which verifies the objects, flips the row to `sent` and only then emails the
 * client. The client is emailed at most once per ten-minute window; a failed email never fails the reply. A reply with a `scheduledFor` time is saved as `scheduled` (or `uploading` first, when it has files) and nobody is emailed until the cron sends it.
 */
export async function POST(request: Request, context: { params: Params }) {
  const { appId } = await context.params;
  if (!isClientRequestsApp(appId)) return Response.json({ error: "Not found" }, { status: 404 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Sign in first" }, { status: 401 });
  if (!(await isAppEditor(supabase, appId))) return Response.json({ error: "You can't edit this app" }, { status: 403 });

  const parsed = validateOwnerReply(await request.json().catch(() => null));
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });

  const admin = createAdminClient();
  const { data: link, error: linkError } = await admin
    .from("client_request_links")
    .select("id, token, client_email")
    .eq("app_id", appId)
    .is("revoked_at", null)
    .maybeSingle();
  if (linkError) {
    console.error("client reply link lookup failed:", linkError.message);
    return Response.json({ error: "Couldn't send that reply. Try again." }, { status: 500 });
  }
  if (!link) return Response.json({ error: "This app has no live chat link." }, { status: 404 });

  const replyId = randomUUID();
  const files = parsed.files.map((file, index) => ({
    path: buildStoragePath(appId, replyId, index, file.name),
    name: file.name,
    type: file.type,
    size: file.size,
  }));
  const scheduledFor = parsed.scheduledFor ?? null;
  const status = files.length > 0 ? "uploading" : scheduledFor ? "scheduled" : "sent";

  const { data: reply, error: insertError } = await admin
    .from("client_replies")
    .insert({ id: replyId, app_id: appId, link_id: link.id, body: parsed.body, files, status, scheduled_for: scheduledFor })
    .select("id, body, created_at")
    .single();
  if (insertError || !reply) {
    console.error("client reply insert failed:", insertError?.message ?? "no row");
    return Response.json({ error: "Couldn't send that reply. Try again." }, { status: 500 });
  }

  if (files.length === 0) {
    if (scheduledFor) {
      // Scheduled: saved but hidden from both chats until the cron sends it, so no email yet.
      return Response.json({ scheduled: { id: reply.id, body: reply.body, scheduledFor, fileCount: 0 } });
    }
    await emailClientReplyOnce(admin, appId, link, reply.id);
    return Response.json({
      reply: { id: reply.id, body: reply.body, createdAt: reply.created_at, files: [] },
    });
  }

  const uploads: { path: string; token: string; signedUrl: string; name: string; type: string }[] = [];
  for (const file of files) {
    const { data, error } = await admin.storage.from(CLIENT_REQUEST_BUCKET).createSignedUploadUrl(file.path);
    if (error || !data) {
      // No upload can finish, so the half-made row is removed instead of waiting for the abandoned cleanup.
      await admin.from("client_replies").delete().eq("id", replyId).eq("status", "uploading");
      console.error("client reply signed upload failed:", error?.message ?? "no data");
      return Response.json({ error: "Couldn't start the upload. Try again." }, { status: 500 });
    }
    uploads.push({ path: file.path, token: data.token, signedUrl: data.signedUrl, name: file.name, type: file.type });
  }

  return Response.json({ replyId, uploads });
}
