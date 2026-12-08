import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAppEditor } from "@/lib/org";
import { isClientChangesApp } from "@/lib/client-requests/config";
import { actOnChange } from "@/lib/client-requests/changes";

type Params = Promise<{ appId: string; changeId: string }>;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ACTIONS = ["approve", "dismiss", "undo", "retry"];

export const dynamic = "force-dynamic";

/**
 * The owner acts on one pending change: approve it, dismiss it, undo an approved one, or retry a failed one.
 * The action is validated against the fixed set before anything is touched, and the outcome is decided by
 * `actOnChange`, which owns the state machine and returns the status to use on failure.
 */
export async function POST(request: Request, context: { params: Params }) {
  const { appId, changeId } = await context.params;
  if (!isClientChangesApp(appId)) return Response.json({ error: "Not found" }, { status: 404 });
  if (!UUID_PATTERN.test(changeId)) return Response.json({ error: "Not found" }, { status: 404 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Sign in first" }, { status: 401 });
  if (!(await isAppEditor(supabase, appId))) return Response.json({ error: "You can't edit this app" }, { status: 403 });

  const body = await request.json().catch(() => null);
  const action = body?.action;
  if (!ACTIONS.includes(action)) return Response.json({ error: "Unknown action" }, { status: 400 });

  try {
    const admin = createAdminClient();
    const outcome = await actOnChange(admin, appId, changeId, action);
    if (!outcome.ok) return Response.json({ error: outcome.error }, { status: outcome.status });
    return Response.json({ ok: true });
  } catch (error) {
    console.error("client change action failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "Something went wrong. Try again." }, { status: 500 });
  }
}
