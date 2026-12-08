import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAppEditor } from "@/lib/org";
import { hasRecentReplyEmail, loadOwnerThread } from "@/lib/client-requests/chat";
import { CLIENT_REPLY_MAX_BODY, isClientRequestsApp } from "@/lib/client-requests/config";
import { notifyClientReply } from "@/lib/client-requests/notify";
import { siteOrigin } from "@/lib/site";

type Params = Promise<{ appId: string }>;

const Schema = z.object({
  body: z
    .string()
    .trim()
    .min(1)
    .max(CLIENT_REPLY_MAX_BODY)
    .refine((value) => !value.includes("\u0000"), "That reply didn't look right."),
});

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
 * The client gets an email only when the link has a `client_email` and no reply of this link was already announced in
 * the last ten minutes. A failed email never fails the reply.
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

  const parsed = Schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json(
      { error: `Write a reply under ${CLIENT_REPLY_MAX_BODY.toLocaleString("en-US")} characters.` },
      { status: 400 }
    );
  }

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

  const { data: reply, error: insertError } = await admin
    .from("client_replies")
    .insert({ app_id: appId, link_id: link.id, body: parsed.data.body })
    .select("id, body, created_at")
    .single();
  if (insertError || !reply) {
    console.error("client reply insert failed:", insertError?.message ?? "no row");
    return Response.json({ error: "Couldn't send that reply. Try again." }, { status: 500 });
  }

  if (link.client_email) {
    try {
      const recentlyEmailed = await hasRecentReplyEmail(link.id, reply.id, admin);
      if (!recentlyEmailed) {
        const { data: app } = await admin.from("apps").select("name").eq("id", appId).maybeSingle();
        await notifyClientReply({
          appName: app?.name ?? "your web person",
          to: link.client_email,
          chatUrl: `${siteOrigin()}/request/${link.token}`,
        });
      }
    } catch (error) {
      // The reply is saved and visible in the dashboard; an email problem must not undo that.
      console.error("client reply email failed:", error instanceof Error ? error.message : error);
    }
  }

  return Response.json({
    reply: { id: reply.id, body: reply.body, createdAt: reply.created_at },
  });
}
