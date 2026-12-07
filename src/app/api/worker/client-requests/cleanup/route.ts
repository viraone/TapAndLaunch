import { checkWorkerAuthorization, cleanupClientFiles } from "@/lib/client-requests/worker";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * One cleanup pass, called by the Studio after its archive pass. Archived requests older than seven days lose their
 * Supabase objects; abandoned uploads older than 24 hours lose their row. A row that is not archived never qualifies.
 */
export async function POST(request: Request) {
  const refused = checkWorkerAuthorization(request);
  if (refused) return refused;

  try {
    const counts = await cleanupClientFiles();
    return Response.json({ ok: true, ...counts });
  } catch (error) {
    console.error("client request worker cleanup failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "Couldn't run the cleanup." }, { status: 500 });
  }
}
