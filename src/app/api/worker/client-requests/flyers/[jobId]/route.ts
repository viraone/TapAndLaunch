import { z } from "zod";
import { checkWorkerAuthorization } from "@/lib/client-requests/worker";
import { updateFlyerJob } from "@/lib/client-requests/flyer-jobs";

export const dynamic = "force-dynamic";

const UpdateSchema = z.object({
  status: z.enum(["queued", "running", "ready_for_audio", "failed"]),
  showDate: z.string().max(10).nullable().optional(),
  folderPath: z.string().max(500).nullable().optional(),
  flyerFile: z.string().max(260).nullable().optional(),
  captionFile: z.string().max(260).nullable().optional(),
  captionSource: z.enum(["client", "flyer"]).nullable().optional(),
  captionText: z.string().max(4000).nullable().optional(),
  addedNames: z.array(z.string().max(120)).max(20).nullable().optional(),
  suggestedCaption: z.string().max(4000).nullable().optional(),
  error: z.string().max(500).nullable().optional(),
});

/**
 * The MacBook reports progress on one flyer job: status plus whatever result fields it has. Authorized by its own key.
 */
export async function POST(request: Request, context: { params: Promise<{ jobId: string }> }) {
  const refused = checkWorkerAuthorization(request);
  if (refused) return refused;

  const { jobId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid flyer job update." }, { status: 400 });
  }

  const parsed = UpdateSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid flyer job update." }, { status: 400 });
  }

  try {
    const result = await updateFlyerJob(jobId, parsed.data);
    if (!result.ok) {
      return Response.json({ error: result.error }, { status: result.status });
    }
    return Response.json({ job: result.job });
  } catch (error) {
    console.error("flyer job worker update failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "Couldn't update flyer job." }, { status: 500 });
  }
}
