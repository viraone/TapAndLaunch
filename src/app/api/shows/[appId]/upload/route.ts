import { NextRequest } from "next/server";
import crypto from "crypto";
import { requireShowManagerAccess } from "@/lib/shows/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  EventMediaUploadSchema,
  EVENT_MEDIA_BUCKET,
  resolveEventMediaExt,
} from "@/lib/shows/validation";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ appId: string }> }
) {
  const { appId } = await params;
  const access = await requireShowManagerAccess(appId);
  if (!access.ok) {
    return Response.json({ error: access.error }, { status: access.status });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = EventMediaUploadSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid upload request" }, { status: 400 });
  }

  const ext = resolveEventMediaExt(parsed.data.name, parsed.data.type);
  if (!ext) {
    return Response.json({ error: "Unsupported media type" }, { status: 400 });
  }

  const path = `${appId}/${parsed.data.kind}/${crypto.randomUUID()}.${ext}`;

  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from(EVENT_MEDIA_BUCKET)
    .createSignedUploadUrl(path, { upsert: false });

  if (error || !data) {
    return Response.json({ error: "Failed to create upload URL" }, { status: 500 });
  }

  const {
    data: { publicUrl },
  } = admin.storage.from(EVENT_MEDIA_BUCKET).getPublicUrl(path);

  return Response.json({
    path,
    token: data.token,
    publicUrl,
    contentType: parsed.data.type,
  });
}
