import { createAdminClient } from "@/lib/supabase/admin";
import { listChecks } from "@/lib/client-requests/checks";
import { checkWorkerAuthorization } from "@/lib/client-requests/worker";

export const dynamic = "force-dynamic";

/**
 * The worker asks which changes still need a visual check. Only the worker (see `checkWorkerAuthorization`) may
 * call this; the list is whatever `listChecks` decides is due.
 */
export async function GET(request: Request) {
  const refused = checkWorkerAuthorization(request);
  if (refused) return refused;

  try {
    const checks = await listChecks(createAdminClient());
    return Response.json({ checks });
  } catch (error) {
    console.error("client checks worker list failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "Something went wrong. Try again." }, { status: 500 });
  }
}
