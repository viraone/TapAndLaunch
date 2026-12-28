import { checkWorkerAuthorization } from "@/lib/client-requests/worker";
import { claimDesktopJobs } from "@/lib/desktop/jobs";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * The MacBook's queue: desktop jobs it has not started yet. Authorized by its own key.
 */
export async function GET(request: Request) {
  const refused = checkWorkerAuthorization(request);
  if (refused) return refused;

  try {
    const jobs = await claimDesktopJobs(createAdminClient());
    return Response.json({ jobs });
  } catch (error) {
    console.error("desktop job worker list failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "Couldn't list desktop jobs." }, { status: 500 });
  }
}
