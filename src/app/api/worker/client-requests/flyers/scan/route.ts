import { z } from "zod";
import { checkWorkerAuthorization } from "@/lib/client-requests/worker";
import { saveFlyerScan } from "@/lib/client-requests/flyer-jobs";

export const dynamic = "force-dynamic";

const ScanSchema = z
  .object({
    appId: z.string().uuid(),
    requestId: z.string().uuid(),
    fileIndex: z.number().int().min(0),
    isFlyer: z.boolean().optional(),
    showDate: z.string().max(10).nullable().optional(),
    headliners: z.array(z.string().max(120)).max(20).optional(),
    features: z.array(z.string().max(120)).max(20).optional(),
    scanFailed: z.boolean().optional(),
    error: z.string().max(400).nullable().optional(),
  })
  .refine((data) => data.scanFailed === true || typeof data.isFlyer === "boolean", {
    message: "isFlyer is required unless scanFailed is true.",
  });

/** Save pre-scan metadata for a client image without queuing or touching the emulator. */
export async function POST(request: Request) {
  const refused = checkWorkerAuthorization(request);
  if (refused) return refused;

  const parsed = ScanSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid flyer scan result." }, { status: 400 });
  }

  try {
    const result = await saveFlyerScan(parsed.data);
    if (!result.ok) {
      return Response.json({ error: result.error }, { status: result.status });
    }
    return Response.json({ job: result.job });
  } catch (error) {
    console.error("flyer scan save failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "Couldn't save flyer scan." }, { status: 500 });
  }
}
