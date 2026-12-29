import { z } from "zod";
import { checkWorkerAuthorization } from "@/lib/client-requests/worker";
import { finishDesktopJob, addDesktopJobProgress } from "@/lib/desktop/jobs";
import { answerDesktopBatch } from "@/lib/desktop/chat";
import { DESKTOP_RESULT_MAX } from "@/lib/desktop/ops";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const FinishSchema = z.object({
  ok: z.boolean(),
  result: z.string().max(DESKTOP_RESULT_MAX),
});

const ProgressSchema = z.object({
  progress: z.string().trim().min(1).max(300),
});

const BodySchema = z.union([FinishSchema, ProgressSchema]);

const JobIdSchema = z.string().uuid();

/**
 * The MacBook reports the result of one desktop job. Authorized by its own key.
 */
export async function POST(request: Request, context: { params: Promise<{ jobId: string }> }) {
  const refused = checkWorkerAuthorization(request);
  if (refused) return refused;

  const { jobId } = await context.params;

  if (!JobIdSchema.safeParse(jobId).success) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Bad request" }, { status: 400 });
  }

  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Bad request" }, { status: 400 });
  }

  try {
    const admin = createAdminClient();

    if ("progress" in parsed.data) {
      const ok = await addDesktopJobProgress(admin, jobId, parsed.data.progress);
      if (!ok) {
        return Response.json({ error: "Job is not running." }, { status: 409 });
      }
      return Response.json({ ok: true });
    }

    const row = await finishDesktopJob(admin, jobId, parsed.data);
    if (!row) {
      return Response.json({ error: "Job is not running." }, { status: 409 });
    }

    try {
      await answerDesktopBatch(admin, row.batch_id);
    } catch (batchError) {
      console.error("desktop batch answer failed:", batchError instanceof Error ? batchError.message : batchError);
    }

    return Response.json({ ok: true });
  } catch (error) {
    console.error("desktop job worker update failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "Couldn't update desktop job." }, { status: 500 });
  }
}
