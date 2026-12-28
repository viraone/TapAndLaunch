import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAppEditor } from "@/lib/org";
import { CLIENT_REQUEST_BUCKET, isClientRequestsApp } from "@/lib/client-requests/config";
import { AiUploadSchema, aiFilePrefix } from "@/lib/client-requests/ai-files";

function safeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

async function guard(appId: string) {
  if (!isClientRequestsApp(appId)) {
    return { error: Response.json({ error: "Not found" }, { status: 404 }) };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return { error: Response.json({ error: "Sign in first" }, { status: 401 }) };
  }

  if (!(await isAppEditor(supabase, appId))) {
    return { error: Response.json({ error: "You can't edit this app" }, { status: 403 }) };
  }

  return { supabase, user };
}

export async function POST(request: Request, { params }: { params: Promise<{ appId: string }> }) {
  const { appId } = await params;
  const guardResult = await guard(appId);
  if ("error" in guardResult) {
    return guardResult.error;
  }

  const { user } = guardResult;

  const parsed = AiUploadSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Please provide valid files to upload." }, { status: 400 });
  }

  const admin = createAdminClient();
  const prefix = aiFilePrefix(appId, user.id);
  const batchId = randomUUID();

  const uploads: { path: string; token: string }[] = [];

  for (let i = 0; i < parsed.data.files.length; i++) {
    const file = parsed.data.files[i];
    const path = `${prefix}${batchId}/${i}-${safeFileName(file.name)}`;

    const { data, error } = await admin.storage
      .from(CLIENT_REQUEST_BUCKET)
      .createSignedUploadUrl(path);

    if (error || !data) {
      return Response.json(
        { error: "Couldn't start the upload. Try again." },
        { status: 500 }
      );
    }

    uploads.push({ path, token: data.token });
  }

  return Response.json({ uploads });
}
