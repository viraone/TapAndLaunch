import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAppEditor } from "@/lib/org";
import { isClientRequestsApp } from "@/lib/client-requests/config";
import {
  UpdateOpenItemSchema,
  type OpenItemView,
} from "@/lib/client-requests/open-items";

interface OpenItemRow {
  id: string;
  title: string;
  note: string | null;
  status: "open" | "done";
  source: "owner" | "deepseek";
  created_at: string;
  updated_at: string;
}

function toView(row: OpenItemRow): OpenItemView {
  return {
    id: row.id,
    title: row.title,
    note: row.note,
    status: row.status,
    source: row.source,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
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

export async function PATCH(request: Request, { params }: { params: Promise<{ appId: string; itemId: string }> }) {
  const { appId, itemId } = await params;
  const guardResult = await guard(appId);
  if ("error" in guardResult) {
    return guardResult.error;
  }

  const itemIdParsed = z.string().uuid().safeParse(itemId);
  if (!itemIdParsed.success) {
    return Response.json({ error: "Invalid item id." }, { status: 400 });
  }

  const parsed = UpdateOpenItemSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Nothing to update." }, { status: 400 });
  }

  const update: {
    updated_at: string;
    title?: string;
    note?: string | null;
    status?: "open" | "done";
  } = {
    updated_at: new Date().toISOString(),
  };

  if (parsed.data.title !== undefined) {
    update.title = parsed.data.title;
  }

  if (parsed.data.note !== undefined) {
    update.note = parsed.data.note?.trim() || null;
  }

  if (parsed.data.status !== undefined) {
    update.status = parsed.data.status;
  }

  const admin = createAdminClient();
  const { data } = await admin
    .from("client_open_items")
    .update(update)
    .eq("id", itemId)
    .eq("app_id", appId)
    .select("id, title, note, status, source, created_at, updated_at")
    .maybeSingle();

  if (!data) {
    return Response.json({ error: "Item not found." }, { status: 404 });
  }

  return Response.json({ item: toView(data as OpenItemRow) });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ appId: string; itemId: string }> }) {
  const { appId, itemId } = await params;
  const guardResult = await guard(appId);
  if ("error" in guardResult) {
    return guardResult.error;
  }

  const itemIdParsed = z.string().uuid().safeParse(itemId);
  if (!itemIdParsed.success) {
    return Response.json({ error: "Invalid item id." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from("client_open_items")
    .delete()
    .eq("id", itemId)
    .eq("app_id", appId);

  if (error) {
    return Response.json({ error: "Couldn't remove that item." }, { status: 500 });
  }

  return Response.json({ ok: true });
}
