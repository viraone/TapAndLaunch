import { NextRequest } from "next/server";
import { requireShowManagerAccess } from "@/lib/shows/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { PerformerSchema, ReorderPerformersSchema } from "@/lib/shows/validation";
import type { ShowPerformerView } from "@/lib/shows/types";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ appId: string; eventId: string }> }
) {
  const { appId, eventId } = await params;
  const access = await requireShowManagerAccess(appId);
  if (!access.ok) {
    return Response.json({ error: access.error }, { status: access.status });
  }

  const admin = createAdminClient();

  const { data: event } = await admin
    .from("events")
    .select("id")
    .eq("id", eventId)
    .eq("app_id", appId)
    .maybeSingle();

  if (!event) {
    return Response.json({ error: "Event not found" }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  if (!body) {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = PerformerSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: parsed.error.message }, { status: 400 });
  }

  const { data: existing } = await admin
    .from("event_performers")
    .select("position")
    .eq("event_id", eventId)
    .eq("app_id", appId)
    .order("position", { ascending: false })
    .limit(1);

  let position = parsed.data.position;
  if (position === undefined) {
    const maxPos = existing && existing.length > 0 ? existing[0].position : -1;
    position = maxPos + 1;
  }

  const insertData = {
    event_id: eventId,
    app_id: appId,
    name: parsed.data.name,
    role: parsed.data.role === "" ? null : parsed.data.role,
    bio: parsed.data.bio === "" ? null : parsed.data.bio,
    instagram: parsed.data.instagram,
    photo_url: parsed.data.photo_url === "" ? null : parsed.data.photo_url,
    position,
  };

  const { data, error } = await admin
    .from("event_performers")
    .insert(insertData)
    .select("id, event_id, name, role, bio, instagram, photo_url, position")
    .single();

  if (error || !data) {
    return Response.json({ error: error?.message || "Failed to create performer" }, { status: 500 });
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

  return Response.json({ performer }, { status: 201 });
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ appId: string; eventId: string }> }
) {
  const { appId, eventId } = await params;
  const access = await requireShowManagerAccess(appId);
  if (!access.ok) {
    return Response.json({ error: access.error }, { status: access.status });
  }

  const body = await request.json().catch(() => null);
  if (!body) {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = ReorderPerformersSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: parsed.error.message }, { status: 400 });
  }

  const admin = createAdminClient();

  const { data: existingPerformers } = await admin
    .from("event_performers")
    .select("id")
    .eq("event_id", eventId)
    .eq("app_id", appId);

  const existingIds = new Set((existingPerformers ?? []).map((p) => p.id));
  const allValid = parsed.data.orderedIds.every((id) => existingIds.has(id));

  if (!allValid) {
    return Response.json({ error: "One or more performers not found for this event" }, { status: 404 });
  }

  for (let i = 0; i < parsed.data.orderedIds.length; i++) {
    const id = parsed.data.orderedIds[i];
    await admin
      .from("event_performers")
      .update({ position: i })
      .eq("id", id)
      .eq("event_id", eventId)
      .eq("app_id", appId);
  }

  return Response.json({ ok: true });
}
