import { z } from "zod";
import { getPublishedApp } from "@/lib/pwa/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { comicFromToken, isHostToken, showProjectFor } from "@/lib/openmic/push-server";
import {
  addToMove,
  bareNameCommand,
  buildSystemPrompt,
  isRemovalCommand,
  isSheetCommand,
  isSpotlightCommand,
  matchComic,
  parseModelAnswer,
  previewCommand,
  removalReply,
  resolveSheetCommand,
  skipTarget,
  UNDO_NOT_AVAILABLE,
  type LineupCommand,
} from "@/lib/openmic/ai-commands";
import { editSheet, setLineup } from "@/lib/openmic/sheet-edit-server";
import { PastedLineupSchema } from "@/lib/openmic/lineup-paste";
import { applyRemovals, readLineupRemoved } from "@/lib/openmic/removed";
import { freshUrl } from "@/lib/openmic/lineup-refresh";
import { lineupKey } from "@/lib/openmic/edit-confirm";
import type { LineupFeed } from "@/lib/openmic/selection";
import { allowSearch } from "@/lib/domains/search-limit";
import { askLineupAi } from "@/lib/ai/lineup-ai";
import type { OpenMicSignupBlockConfig } from "@/types/database";
import { buildAiLogRow, logAiExchange, type AiLogClient, type AiLogOutcome } from "@/lib/openmic/ai-log";

const MessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().min(1).max(800),
});

const BodySchema = z.object({
  /** A host's access token from the show's own Supabase project. */
  token: z.string().min(20),
  messages: z.array(MessageSchema).min(1).max(12),
  status: z.string().optional(),
  skipped: z.array(z.unknown()).optional(),
  /** A whole lineup the host pasted and confirmed on the preview card: saved as is, the model is not asked. */
  lineup: PastedLineupSchema.optional(),
});

/** The app's AI block (open_mic_signup, view "ai"), read on the server so the lineup link stays out of the page. */
async function aiConfigFor(appId: string): Promise<OpenMicSignupBlockConfig | null> {
  const admin = createAdminClient();
  const { data: pages } = await admin.from("pages").select("id").eq("app_id", appId);
  const pageIds = (pages ?? []).map((p) => p.id);
  if (pageIds.length === 0) return null;
  const { data: blocks } = await admin.from("blocks").select("config").in("page_id", pageIds).eq("type", "open_mic_signup");
  const found = (blocks ?? []).map((b) => b.config as OpenMicSignupBlockConfig).find((c) => c.view === "ai");
  return found ?? null;
}

/** The lineup the model may see: names, set lengths and times only, never emails and never the viewer's row. */
async function readLineup(url: string | undefined, timeoutMs = 8000): Promise<LineupFeed | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return null;
    const feed = (await res.json()) as Partial<LineupFeed> | null;
    if (!feed || !Array.isArray(feed.lineup)) return null;
    return {
      show_date: typeof feed.show_date === "string" ? feed.show_date : "",
      posted: feed.posted === true,
      lineup: feed.lineup.map((entry) => ({
        name: typeof entry.name === "string" ? entry.name : "",
        set_length: typeof entry.set_length === "string" ? entry.set_length : "",
        start_time: typeof entry.start_time === "string" ? entry.start_time : "",
      })),
      // The model never needs the signed-in host's own row.
      me: null,
    };
  } catch {
    return null;
  }
}

/**
 * The hosts' AI tab: a chat about the lineup. Hosts only, and the model is never told about emails. remove,
 * no_show and back change tonight's lineup right away (the client saves the overlay through
 * openmic/lineup-edit); add, move and swap edit the Google Sheet through the lineup-edit edge function.
 * on_deck and performing are live on the hosts' phone.
 */
