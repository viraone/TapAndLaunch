import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAppEditor } from "@/lib/org";
import { CLIENT_REQUEST_BUCKET, isClientRequestsApp } from "@/lib/client-requests/config";
import { parseClientRequestFiles } from "@/lib/client-requests/paths";

type Params = Promise<{ appId: string; replyId: string }>;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Cancels one owner reply that is still waiting to be sent. Editor-only. The delete is conditional on the row still
 * being `scheduled`, so a reply the cron already sent is never removed from the chat; that case answers 409. The
 * reply's uploaded files are removed too; a failed file cleanup is logged and does not fail the cancel.
 */
export async function DELETE(_request: Request, context: { params: Params }) {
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
  const { data: removed, error } = await admin
    .from("client_replies")
    .delete()
    .eq("id", replyId)
    .eq("app_id", appId)
    .eq("status", "scheduled")
    .select("id, files")
    .maybeSingle();
  if (error) {
    console.error("scheduled reply cancel failed:", error.message);
    return Response.json({ error: "Couldn't cancel that. Try again." }, { status: 500 });
  }
  if (!removed) {
    return Response.json({ error: "That reply was already sent or cancelled." }, { status: 409 });
  }

  const paths = parseClientRequestFiles(removed.files).map((file) => file.path);
  if (paths.length > 0) {
    const { error: removeError } = await admin.storage.from(CLIENT_REQUEST_BUCKET).remove(paths);
    if (removeError) console.error("cancelled reply files cleanup failed:", removeError.message);
  }

  return Response.json({ ok: true });
}
