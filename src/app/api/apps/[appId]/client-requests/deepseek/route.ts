import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAppEditor } from "@/lib/org";
import { isClientRequestsApp } from "@/lib/client-requests/config";
import { askDeepSeek, type DeepSeekTurn } from "@/lib/ai/deepseek";
import { loadAppContext, loadEarlierContext } from "@/lib/client-requests/notes";
import {
  buildDeepSeekSystemPrompt,
  loadProjectKnowledgeFile,
  SendDeepSeekMessageSchema,
  type FeatureChangeContextView,
  type FeatureRequestSummaryView,
  type OwnerAiMessageView,
} from "@/lib/client-requests/deepseek-chat";
import { parseDeepSeekOpenItemOps, type OpenItemView } from "@/lib/client-requests/open-items";

function toView(row: { id: string; role: "user" | "assistant"; body: string; created_at: string }): OwnerAiMessageView {
  return {
    id: row.id,
    role: row.role,
    body: row.body,
    createdAt: row.created_at,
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
    .from("owner_ai_chat_messages")
    .select("id, role, body, created_at")
    .eq("app_id", appId)
    .order("created_at", { ascending: true })
    .limit(60);

  return Response.json({ messages: (data ?? []).map(toView) });
}

export async function POST(request: Request, { params }: { params: Promise<{ appId: string }> }) {
  const { appId } = await params;
  const guardResult = await guard(appId);
  if ("error" in guardResult) {
    return guardResult.error;
  }
  const { user } = guardResult;

  const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) {
    return Response.json({ error: "DeepSeek API key is not configured on the server." }, { status: 503 });
  }

  const parsed = SendDeepSeekMessageSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Type a message first." }, { status: 400 });
  }

  const admin = createAdminClient();

  const { data: userRow } = await admin
    .from("owner_ai_chat_messages")
    .insert({ app_id: appId, role: "user", body: parsed.data.body, created_by: user.id })
    .select("id, role, body, created_at")
    .single();

  if (!userRow) {
    return Response.json({ error: "Couldn't save your message." }, { status: 500 });
  }

  const [
    appRes,
    linkRes,
    requestsRes,
    changesRes,
    historyRes,
    openItemsRes,
  ] = await Promise.all([
    admin.from("apps").select("id, name, slug, custom_domain, status").eq("id", appId).maybeSingle(),
    admin.from("client_request_links").select("id, client_name").eq("app_id", appId).is("revoked_at", null).maybeSingle(),
    admin.from("client_requests").select("message, status, ai_summary, submitted_at").eq("app_id", appId).in("status", ["new", "done"]).not("submitted_at", "is", null).order("submitted_at", { ascending: false }).limit(15),
    admin.from("client_changes").select("status, edits, applied_at, created_at").eq("app_id", appId).order("created_at", { ascending: false }).limit(15),
    admin.from("owner_ai_chat_messages").select("role, body").eq("app_id", appId).order("created_at", { ascending: false }).limit(20),
    admin
      .from("client_open_items")
      .select("id, title, note, status, source, created_at, updated_at")
      .eq("app_id", appId)
      .limit(60),
  ]);

  const app = appRes.data;
  const link = linkRes.data;

  const appContext = app ? await loadAppContext(admin, { id: app.id, slug: app.slug, custom_domain: app.custom_domain, status: app.status }) : null;
  const recentThread = link ? await loadEarlierContext(admin, link.id, new Date(Date.now() + 60_000).toISOString()) : [];

  const featureRequests: FeatureRequestSummaryView[] = (requestsRes.data ?? [])
    .filter((r): r is typeof r & { submitted_at: string } => r.submitted_at !== null)
    .map((r) => ({
      message: r.message,
      status: r.status,
      aiSummary: r.ai_summary,
      submittedAt: r.submitted_at,
    }));

  const featureChanges: FeatureChangeContextView[] = (changesRes.data ?? []).map((r) => ({
    status: r.status,
    editsCount: Array.isArray(r.edits) ? r.edits.length : 0,
    appliedAt: r.applied_at,
    createdAt: r.created_at,
  }));

  const turns: DeepSeekTurn[] = [...(historyRes.data ?? [])].reverse().map((h) => ({
    role: h.role,
    content: h.body,
  }));

  const openItemsForPrompt = (openItemsRes.data ?? []).map((item) => ({
    id: item.id,
    title: item.title,
    note: item.note,
    status: item.status,
  }));

  const system = buildDeepSeekSystemPrompt({
    appName: app?.name ?? "your app",
    clientName: link?.client_name ?? "your client",
    knowledge: loadProjectKnowledgeFile(),
    appContext,
    recentThread,
    featureRequests,
    featureChanges,
    openItems: openItemsForPrompt,
  });

  let reply: string;
  try {
    reply = await askDeepSeek({ system, turns, apiKey, maxTokens: 1600, timeoutMs: 45_000 });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "unknown");
    return Response.json({ error: "DeepSeek couldn't answer right now. Try again in a moment." }, { status: 502 });
  }

  const { cleanText, ops } = parseDeepSeekOpenItemOps(reply);
  const bodyToStore = cleanText || reply.trim();

  const { data: assistantRow } = await admin
    .from("owner_ai_chat_messages")
    .insert({ app_id: appId, role: "assistant", body: bodyToStore, created_by: user.id })
    .select("id, role, body, created_at")
    .single();

  if (!assistantRow) {
    return Response.json({ error: "Couldn't save the reply." }, { status: 500 });
  }

  let openItemsUpdated = false;

  if (ops.length > 0) {
    try {
      const openTitles = new Set<string>(
        (openItemsRes.data ?? [])
          .filter((item) => item.status === "open")
          .map((item) => item.title.trim().toLowerCase())
      );

      for (const op of ops) {
        if (op.op === "add") {
          const lowerTitle = op.title.trim().toLowerCase();
          if (openTitles.has(lowerTitle)) {
            continue;
          }
          await admin
            .from("client_open_items")
            .insert({
              app_id: appId,
              title: op.title,
              note: op.note?.trim() || null,
              status: "open",
              source: "deepseek",
              created_by: user.id,
            });
          openTitles.add(lowerTitle);
          openItemsUpdated = true;
        } else if (op.op === "done" || op.op === "reopen") {
          await admin
            .from("client_open_items")
            .update({
              status: op.op === "done" ? "done" : "open",
              updated_at: new Date().toISOString(),
            })
            .eq("id", op.id)
            .eq("app_id", appId);
          openItemsUpdated = true;
        }
      }
    } catch {
      // Never fail the chat reply if an op fails
    }
  }

  if (openItemsUpdated) {
    const { data: refreshedItems } = await admin
      .from("client_open_items")
      .select("id, title, note, status, source, created_at, updated_at")
      .eq("app_id", appId)
      .limit(60);

    const items: OpenItemView[] = (refreshedItems ?? []).map((item) => ({
      id: item.id,
      title: item.title,
      note: item.note,
      status: item.status as "open" | "done",
      source: item.source as "owner" | "deepseek",
      createdAt: item.created_at,
      updatedAt: item.updated_at,
    }));

    const openItems = [
      ...items
        .filter((i) => i.status === "open")
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
      ...items
        .filter((i) => i.status === "done")
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
    ];

    return Response.json({
      userMessage: toView(userRow),
      assistantMessage: toView(assistantRow),
      openItemsUpdated: true,
      openItems,
    });
  }

  return Response.json({
    userMessage: toView(userRow),
    assistantMessage: toView(assistantRow),
    openItemsUpdated: false,
  });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ appId: string }> }) {
  const { appId } = await params;
  const guardResult = await guard(appId);
  if ("error" in guardResult) {
    return guardResult.error;
  }

  await createAdminClient().from("owner_ai_chat_messages").delete().eq("app_id", appId);

  return Response.json({ ok: true });
}