export async function POST(request: Request, context: { params: Promise<{ appSlug: string }> }) {
  const { appSlug } = await context.params;
  const published = await getPublishedApp(appSlug);
  if (!published) return Response.json({ error: "Not found" }, { status: 404 });

  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || parsed.data.messages[parsed.data.messages.length - 1]!.role !== "user") {
    return Response.json({ error: "Invalid input" }, { status: 400 });
  }

  const project = await showProjectFor(published.app.id);
  if (!project) return Response.json({ error: "This app has no open mic sign-up" }, { status: 404 });
  const config = await aiConfigFor(published.app.id);
  if (!config) return Response.json({ error: "The AI isn't connected yet." }, { status: 404 });

  const token = parsed.data.token;
  const status = (parsed.data.status ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  const skipped = Array.isArray(parsed.data.skipped)
    ? parsed.data.skipped.filter((s): s is string => typeof s === "string").map((s) => s.slice(0, 80)).slice(0, 30)
    : [];
  const who = await comicFromToken(project, token);
  if (!who) return Response.json({ error: "Sign in again" }, { status: 401 });
  if (!(await isHostToken(project, token))) return Response.json({ error: "Not for you" }, { status: 403 });

  // Per host, in memory: enough to stop a loop of questions, not an accounting system.
  if (!allowSearch(who.email, Date.now(), 20)) {
    return Response.json({ error: "Slow down a little and try again." }, { status: 429 });
  }

  const geminiKey = process.env.GEMINI_API_KEY;
  const openrouterKey = process.env.OPENROUTER_API_KEY;
  const deepseekKey = process.env.DEEPSEEK_API_KEY;
  const studioUrl = process.env.STUDIO_AI_URL;
  const studioKey = process.env.STUDIO_AI_KEY;
  if (!geminiKey && !openrouterKey && !deepseekKey && !(studioUrl && studioKey)) return Response.json({ error: "The AI isn't connected yet." }, { status: 503 });

  // The hosts' removals hide comics from the model as well as from the phones. A list for another show date is ignored.
  const stored = readLineupRemoved(config.lineup_removed);
  const raw = await readLineup(config.lineup_url);
  const removed = raw && stored && stored.show_date === raw.show_date ? stored : null;
  const feed = raw ? applyRemovals(raw, removed) : null;
  const system = feed
    ? buildSystemPrompt(feed.lineup, feed.show_date || null, skipped)
    : `${buildSystemPrompt([], null, skipped)}\n\nThe lineup could not be loaded just now.`;
  const systemWithStatus = status ? `${system}\n\nLive show status from the hosts' timer (trust it when asked who is on stage or on deck): ${status}` : system;

  // A message that is only a comic's name is on_deck, read here so it is instant and cannot be misread.
  const lastText = parsed.data.messages[parsed.data.messages.length - 1]!.content;
  const record = (outcome: AiLogOutcome, replyText: string, cmd: LineupCommand | null) =>
    logAiExchange(createAdminClient() as unknown as AiLogClient, buildAiLogRow({ appId: published.app.id, hostEmail: who.email ?? "", message: lastText, reply: replyText, command: cmd, outcome, skipped, status }));
  // A pasted whole lineup skips the model: the host already confirmed it on the preview card.
  if (parsed.data.lineup) {
    const result = await setLineup({ lineupUrl: config.lineup_url, token, entries: parsed.data.lineup, hostRow: config.host_row === true });
    const setReply = result.ok ? `${result.text} The lineup updates within a minute.` : result.text;
    await record(result.ok ? "command" : "refused", setReply, null);
    return Response.json({ reply: setReply, command: null, changed: result.ok });
  }

  let reply = "";
  let command: LineupCommand | null = bareNameCommand(lastText, feed?.lineup ?? []);
  if (!command) {
    let answer: string;
    try {
      answer = await askLineupAi({ system: systemWithStatus, turns: parsed.data.messages, geminiKey, openrouterKey, deepseekKey, studioUrl, studioKey });
    } catch (error) {
      console.error(`openmic/ai: ${error instanceof Error ? error.message : String(error)}`);
      await record("error", "The AI didn't answer. Try again.", null);
      return Response.json({ error: "The AI didn't answer. Try again." }, { status: 502 });
    }
    ({ reply, command } = parseModelAnswer(answer));
  }
  if (!command) {
    await record("answered", reply, null);
    return Response.json({ reply, command: null });
  }

  // Without the lineup no change can be checked: say so plainly instead of "I don't see <name>".
  if (!feed) {
    const noLineup = "The lineup didn't load just now, so nothing was changed. Try again in a moment.";
    await record("refused", noLineup, null);
    return Response.json({ reply: noLineup, command: null, changed: false });
  }

  command = addToMove(command, feed?.lineup ?? [], skipped);

  // remove, no_show and back are live: they hide or restore a name in the overlay right away.
  if (isRemovalCommand(command)) {
    const removedRows = (removed?.names ?? []).map((name) => ({ name }));
    // remove/no_show also look at the removed names, so removing the same comic twice gives the same answer.
    const pool = command.type === "back" ? removedRows : [...(feed?.lineup ?? []), ...removedRows];
    const check = previewCommand(command, pool);
    if (!check.ok) {
      await record("refused", check.text, null);
      return Response.json({ reply: check.text, command: null });
    }
    const match = matchComic(command.name, pool);
    if (match.kind !== "one") {
      await record("refused", check.text, null);
      return Response.json({ reply: check.text, command: null });
    }
    await record("command", removalReply(command, match.name), { ...command, name: match.name });
    return Response.json({ reply: removalReply(command, match.name), command: { ...command, name: match.name } });
  }

  const preview = previewCommand(command, feed?.lineup ?? [], skipped);
  if (!preview.ok) {
    await record("refused", preview.text, null);
    return Response.json({ reply: preview.text, command: null });
  }
  // on_deck and performing are live on the hosts' phone, so they carry no "preview only" line.
  if (isSpotlightCommand(command)) {
    await record("command", preview.text, command);
    return Response.json({ reply: preview.text, command, unskip: skipTarget(command, feed?.lineup ?? [], skipped) ?? undefined });
  }

  // add, move and swap edit the Google Sheet; the lineup feed shows the change within a minute.
  if (isSheetCommand(command)) {
    const result = await editSheet({
      lineupUrl: config.lineup_url,
      token,
      command: resolveSheetCommand(command, feed?.lineup ?? []),
      hostRow: config.host_row === true,
    });
    // The sheet is already changed, so read it now and send the new lineup with the reply.
    const fresh = result.ok && config.lineup_url ? await readLineup(freshUrl(config.lineup_url), 3000) : null;
    const next = fresh ? applyRemovals(fresh, stored && stored.show_date === fresh.show_date ? stored : null).lineup : null;
    const after = next && next.length > 0 && lineupKey(next) !== lineupKey(feed?.lineup ?? []) ? next : undefined;
    const sheetReply = result.ok && !after ? `${result.text} The lineup updates within a minute.` : result.text;
    await record(result.ok ? "command" : "refused", sheetReply, result.ok ? command : null);
    return Response.json({
      reply: sheetReply,
      command: null,
      changed: result.ok,
      edited: result.ok ? resolveSheetCommand(command, feed?.lineup ?? []).name : undefined,
      lineup: after,
      unskip: result.ok ? (skipTarget(command, feed?.lineup ?? [], skipped) ?? undefined) : undefined,
    });
  }
  if (command.type === "undo") {
    await record("command", UNDO_NOT_AVAILABLE, command);
    return Response.json({ reply: UNDO_NOT_AVAILABLE, command: null });
  }
}
