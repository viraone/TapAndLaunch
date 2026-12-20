import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isAppEditor } from "@/lib/org";
import { isClientFlyerApp } from "@/lib/client-requests/config";
import { queueFlyerJob } from "@/lib/client-requests/flyer-jobs";

type Params = Promise<{ appId: string; requestId: string }>;

const Schema = z.object({
  fileIndex: z.number().int().min(0).default(0),
  captionChoice: z.enum(["reuse", "add_names", "new"]).nullable().optional(),
  replacesJobId: z.string().uuid().nullable().optional(),
});

/** Queue one client flyer image to be staged on the owner's MacBook emulator. Editor-only. */
export async function POST(request: Request, context: { params: Params }) {
  const { appId, requestId } = await context.params;
  if (!isClientFlyerApp(appId)) return Response.json({ error: "Not found." }, { status: 404 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Sign in first" }, { status: 401 });
  if (!(await isAppEditor(supabase, appId))) return Response.json({ error: "You can't edit this app" }, { status: 403 });

  const parsed = Schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });

  try {
    const result = await queueFlyerJob(appId, requestId, parsed.data.fileIndex, undefined, {
      captionChoice: parsed.data.captionChoice,
      replacesJobId: parsed.data.replacesJobId,
    });
    if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
    return Response.json({ job: result.job, created: result.created }, { status: result.created ? 201 : 200 });
  } catch (error) {
    console.error("flyer job queue failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "Couldn't queue that flyer." }, { status: 500 });
  }
}
