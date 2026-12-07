import { timingSafeEqual } from "node:crypto";
import { runClientFilesCheck } from "@/lib/client-requests/warnings";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Constant-time check of the whole header, including the "Bearer " prefix. A different length never matches. */
function isAuthorized(authorization: string | null, secret: string): boolean {
  const given = Buffer.from(authorization ?? "", "utf8");
  const expected = Buffer.from(`Bearer ${secret}`, "utf8");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Vercel calls this once a day (see vercel.json). It warns the live link's address when a submitted request has waited
 * over 24 hours for a copy, or when client files still in Supabase pass 500 MB. A quiet day sends nothing.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return Response.json({ error: "Not configured" }, { status: 503 });
  }

  if (!isAuthorized(request.headers.get("authorization"), secret)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await runClientFilesCheck();
    return Response.json({ ok: true, ...result });
  } catch (error) {
    console.error("client files check failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "Check failed" }, { status: 500 });
  }
}
