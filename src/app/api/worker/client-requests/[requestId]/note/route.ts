import { parseNoteBody, saveRequestNote } from "@/lib/client-requests/notes";
import { checkWorkerAuthorization } from "@/lib/client-requests/worker";

type Params = Promise<{ requestId: string }>;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const dynamic = "force-dynamic";

/**
 * The Studio stores Qwen's note for one request: a short summary for the owner and an optional draft reply. Only
 * requests whose app is in `CLIENT_REQUEST_APP_IDS` are eligible. The body is those two strings plus an optional
 * `change`, which is only a suggestion and is validated against the site's editable text; the worker can never
 * write to the site. Anything else is rejected so the worker can never write arbitrary fields.
 */
export async function POST(request: Request, context: { params: Params }) {
  const refused = checkWorkerAuthorization(request);
  if (refused) return refused;

  const { requestId } = await context.params;
  if (!UUID_PATTERN.test(requestId)) return Response.json({ error: "Not found" }, { status: 404 });

  const parsed = parseNoteBody(await request.json().catch(() => null));
  if (!parsed) {
    return Response.json(
      { error: "Expected { summary, draft } with a summary of 1-2,000 characters and a draft of 0-4,000." },
      { status: 400 }
    );
  }

  try {
    const outcome = await saveRequestNote(
      requestId,
      parsed.summary,
      parsed.draft,
      undefined,
      undefined,
      parsed.change,
      parsed.kind
    );
    if (!outcome.ok) return Response.json({ error: outcome.error }, { status: outcome.status });
    return Response.json({ ok: true });
  } catch (error) {
    console.error("client notes worker save failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "Couldn't save the note." }, { status: 500 });
  }
}
