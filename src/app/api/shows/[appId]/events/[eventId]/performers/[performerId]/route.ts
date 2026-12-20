import { NextRequest } from "next/server";
import { requireShowManagerAccess } from "@/lib/shows/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { UpdatePerformerSchema } from "@/lib/shows/validation";
import type { ShowPerformerView } from "@/lib/shows/types";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ appId: string; eventId: string; performerId: string }> }
) {
  const { appId, eventId, performerId } = await params;
  const access = await requireShowManagerAccess(appId);
  if (!access.ok) {
    return Response.json({ error: access.error }, { status: access.status });
  }

  const body = await request.json().catch(() => null);
  if (!body) {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = UpdatePerformerSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: parsed.error.message }, { status: 400 });
  }

  const admin = createAdminClient();
  const updateData: {
    name?: string;
    role?: string | null;
    bio?: string | null;
    instagram?: string | null;
    photo_url?: string | null;
    position?: number;
  } = {};

  if (parsed.data.name !== undefined && parsed.data.name !== null) {
    updateData.name = parsed.data.name;
  }
  if (parsed.data.role !== undefined) {
    updateData.role = parsed.data.role === "" ? null : parsed.data.role;
  }
  if (parsed.data.bio !== undefined) {
    updateData.bio = parsed.data.bio === "" ? null : parsed.data.bio;
  }
  if (parsed.data.instagram !== undefined) {
    updateData.instagram = parsed.data.instagram;
  }
  if (parsed.data.photo_url !== undefined) {
    updateData.photo_url = parsed.data.photo_url === "" ? null : parsed.data.photo_url;
  }
  if (parsed.data.position !== undefined) {
    updateData.position = parsed.data.position;
  }

  const { data, error } = await admin
    .from("event_performers")
    .update(updateData)
    .eq("id", performerId)
    .eq("event_id", eventId)
    .eq("app_id", appId)
    .select("id, event_id, name, role, bio, instagram, photo_url, position")
    .maybeSingle();

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
  if (!data) {
    return Response.json({ error: "Performer not found" }, { status: 404 });
  }

  const performer: ShowPerformerView = {
    id: data.id,
    eventId: data.event_id,
    name: data.name,
    role: data.role ?? null,
    bio: data.bio ?? null,
    instagram: data.instagram ?? null,
    photoUrl: data.photo_url ?? null,
    position: data.position,
  };

  return Response.json({ performer });
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ appId: string; eventId: string; performerId: string }> }
) {
  const { appId, eventId, performerId } = await params;
  const access = await requireShowManagerAccess(appId);
  if (!access.ok) {
    return Response.json({ error: access.error }, { status: access.status });
  }

  const admin = createAdminClient();

  const { error } = await admin
    .from("event_performers")
    .delete()
    .eq("id", performerId)
    .eq("event_id", eventId)
    .eq("app_id", appId);

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ ok: true });
}
