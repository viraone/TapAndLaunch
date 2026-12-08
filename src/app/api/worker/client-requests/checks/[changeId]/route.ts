import { createAdminClient } from "@/lib/supabase/admin";
import { recordCheck } from "@/lib/client-requests/checks";
import { checkWorkerAuthorization } from "@/lib/client-requests/worker";

type Params = Promise<{ changeId: string }>;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MAX_SCREENSHOT_CHARS = 3_000_000;

export const dynamic = "force-dynamic";

/**
 * The worker reports the result of checking one change: whether the change is visible, plus an optional base64
 * JPEG screenshot as proof. The screenshot is size-capped and its magic bytes are verified before it is decoded,
 * so only a real JPEG is ever stored.
 */
export async function POST(request: Request, context: { params: Params }) {
  const refused = checkWorkerAuthorization(request);
  if (refused) return refused;

  const { changeId } = await context.params;
  if (!UUID_PATTERN.test(changeId)) return Response.json({ error: "Not found" }, { status: 404 });

  const body = await request.json().catch(() => null);
  const found = body?.found;
  if (typeof found !== "boolean") return Response.json({ error: "Expected { found, screenshot? }." }, { status: 400 });

  let bytes: Buffer | null = null;
  const screenshot = body?.screenshot;
  if (typeof screenshot === "string" && screenshot.length > 0) {
    if (screenshot.length > MAX_SCREENSHOT_CHARS) return Response.json({ error: "Screenshot too large" }, { status: 400 });
    bytes = Buffer.from(screenshot, "base64");
    if (!(bytes[0] === 0xff && bytes[1] === 0xd8)) return Response.json({ error: "Screenshot must be a JPEG" }, { status: 400 });
  }

  try {
    const outcome = await recordCheck(createAdminClient(), changeId, { found, screenshot: bytes });
    if (!outcome.ok) return Response.json({ error: outcome.error }, { status: outcome.status });
    return Response.json({ ok: true, status: outcome.status });
  } catch (error) {
    console.error("client checks worker record failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "Something went wrong. Try again." }, { status: 500 });
  }
}
