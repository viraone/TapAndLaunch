import { archiveWorkerRequest, checkWorkerAuthorization, parseArchiveBody } from "@/lib/client-requests/worker";

type Params = Promise<{ requestId: string }>;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const dynamic = "force-dynamic";

/**
 * The Studio confirms it saved every file of one request. The list in the body must be exactly the row's files
 * (same paths, same sizes); only then is `archived_at` set. Repeating the call is a success.
 */
export async function POST(request: Request, context: { params: Params }) {
  const refused = checkWorkerAuthorization(request);
  if (refused) return refused;

  const { requestId } = await context.params;
  if (!UUID_PATTERN.test(requestId)) return Response.json({ error: "Not found" }, { status: 404 });

  const files = parseArchiveBody(await request.json().catch(() => null));
  if (!files) {
    return Response.json({ error: "Expected { files: [{ path, size }] }." }, { status: 400 });
  }

  try {
    const outcome = await archiveWorkerRequest(requestId, files);
    if (!outcome.ok) return Response.json({ error: outcome.error }, { status: outcome.status });
    return Response.json({ ok: true, already: outcome.already });
  } catch (error) {
    console.error("client request worker archive failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "Couldn't mark that request as archived." }, { status: 500 });
  }
}
