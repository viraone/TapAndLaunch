import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAppEditor } from "@/lib/org";
import { AddManagerSchema } from "@/lib/shows/validation";
import type { EventManagerView } from "@/lib/shows/types";

async function authorize(appId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false as const, status: 401 as const, error: "Not authenticated" };
  }
  const editor = await isAppEditor(supabase, appId);
  if (!editor) {
    return { ok: false as const, status: 403 as const, error: "Forbidden" };
  }
  return { ok: true as const, user };
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ appId: string }> }
) {
  const { appId } = await params;
  const auth = await authorize(appId);
  if (!auth.ok) {
    return Response.json({ error: auth.error }, { status: auth.status });
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("event_managers")
    .select("id, email, user_id, created_at")
    .eq("app_id", appId)
    .order("created_at", { ascending: true });

  if (error) {
    return Response.json({ error: "Failed to list managers" }, { status: 500 });
  }

  const managers: EventManagerView[] = (data ?? []).map((row) => ({
    id: row.id,
    email: row.email,
    userId: row.user_id ?? null,
    createdAt: row.created_at,
  }));

  return Response.json({ managers });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ appId: string }> }
) {
  const { appId } = await params;
  const auth = await authorize(appId);
  if (!auth.ok) {
    return Response.json({ error: auth.error }, { status: auth.status });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = AddManagerSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid email" }, { status: 400 });
  }

  const admin = createAdminClient();

  const { data: existing } = await admin
    .from("event_managers")
    .select("id, email")
    .eq("app_id", appId);

  const target = parsed.data.email.toLowerCase();
  const rows = existing ?? [];
  const already = rows.some((row) => row.email.toLowerCase() === target);
  if (already) {
    return Response.json({ error: "That email already has access." }, { status: 409 });
  }

  const { data, error } = await admin
    .from("event_managers")
    .insert({
      app_id: appId,
      email: parsed.data.email,
      created_by: auth.user.id,
    })
    .select("id, email, user_id, created_at")
    .single();

  if (error || !data) {
    return Response.json({ error: "Failed to add manager" }, { status: 500 });
  }

  const manager: EventManagerView = {
    id: data.id,
    email: data.email,
    userId: data.user_id ?? null,
    createdAt: data.created_at,
  };

  return Response.json({ manager }, { status: 201 });
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ appId: string }> }
) {
  const { appId } = await params;
  const auth = await authorize(appId);
  if (!auth.ok) {
    return Response.json({ error: auth.error }, { status: auth.status });
  }

  let id: string | null = request.nextUrl.searchParams.get("id");

  if (!id) {
    try {
      const body = await request.json();
      if (body && typeof body === "object" && "id" in body) {
        const value = (body as { id?: unknown }).id;
        if (typeof value === "string") {
          id = value;
        }
      }
    } catch {
      // ignore body parse errors
    }
  }

  if (!id || id.trim() === "") {
    return Response.json({ error: "Missing id" }, { status: 400 });
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from("event_managers")
    .delete()
    .eq("id", id)
    .eq("app_id", appId);

  if (error) {
    return Response.json({ error: "Failed to remove manager" }, { status: 500 });
  }

  return Response.json({ ok: true });
}
