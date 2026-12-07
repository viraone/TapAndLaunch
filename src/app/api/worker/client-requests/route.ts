import { checkWorkerAuthorization, listWorkerRequests } from "@/lib/client-requests/worker";

export const dynamic = "force-dynamic";

/**
 * The Mac Studio's queue: submitted requests it has not confirmed yet, oldest first. Authorized by its own key, so
 * the Studio never needs a Supabase service-role key.
 */
export async function GET(request: Request) {
  const refused = checkWorkerAuthorization(request);
  if (refused) return refused;

  try {
    const requests = await listWorkerRequests();
    return Response.json({ requests });
  } catch (error) {
    console.error("client request worker list failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "Couldn't list requests." }, { status: 500 });
  }
}
