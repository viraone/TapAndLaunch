import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isAppEditor } from "@/lib/org";
import { parseModelJson } from "@/lib/ai/app-spec";
import { saveDraft } from "@/lib/ai/site-context";
import type { Draft, DraftBlock } from "@/lib/ai/builder-ops";
import type { BlockConfig, BlockType, ThemeConfig } from "@/types/database";
import { askStudio } from "@/lib/ai/studio";
import {
  isStudioChatApp,
  StudioEdit,
  StudioReply,
  applyEdits,
  buildStudioContext,
  fingerprint,
  STUDIO_SYSTEM_PROMPT,
} from "@/lib/ai/studio-edits";

const MinTier = z.string().nullable();

const Schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("propose"),
    message: z.string().trim().min(1).max(1000),
    history: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(1500) })).max(6).default([]),
    photoUrl: z.string().max(500).optional(),
  }),
  z.object({
    action: z.literal("apply"),
    edits: z.array(StudioEdit).min(1).max(12),
    base: z.string(),
    photoUrl: z.string().max(500).optional(),
  }),
  z.object({
    action: z.literal("undo"),
    after: z.string(),
    pages: z.array(z.object({ id: z.string(), blocks: z.array(z.object({ type: z.string(), config: z.record(z.string(), z.unknown()), min_tier: MinTier })).max(60) })).max(20),
    announcement: z.record(z.string(), z.unknown()).nullable(),
  }),
]);

export const maxDuration = 60;

/** Loads the app's current pages and blocks, ordered by position, into a Draft. */
async function loadDraft(supabase: Awaited<ReturnType<typeof createClient>>, appId: string): Promise<Draft> {
  const { data: app } = await supabase.from("apps").select("id, theme").eq("id", appId).maybeSingle();
  const { data: pages } = await supabase.from("pages").select("id, name, path, is_home, position").eq("app_id", appId).order("position", { ascending: true });
  const pageIds = (pages ?? []).map((p) => p.id);
  const { data: blocks } = pageIds.length
    ? await supabase.from("blocks").select("page_id, type, config, min_tier, position").in("page_id", pageIds).order("position", { ascending: true })
    : { data: [] };
  return {
    theme: (app?.theme ?? {}) as ThemeConfig,
    pages: (pages ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      path: p.path,
      isHome: p.is_home,
      blocks: (blocks ?? []).filter((b) => b.page_id === p.id).map((b) => ({ type: b.type as BlockType, config: b.config as BlockConfig, min_tier: b.min_tier })),
    })),
  };
}

export async function POST(request: Request, context: { params: Promise<{ appId: string }> }) {
  const { appId } = await context.params;
  if (!isStudioChatApp(appId)) return Response.json({ error: "Not found" }, { status: 404 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Sign in first" }, { status: 401 });
  if (!(await isAppEditor(supabase, appId))) return Response.json({ error: "You can't edit this app" }, { status: 403 });

  const parsed = Schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });
  const body = parsed.data;

  const photoPrefix = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/`;
  if ("photoUrl" in body && body.photoUrl && !body.photoUrl.startsWith(photoPrefix)) {
    return Response.json({ error: "That photo can't be used" }, { status: 400 });
  }

  const draft = await loadDraft(supabase, appId);

  if (body.action === "propose") {
    const url = process.env.STUDIO_AI_URL;
    const apiKey = process.env.STUDIO_AI_KEY;
    if (!url || !apiKey) return Response.json({ error: "The Studio chat is not set up on this server" }, { status: 503 });

    // Earlier messages go in as notes, not as turns: plain-sentence assistant turns teach the model to drop the JSON.
    const earlier = body.history.map((h) => `${h.role === "user" ? "Owner" : "You"}: ${h.content.replaceAll("</earlier>", "")}`).join("\n");
    const turns = [
      {
        role: "user" as const,
        content: `<site>${buildStudioContext(draft)}</site>\n${earlier ? `<earlier>\n${earlier}\n</earlier>\n` : ""}${body.photoUrl ? "A photo is attached.\n" : ""}<owner>${body.message.replaceAll("</owner>", "")}</owner>`,
      },
    ];

    let text: string;
    try {
      text = await askStudio({ system: STUDIO_SYSTEM_PROMPT, turns, url, apiKey, maxTokens: 1200, timeoutMs: 22000 });
    } catch (error) {
      console.error(error);
      return Response.json({ error: "Couldn't reach Qwen on your Mac Studio. Check that the Studio is on, then try again." }, { status: 502 });
    }

    let checked;
    try {
      checked = StudioReply.safeParse(parseModelJson(text));
    } catch {
      checked = undefined;
    }
    if (!checked || !checked.success) {
      return Response.json({ reply: "I didn't catch that. Try saying it another way.", needsCode: false, edits: [], changes: [], skipped: [], base: "" });
    }

    const reply = checked.data.reply;
    const needsCode = Boolean(checked.data.needs_code);
    const edits = checked.data.edits;
    if (needsCode || edits.length === 0) {
      return Response.json({ reply, needsCode, edits: [], changes: [], skipped: [], base: "" });
    }

    const { changes, skipped } = applyEdits(draft, edits, body.photoUrl);
    return Response.json({ reply, needsCode: false, edits: changes.length ? edits : [], changes, skipped, base: fingerprint(draft) });
  }

  if (body.action === "apply") {
    if (fingerprint(draft) !== body.base) return Response.json({ error: "The site changed since I proposed this. Ask me again." }, { status: 409 });

    const { draft: next, changes } = applyEdits(draft, body.edits, body.photoUrl);
    if (changes.length === 0) return Response.json({ error: "There's nothing to change" }, { status: 400 });

    const error = await saveDraft(supabase, appId, draft, next);
    if (error) {
      console.error(error);
      await saveDraft(supabase, appId, next, draft);
      return Response.json({ error: "Couldn't save. Nothing was changed." }, { status: 500 });
    }

    const saved = await loadDraft(supabase, appId);
    return Response.json({
      ok: true,
      undo: {
        after: fingerprint(saved),
        pages: draft.pages
          .filter((p) => p.id && JSON.stringify(p.blocks) !== JSON.stringify(next.pages.find((q) => q.id === p.id)?.blocks))
          .map((p) => ({ id: p.id, blocks: p.blocks })),
        announcement: draft.theme.announcement ?? null,
      },
    });
  }

  // action === "undo"
  if (fingerprint(draft) !== body.after) return Response.json({ error: "The site changed since then, so I can't undo this one." }, { status: 409 });

  const next: Draft = structuredClone(draft);
  for (const page of body.pages) {
    const target = next.pages.find((p) => p.id === page.id);
    if (target) target.blocks = page.blocks as DraftBlock[];
  }
  if (body.announcement === null) delete next.theme.announcement;
  else next.theme.announcement = body.announcement as ThemeConfig["announcement"];

  const error = await saveDraft(supabase, appId, draft, next);
  if (error) return Response.json({ error: "Couldn't undo" }, { status: 500 });

  return Response.json({ ok: true });
}
