import { checkWorkerAuthorization } from "@/lib/client-requests/worker";
import { listUnscannedFlyerImages } from "@/lib/client-requests/flyer-jobs";

export const dynamic = "force-dynamic";

/**
 * Recent client images that have not been pre-scanned yet by Qwen for is_flyer,
 * show_date, headliners, and features. Pre-scanning never queues or touches the emulator.
 */
export async function GET(request: Request) {
  const refused = checkWorkerAuthorization(request);
  if (refused) return refused;

  try {
    const images = await listUnscannedFlyerImages();
    return Response.json({ images });
  } catch (error) {
    console.error("flyer unscanned list failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "Couldn't list unscanned flyer images." }, { status: 500 });
  }
}
