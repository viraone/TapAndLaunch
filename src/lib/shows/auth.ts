import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAppEditor } from "@/lib/org";
import type { ShowView, ShowPerformerView } from "./types";

export type ShowAccessResult =
  | {
      ok: true;
      userId: string;
      email: string | null;
      isEditor: boolean;
      app: { id: string; name: string; slug: string; organizationId: string };
    }
  | { ok: false; status: 401 | 403 | 404; error: string };

export async function requireShowManagerAccess(appId: string): Promise<ShowAccessResult> {
  const supabase = await createClient();
  const admin = createAdminClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, status: 401, error: "Not authenticated" };
  }

  const { data: app } = await admin
    .from("apps")
    .select("id, name, slug, organization_id")
    .eq("id", appId)
    .maybeSingle();
  if (!app) {
    return { ok: false, status: 404, error: "App not found" };
  }

  if (await isAppEditor(supabase, appId)) {
    return {
      ok: true,
      userId: user.id,
      email: user.email ?? null,
      isEditor: true,
      app: {
        id: app.id,
        name: app.name,
        slug: app.slug,
        organizationId: app.organization_id,
      },
    };
  }

  const { data: managers } = await admin
    .from("event_managers")
    .select("id, email, user_id")
    .eq("app_id", appId);

  const rows = managers ?? [];
  let matchedRow: { id: string; email: string; user_id: string | null } | null = null;

  for (const row of rows) {
    if (row.user_id === user.id) {
      matchedRow = row;
      break;
    }
    if (
      user.email &&
      user.email_confirmed_at &&
      row.user_id === null &&
      row.email.toLowerCase() === user.email.toLowerCase()
    ) {
      matchedRow = row;
      break;
    }
  }

  if (matchedRow) {
    if (matchedRow.user_id === null && user.email && user.email_confirmed_at) {
      await admin.from("event_managers").update({ user_id: user.id }).eq("id", matchedRow.id);
    }
    return {
      ok: true,
      userId: user.id,
      email: user.email ?? null,
      isEditor: false,
      app: {
        id: app.id,
        name: app.name,
        slug: app.slug,
        organizationId: app.organization_id,
      },
    };
  }

  return { ok: false, status: 403, error: "No access to manage shows for this app." };
}

export async function isEmailEventManagerForApp(appId: string, email: string): Promise<boolean> {
  const admin = createAdminClient();
  const target = email.trim().toLowerCase();

  const { data } = await admin
    .from("event_managers")
    .select("email")
    .eq("app_id", appId);

  const rows = data ?? [];
  return rows.some((row) => row.email.toLowerCase() === target);
}

export async function listShowsForApp(appId: string): Promise<ShowView[]> {
  const admin = createAdminClient();

  const { data: events } = await admin
    .from("events")
    .select("id, app_id, title, description, location, starts_at, ends_at, capacity, ticket_url, image_url")
    .eq("app_id", appId)
    .order("starts_at", { ascending: true });

  const eventRows = events ?? [];
  const eventIds = eventRows.map((e) => e.id);

  let performers: ShowPerformerView[] = [];
  if (eventIds.length > 0) {
    const { data: perfData } = await admin
      .from("event_performers")
      .select("id, event_id, name, role, bio, instagram, photo_url, position")
      .in("event_id", eventIds)
      .order("position", { ascending: true });
    performers = (perfData ?? []).map((p) => ({
      id: p.id,
      eventId: p.event_id,
      name: p.name,
      role: p.role ?? null,
      bio: p.bio ?? null,
      instagram: p.instagram ?? null,
      photoUrl: p.photo_url ?? null,
      position: p.position,
    }));
  }

  return eventRows.map((e) => ({
    id: e.id,
    appId: e.app_id,
    title: e.title,
    description: e.description ?? null,
    location: e.location ?? null,
    startsAt: e.starts_at,
    endsAt: e.ends_at ?? null,
    capacity: e.capacity ?? null,
    ticketUrl: e.ticket_url ?? null,
    imageUrl: e.image_url ?? null,
    performers: performers.filter((p) => p.eventId === e.id),
  }));
}
