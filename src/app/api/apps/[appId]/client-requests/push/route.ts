import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAppEditor } from "@/lib/org";
import { isClientChangesApp } from "@/lib/client-requests/config";
import { parseSubscription, removeOwnerSubscription, saveOwnerSubscription } from "@/lib/client-requests/owner-push";

type Params = Promise<{ appId: string }>;

export const dynamic = "force-dynamic";

/**
 * Turns on push notifications for the signed-in owner of this app. The body is a raw PushSubscription; it is
 * validated and normalized by `parseSubscription` before anything is stored, so a malformed subscription never
 * reaches the database.
 */
export async function POST(request: Request, context: { params: Params }) {
  const { appId } = await context.params;
  if (!isClientChangesApp(appId)) return Response.json({ error: "Not found" }, { status: 404 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Sign in first" }, { status: 401 });
  if (!(await isAppEditor(supabase, appId))) return Response.json({ error: "You can't edit this app" }, { status: 403 });

  const sub = parseSubscription(await request.json().catch(() => null));
  if (!sub) return Response.json({ error: "Bad subscription" }, { status: 400 });

  const admin = createAdminClient();
  const saved = await saveOwnerSubscription(admin, appId, user.id, sub);
  if (!saved) return Response.json({ error: "Couldn't turn on notifications." }, { status: 500 });
  return Response.json({ ok: true });
}

/**
 * Turns off push notifications for the signed-in owner by removing the subscription with the given endpoint.
 */
export async function DELETE(request: Request, context: { params: Params }) {
  const { appId } = await context.params;
  if (!isClientChangesApp(appId)) return Response.json({ error: "Not found" }, { status: 404 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Sign in first" }, { status: 401 });
  if (!(await isAppEditor(supabase, appId))) return Response.json({ error: "You can't edit this app" }, { status: 403 });

  const body = await request.json().catch(() => null);
  const endpoint = body?.endpoint;
  if (typeof endpoint !== "string") return Response.json({ error: "Bad subscription" }, { status: 400 });

  const admin = createAdminClient();
  await removeOwnerSubscription(admin, appId, user.id, endpoint);
  return Response.json({ ok: true });
}
