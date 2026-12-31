import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAppEditor } from "@/lib/org";
import { isClientRequestsApp, CLIENT_REQUEST_BUCKET } from "@/lib/client-requests/config";
import { askDeepSeek } from "@/lib/ai/deepseek";
import { SendDeepSeekMessageSchema, type OwnerAiMessageView } from "@/lib/client-requests/deepseek-chat";
import { parseDeepSeekOpenItemOps, type OpenItemView } from "@/lib/client-requests/open-items";
import { loadOwnerChatContext } from "@/lib/desktop/chat";
import { queueDesktopJobs, listLiveDesktopJobs, expireDesktopJobs } from "@/lib/desktop/jobs";
import { parseDesktopOps, desktopAccessAllowed, isUnsentDesktopPromise, guardShareOps, guardFlyerOps, needsStoryImage, STORY_IMAGE_QUESTION } from "@/lib/desktop/ops";
import { isOwnAiFilePath, aiMessageBody } from "@/lib/client-requests/ai-files";

async function toView(row: { id: string; role: "user" | "assistant"; body: string; created_at: string; files?: { name: string; type: string; size: number; path: string }[] | null }): Promise<OwnerAiMessageView> {
  const view: OwnerAiMessageView = {
    id: row.id,
    role: row.role,
    body: row.body,
    createdAt: row.created_at,
  };
  if (row.files && row.files.length > 0) {
    const admin = createAdminClient();
    view.files = await Promise.all(
      row.files.map(async (f) => {
        let url: string | null = null;
        try {
          const { data } = await admin.storage.from(CLIENT_REQUEST_BUCKET).createSignedUrl(f.path, 3600);
          url = data?.signedUrl ?? null;
        } catch {
          // url stays null
        }
        return { name: f.name, type: f.type, size: f.size, url };
      }),
    );
  }
  return view;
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

  const { user } = guardResult;
  const admin = createAdminClient();
  const desktopOn = desktopAccessAllowed(user.id);
  const visible = `private_to.is.null,private_to.eq.${user.id}`;

  if (desktopOn && await expireDesktopJobs(admin, appId, user.id) > 0) {
    await admin
      .from("owner_ai_chat_messages")
      .insert({
        app_id: appId,
        role: "assistant",
        body: "Your Mac didn't answer in time. Check it is awake and online, then ask again.",
        created_by: user.id,
        private_to: user.id,
      });
  }

  const { data } = await admin
    .from("owner_ai_chat_messages")
    .select("id, role, body, created_at, files")
    .eq("app_id", appId)
    .or(visible)
    .order("created_at", { ascending: false })
    .limit(60);

  const messages = await Promise.all(
    [...(data ?? [])].reverse().map(toView),
  );

  const desktopJobs = desktopOn ? await listLiveDesktopJobs(admin, appId, user.id) : [];

  return Response.json({
    // The newest 60, shown oldest first: the other way round, a new Desktop answer would never appear.
    messages,
    desktopPending: desktopJobs.length > 0,
    desktopJobs,
  });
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
  const desktopOn = desktopAccessAllowed(user.id);

  // Validate file refs
  if (parsed.data.files && parsed.data.files.length > 0) {
    for (const ref of parsed.data.files) {
      if (!isOwnAiFilePath(ref.path, appId, user.id)) {
        return Response.json({ error: "That attachment didn't upload. Try again." }, { status: 400 });
      }
      const { data: info } = await admin.storage.from(CLIENT_REQUEST_BUCKET).info(ref.path);
      if (!info || info.size !== ref.size) {
        return Response.json({ error: "That attachment didn't upload. Try again." }, { status: 400 });
      }
    }
  }

  const body = aiMessageBody(parsed.data.body ?? "", parsed.data.files ?? []);
  const filesToStore = parsed.data.files && parsed.data.files.length > 0 ? parsed.data.files : undefined;

  const insertPayload: {
    app_id: string;
    role: "user";
    body: string;
    created_by: string;
    private_to: string | null;
    files?: typeof filesToStore;
  } = {
    app_id: appId,
    role: "user",
    body,
    created_by: user.id,
    private_to: desktopOn ? user.id : null,
  };
  if (filesToStore) {
    insertPayload.files = filesToStore;
  }

  const { data: userRow } = await admin
    .from("owner_ai_chat_messages")
    .insert(insertPayload)
    .select("id, role, body, created_at, files")
    .single();

  if (!userRow) {
    return Response.json({ error: "Couldn't save your message." }, { status: 500 });
  }

  const { system, turns, openItemRows, files, jobsEnabled } = await loadOwnerChatContext(admin, { appId, userId: user.id, desktopOn });

  let reply: string;
  try {
    reply = await askDeepSeek({ system, turns, apiKey, maxTokens: 1600, timeoutMs: 45_000 });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "unknown");
    return Response.json({ error: "DeepSeek couldn't answer right now. Try again in a moment." }, { status: 502 });
  }

  let desktop = parseDesktopOps(reply);
  desktop.ops = guardShareOps(desktop.ops, body);
  if (!jobsEnabled) {
    desktop.ops = desktop.ops.filter((o) => o.op !== "flyer_post" && o.op !== "flyer_story");
  }
  const ownerText = [
    body,
    ...turns
      .filter((t) => t.role === "user")
      .slice(-6)
      .map((t) => (typeof t.content === "string" ? t.content : t.content.map((p) => p.type === "text" ? p.text : "").join("\n"))),
  ].join("\n");
  desktop.ops = guardFlyerOps(desktop.ops, ownerText);
  let { cleanText, ops } = parseDeepSeekOpenItemOps(desktop.cleanText);
  if (jobsEnabled) {
    ops = [];
  }

  if (desktopOn && desktop.ops.length === 0 && isUnsentDesktopPromise(cleanText)) {
    try {
      const retryMessages = [
        ...turns,
        { role: "assistant" as const, content: reply },
        {
          role: "user" as const,
          content:
            "You said you were doing that on the Mac but included no <<<DESKTOP>>> block, so nothing happened. Send your answer again with the block at the end, or say you cannot.",
        },
      ];
      const retryReply = await askDeepSeek({
        system,
        turns: retryMessages,
        apiKey,
        maxTokens: 1600,
        timeoutMs: 45_000,
      });
      const retryDesktop = parseDesktopOps(retryReply);
      retryDesktop.ops = guardShareOps(retryDesktop.ops, body);
      if (!jobsEnabled) {
        retryDesktop.ops = retryDesktop.ops.filter((o) => o.op !== "flyer_post" && o.op !== "flyer_story");
      }
      retryDesktop.ops = guardFlyerOps(retryDesktop.ops, ownerText);
      const retryParsed = parseDeepSeekOpenItemOps(retryDesktop.cleanText);
      if (jobsEnabled) {
        retryParsed.ops = [];
      }
      if (retryDesktop.ops.length > 0 || !isUnsentDesktopPromise(retryParsed.cleanText)) {
        reply = retryReply;
        desktop = retryDesktop;
        cleanText = retryParsed.cleanText;
        ops = retryParsed.ops;
      } else {
        cleanText = `${cleanText}\n\n(Nothing was sent to your Mac with this answer.)`;
      }
    } catch {
      cleanText = `${cleanText}\n\n(Nothing was sent to your Mac with this answer.)`;
    }
  }

  if (needsStoryImage(desktop.ops, body)) {
    desktop.ops = desktop.ops.filter((o) => o.op !== "flyer_story");
    cleanText = STORY_IMAGE_QUESTION;
  }

  let queued = 0;
  const problems: string[] = [];
  if (desktopOn && desktop.ops.length > 0) {
    const result = await queueDesktopJobs(admin, { appId, ownerId: user.id, ops: desktop.ops, depth: 1, files });
    queued = result.queued;
    problems.push(...result.problems);
  }

  let bodyToStore = cleanText || (queued > 0 ? "Checking your Mac…" : reply.trim());
  if (problems.length > 0) {
    bodyToStore += "\n" + problems.join("\n");
  }

  const { data: assistantRow } = await admin
    .from("owner_ai_chat_messages")
    .insert({ app_id: appId, role: "assistant", body: bodyToStore, created_by: user.id, private_to: desktopOn ? user.id : null })
    .select("id, role, body, created_at, files")
    .single();

  if (!assistantRow) {
    return Response.json({ error: "Couldn't save the reply." }, { status: 500 });
  }

  let openItemsUpdated = false;

  if (ops.length > 0) {
    try {
      const openTitles = new Set<string>(
        openItemRows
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
      userMessage: await toView(userRow),
      assistantMessage: await toView(assistantRow),
      openItemsUpdated: true,
      openItems,
      desktopPending: queued > 0,
    });
  }

  return Response.json({
    userMessage: await toView(userRow),
    assistantMessage: await toView(assistantRow),
    openItemsUpdated: false,
    desktopPending: queued > 0,
  });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ appId: string }> }) {
  const { appId } = await params;
  const guardResult = await guard(appId);
  if ("error" in guardResult) {
    return guardResult.error;
  }

  const { user } = guardResult;
  const admin = createAdminClient();
  const visible = `private_to.is.null,private_to.eq.${user.id}`;

  // Remove attached files from storage before deleting rows
  const { data: rowsWithFiles } = await admin
    .from("owner_ai_chat_messages")
    .select("files")
    .eq("app_id", appId)
    .or(visible);

  if (rowsWithFiles && rowsWithFiles.length > 0) {
    const paths: string[] = [];
    for (const row of rowsWithFiles) {
      if (row.files && Array.isArray(row.files)) {
        for (const f of row.files) {
          if (f.path) paths.push(f.path);
        }
      }
    }
    if (paths.length > 0) {
      try {
        await admin.storage.from(CLIENT_REQUEST_BUCKET).remove(paths);
      } catch (e) {
        console.error("Failed to remove files from storage:", e);
      }
    }
  }

  await admin.from("owner_ai_chat_messages").delete().eq("app_id", appId).or(visible);
  await admin.from("desktop_jobs").delete().eq("app_id", appId).eq("owner_id", user.id);

  return Response.json({ ok: true });
}
