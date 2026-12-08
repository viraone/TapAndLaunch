import { listRequestsForNotes } from "@/lib/client-requests/notes";
import { checkWorkerAuthorization } from "@/lib/client-requests/worker";

export const dynamic = "force-dynamic";

/**
 * The Studio's Qwen notes queue: submitted requests in `CLIENT_REQUEST_APP_IDS` that have not been noted yet and
 * carry a message or files, oldest first, at most ten, with up to six earlier messages for context. File names and
 * types only; no signed URLs. Authorized by the same worker key as the file routes.
 */
export async function GET(request: Request) {
  const refused = checkWorkerAuthorization(request);
  if (refused) return refused;

  try {
    const requests = await listRequestsForNotes();
    return Response.json({ requests });
  } catch (error) {
    console.error("client notes worker list failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "Couldn't list requests." }, { status: 500 });
  }
}
