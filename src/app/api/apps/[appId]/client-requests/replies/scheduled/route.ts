import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAppEditor } from "@/lib/org";
import { isClientRequestsApp } from "@/lib/client-requests/config";
import type { ScheduledReplyView } from "@/lib/client-requests/scheduled-types";

type Params = Promise<{ appId: string }>;

export const dynamic = "force-dynamic";

/**
 * The owner replies that are saved but not sent yet (status `scheduled`), soonest first, for the app's live chat link.
 * Editor-only. The client never sees these rows: every chat reader only loads `sent` replies.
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
  const { data: link, error: linkError } = await admin
    .from("client_request_links")
    .select("id")
    .eq("app_id", appId)
    .is("revoked_at", null)
    .maybeSingle();
  if (linkError) {
    console.error("scheduled replies link lookup failed:", linkError.message);
    return Response.json({ error: "Couldn't load scheduled replies." }, { status: 500 });
  }
  if (!link) return Response.json({ scheduled: [] }, { headers: { "Cache-Control": "no-store" } });

  const { data: rows, error } = await admin
    .from("client_replies")
    .select("id, body, files, scheduled_for")
    .eq("app_id", appId)
    .eq("link_id", link.id)
    .eq("status", "scheduled")
    .order("scheduled_for", { ascending: true })
    .limit(20);
  if (error) {
    console.error("scheduled replies lookup failed:", error.message);
    return Response.json({ error: "Couldn't load scheduled replies." }, { status: 500 });
  }

  const scheduled: ScheduledReplyView[] = (rows ?? []).map((row) => ({
    id: row.id,
    body: row.body,
    scheduledFor: row.scheduled_for ?? "",
    fileCount: Array.isArray(row.files) ? row.files.length : 0,
  }));
  return Response.json({ scheduled }, { headers: { "Cache-Control": "no-store" } });
}
