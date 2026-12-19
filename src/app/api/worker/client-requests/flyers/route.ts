import { checkWorkerAuthorization } from "@/lib/client-requests/worker";
import { listQueuedFlyerJobs } from "@/lib/client-requests/flyer-jobs";

export const dynamic = "force-dynamic";

/**
 * The MacBook's queue: flyer jobs it has not started yet, oldest first. Authorized by its own key, so the MacBook
 * never needs a Supabase service-role key.
 */
export async function GET(request: Request) {
  const refused = checkWorkerAuthorization(request);
  if (refused) return refused;

  try {
    const jobs = await listQueuedFlyerJobs();
    return Response.json({ jobs });
  } catch (error) {
    console.error("flyer job worker list failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "Couldn't list flyer jobs." }, { status: 500 });
  }
}
