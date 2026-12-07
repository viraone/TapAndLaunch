import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAppEditor } from "@/lib/org";
import { isClientRequestsApp } from "@/lib/client-requests/config";

type Params = Promise<{ appId: string; requestId: string }>;

const Schema = z.object({ status: z.enum(["new", "done"]) });

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Marks one request done, or reopens it. Editor-only, and only a request that actually belongs to this app. */
export async function PATCH(request: Request, context: { params: Params }) {
  const { appId, requestId } = await context.params;
  if (!isClientRequestsApp(appId)) return Response.json({ error: "Not found" }, { status: 404 });
  if (!UUID_PATTERN.test(requestId)) return Response.json({ error: "Not found" }, { status: 404 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Sign in first" }, { status: 401 });
  if (!(await isAppEditor(supabase, appId))) return Response.json({ error: "You can't edit this app" }, { status: 403 });

  const parsed = Schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("client_requests")
    .update({ status: parsed.data.status })
    .eq("id", requestId)
    .eq("app_id", appId)
    .in("status", ["new", "done"])
    .select("id, status")
    .maybeSingle();
  if (error) {
    console.error("client request status update failed:", error.message);
    return Response.json({ error: "Couldn't update that. Try again." }, { status: 500 });
  }
  if (!data) return Response.json({ error: "Not found" }, { status: 404 });

  return Response.json({ request: data });
}
