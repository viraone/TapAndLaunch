import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAppEditor } from "@/lib/org";
import {
  CLIENT_REQUEST_BUCKET,
  CLIENT_REQUEST_MAX_FILE_BYTES,
  isAllowedClientRequestType,
  isClientRequestsApp,
} from "@/lib/client-requests/config";
import { parseClientRequestFiles } from "@/lib/client-requests/paths";
import { emailClientReplyOnce } from "@/lib/client-requests/reply";

type Params = Promise<{ appId: string; replyId: string }>;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function invalidFile(error: string) {
  return Response.json({ error }, { status: 400 });
}

/**
 * Finishes one owner reply with files. The only files it will accept are the exact server-chosen paths stored on that
 * reply row; each object must really exist in the private bucket with the declared size and an allowed type. The row
 * is then flipped from `uploading` to `sent` with a single conditional update, so a repeated submit cannot send a
 * second email, and only after that is the client emailed (a failed send never fails the reply). A reply that carries a `scheduled_for` time is flipped to `scheduled` instead, and the cron sends and emails it later.
 */
export async function POST(_request: Request, context: { params: Params }) {
  const { appId, replyId } = await context.params;
  if (!isClientRequestsApp(appId)) return Response.json({ error: "Not found" }, { status: 404 });
  if (!UUID_PATTERN.test(replyId)) return Response.json({ error: "Not found" }, { status: 404 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Sign in first" }, { status: 401 });
  if (!(await isAppEditor(supabase, appId))) return Response.json({ error: "You can't edit this app" }, { status: 403 });

  const admin = createAdminClient();
  const { data: link, error: linkError } = await admin
    .from("client_request_links")
    .select("id, token, client_email")
    .eq("app_id", appId)
    .is("revoked_at", null)
    .maybeSingle();
  if (linkError) {
    console.error("client reply link lookup failed:", linkError.message);
    return Response.json({ error: "Couldn't finish that. Try again." }, { status: 500 });
  }
  if (!link) return Response.json({ error: "This app has no live chat link." }, { status: 404 });

  const { data: row, error: rowError } = await admin
    .from("client_replies")
    .select("*")
    .eq("id", replyId)
    .eq("app_id", appId)
    .eq("link_id", link.id)
    .maybeSingle();
  if (rowError) {
    console.error("client reply lookup failed:", rowError.message);
    return Response.json({ error: "Couldn't finish that. Try again." }, { status: 500 });
  }
  if (!row) return Response.json({ error: "Not found" }, { status: 404 });
  // Already sent: the repeat is a success with no second email.
  if (row.status !== "uploading") return Response.json({ ok: true, already: true });

  const files = parseClientRequestFiles(row.files);
  if (files.length !== (Array.isArray(row.files) ? row.files.length : 0) || files.length === 0) {
    console.error("client reply has malformed files metadata:", row.id);
    return Response.json({ error: "Couldn't finish that. Try again." }, { status: 500 });
  }

  for (const file of files) {
    // Paths on this row were chosen by the replies route; this only guards against a corrupted row.
    if (!file.path.startsWith(`${row.app_id}/${row.id}/`)) {
      console.error("client reply file path outside its reply folder:", row.id);
      return Response.json({ error: "Couldn't finish that. Try again." }, { status: 500 });
    }

    const { data: info, error } = await admin.storage.from(CLIENT_REQUEST_BUCKET).info(file.path);
    if (error || !info) {
      return invalidFile(`"${file.name}" didn't finish uploading. Please try again.`);
    }
    const storedType = (info.contentType ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
    if (!isAllowedClientRequestType(storedType) || storedType !== file.type) {
      return invalidFile(`"${file.name}" isn't a photo or video we can take.`);
    }
    if (
      typeof info.size !== "number" ||
      info.size <= 0 ||
      info.size > CLIENT_REQUEST_MAX_FILE_BYTES ||
      info.size !== file.size
    ) {
      return invalidFile(`"${file.name}" didn't finish uploading. Please try again.`);
    }
  }

  // One conditional update: whichever submit gets here first flips it; every other one sees no row and sends nothing.
  const { data: flipped, error: flipError } = await admin
    .from("client_replies")
    .update({ status: row.scheduled_for ? "scheduled" : "sent" })
    .eq("id", row.id)
    .eq("app_id", appId)
    .eq("link_id", link.id)
    .eq("status", "uploading")
    .select("id, body, created_at")
    .maybeSingle();
  if (flipError) {
    console.error("client reply submit failed:", flipError.message);
    return Response.json({ error: "Couldn't finish that. Try again." }, { status: 500 });
  }
  if (!flipped) {
    const { data: current } = await admin.from("client_replies").select("status").eq("id", row.id).maybeSingle();
    if (current?.status === "sent" || current?.status === "scheduled") return Response.json({ ok: true, already: true });
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  if (row.scheduled_for) {
    // Scheduled: hidden from both chats until the cron sends it, so no email yet.
    return Response.json({
      ok: true,
      scheduled: { id: flipped.id, body: flipped.body, scheduledFor: row.scheduled_for, fileCount: files.length },
    });
  }

  await emailClientReplyOnce(admin, appId, link, row.id);

  return Response.json({
    ok: true,
    reply: { id: flipped.id, body: flipped.body, createdAt: flipped.created_at },
  });
}
