import { NextResponse } from "next/server";
import { databaseAnswers, healthReport } from "@/lib/health";
import { deployId } from "@/lib/pwa/service-worker";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/** For an uptime checker: 200 while the site and its database answer, 503 when the database does not. Public, so it
 *  says nothing private: only ok or down, and the release that is already named in every app's service worker. */
export async function GET() {
  const ok = await databaseAnswers(async () => {
    const { error } = await createAdminClient().from("apps").select("id").limit(1).abortSignal(AbortSignal.timeout(4000));
    return !error;
  }, Date.now());
  return NextResponse.json(healthReport(ok, deployId()), { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
