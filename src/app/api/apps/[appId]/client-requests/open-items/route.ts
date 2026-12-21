import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAppEditor } from "@/lib/org";
import { isClientRequestsApp } from "@/lib/client-requests/config";
import {
  CreateOpenItemSchema,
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

export async function GET(_request: Request, { params }: { params: Promise<{ appId: string }> }) {
  const { appId } = await params;
  const guardResult = await guard(appId);
  if ("error" in guardResult) {
    return guardResult.error;
  }

  const admin = createAdminClient();
  const { data } = await admin
    .from("client_open_items")
    .select("id, title, note, status, source, created_at, updated_at")
    .eq("app_id", appId)
    .limit(60);

  const rows = (data ?? []) as OpenItemRow[];

  const openItems = rows
    .filter((r) => r.status === "open")
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const doneItems = rows
    .filter((r) => r.status === "done")
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const items = [...openItems, ...doneItems].map(toView);

  return Response.json({ items });
}

export async function POST(request: Request, { params }: { params: Promise<{ appId: string }> }) {
  const { appId } = await params;
  const guardResult = await guard(appId);
  if ("error" in guardResult) {
    return guardResult.error;
  }
  const { user } = guardResult;

  const parsed = CreateOpenItemSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Enter an item first." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data } = await admin
    .from("client_open_items")
    .insert({
      app_id: appId,
      title: parsed.data.title,
      note: parsed.data.note?.trim() || null,
      status: "open",
      source: "owner",
      created_by: user.id,
    })
    .select("id, title, note, status, source, created_at, updated_at")
    .single();

  if (!data) {
    return Response.json({ error: "Couldn't save that item." }, { status: 500 });
  }

  return Response.json({ item: toView(data as OpenItemRow) }, { status: 201 });
}
