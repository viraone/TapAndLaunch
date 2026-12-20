import { NextRequest } from "next/server";
import { requireShowManagerAccess, listShowsForApp } from "@/lib/shows/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { CreateShowSchema } from "@/lib/shows/validation";
import type { ShowView } from "@/lib/shows/types";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ appId: string }> }
) {
  const { appId } = await params;
  const access = await requireShowManagerAccess(appId);
  if (!access.ok) {
    return Response.json({ error: access.error }, { status: access.status });
  }

  const shows = await listShowsForApp(appId);
  return Response.json({ shows });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ appId: string }> }
) {
  const { appId } = await params;
  const access = await requireShowManagerAccess(appId);
  if (!access.ok) {
    return Response.json({ error: access.error }, { status: access.status });
  }

  const body = await request.json().catch(() => null);
  if (!body) {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = CreateShowSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: parsed.error.message }, { status: 400 });
  }

  const admin = createAdminClient();

  const insertData = {
    app_id: appId,
    title: parsed.data.title,
    starts_at: parsed.data.starts_at,
    ends_at: parsed.data.ends_at === "" ? null : parsed.data.ends_at,
    description: parsed.data.description === "" ? null : parsed.data.description,
    location: parsed.data.location === "" ? null : parsed.data.location,
    capacity: parsed.data.capacity,
    ticket_url: parsed.data.ticket_url === "" ? null : parsed.data.ticket_url,
    image_url: parsed.data.image_url === "" ? null : parsed.data.image_url,
  };

  const { data, error } = await admin
    .from("events")
    .insert(insertData)
    .select("id, app_id, title, description, location, starts_at, ends_at, capacity, ticket_url, image_url")
    .single();

  if (error || !data) {
    return Response.json({ error: error?.message || "Failed to create show" }, { status: 500 });
  }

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
    performers: [],
  };

  return Response.json({ show }, { status: 201 });
}
