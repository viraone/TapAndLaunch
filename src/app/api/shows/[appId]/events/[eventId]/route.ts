import { NextRequest } from "next/server";
import { requireShowManagerAccess } from "@/lib/shows/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { UpdateShowSchema } from "@/lib/shows/validation";
import type { ShowView, ShowPerformerView } from "@/lib/shows/types";

export async function PATCH(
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

  const parsed = UpdateShowSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: parsed.error.message }, { status: 400 });
  }

  const admin = createAdminClient();
  const updateData: {
    title?: string;
    starts_at?: string;
    ends_at?: string | null;
    description?: string | null;
    location?: string | null;
    capacity?: number | null;
    ticket_url?: string | null;
    image_url?: string | null;
  } = {};

  if (parsed.data.title !== undefined && parsed.data.title !== null) {
    updateData.title = parsed.data.title;
  }
  if (parsed.data.starts_at !== undefined && parsed.data.starts_at !== null) {
    updateData.starts_at = parsed.data.starts_at;
  }
  if (parsed.data.ends_at !== undefined) {
    updateData.ends_at = parsed.data.ends_at === "" ? null : parsed.data.ends_at;
  }
  if (parsed.data.description !== undefined) {
    updateData.description = parsed.data.description === "" ? null : parsed.data.description;
  }
  if (parsed.data.location !== undefined) {
    updateData.location = parsed.data.location === "" ? null : parsed.data.location;
  }
  if (parsed.data.capacity !== undefined) {
    updateData.capacity = parsed.data.capacity;
  }
  if (parsed.data.ticket_url !== undefined) {
    updateData.ticket_url = parsed.data.ticket_url === "" ? null : parsed.data.ticket_url;
  }
  if (parsed.data.image_url !== undefined) {
    updateData.image_url = parsed.data.image_url === "" ? null : parsed.data.image_url;
  }

  const { data, error } = await admin
    .from("events")
    .update(updateData)
    .eq("id", eventId)
    .eq("app_id", appId)
    .select("id, app_id, title, description, location, starts_at, ends_at, capacity, ticket_url, image_url")
    .maybeSingle();

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
  if (!data) {
    return Response.json({ error: "Show not found" }, { status: 404 });
  }

  const { data: performersData } = await admin
    .from("event_performers")
    .select("id, event_id, name, role, bio, instagram, photo_url, position")
    .eq("event_id", eventId)
    .eq("app_id", appId)
    .order("position", { ascending: true });

  const performers: ShowPerformerView[] = (performersData ?? []).map((p) => ({
    id: p.id,
    eventId: p.event_id,
    name: p.name,
    role: p.role ?? null,
    bio: p.bio ?? null,
    instagram: p.instagram ?? null,
    photoUrl: p.photo_url ?? null,
    position: p.position,
  }));

  const show: ShowView = {
    id: data.id,
    appId: data.app_id,
    title: data.title,
    description: data.description ?? null,
    location: data.location ?? null,
    startsAt: data.starts_at,
    endsAt: data.ends_at ?? null,
    capacity: data.capacity ?? null,
    ticketUrl: data.ticket_url ?? null,
    imageUrl: data.image_url ?? null,
    performers,
  };

  return Response.json({ show });
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ appId: string; eventId: string }> }
) {
  const { appId, eventId } = await params;
  const access = await requireShowManagerAccess(appId);
  if (!access.ok) {
    return Response.json({ error: access.error }, { status: access.status });
  }

  const admin = createAdminClient();

  const { error } = await admin
    .from("events")
    .delete()
    .eq("id", eventId)
    .eq("app_id", appId);

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ ok: true });
}
