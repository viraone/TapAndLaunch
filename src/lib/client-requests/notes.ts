import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/types/database";
import { siteOrigin } from "@/lib/site";
import { getRootDomain } from "@/lib/tenant";
import { CLIENT_REQUEST_BUCKET, clientRequestAppIds, clientRequestsInboxPath, isClientChangesApp, isClientFlyerApp, isClientRequestsApp } from "./config";
import { isFlyerImageFile, isReplacementFlyerFollowUp, type CaptionCandidateMessage } from "./flyer-caption";
import { parseClientRequestFiles } from "./paths";
import { loadAppSite, saveSuggestion } from "./changes";
import { notifyOwnerPhones } from "./owner-push";

/** The notes queue is small because the Studio asks every minute; ten is one comfortable pass. */
export const NOTES_QUEUE_LIMIT = 10;

/** How many earlier messages/replies the model gets as context. */
export const NOTES_CONTEXT_LIMIT = 20;

/** Rows read to find ten requests that actually have a message or files. */
const NOTES_SCAN_LIMIT = 100;

export const NOTE_SUMMARY_MAX = 2000;
export const NOTE_DRAFT_MAX = 4000;
export const NOTE_KINDS = ["post", "website", "question", "business", "cancel", "chat"] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];
const NOTES_SIGNED_URL_SECONDS = 300;
const NOTES_MAX_IMAGES = 3;

const SECRET_VALUE_RE =
  /\b(pass(?:word|code|phrase)|(?:login|verification|2fa|one[- ]time|auth|access|security)\s+code|pin)\s*(?:is|=|:)\s*([^\s,;.!?]{3,})/gi;

/** Defense-in-depth: never copy obvious passwords or login/verification codes into saved notes. */
export function redactSensitiveSecrets(text: string): string {
  return text.replace(SECRET_VALUE_RE, "$1: [redacted]");
}

export interface NoteFileView {
  name: string;
  type: string;
  url?: string | null;
}

export interface NoteContextView {
  from: "client" | "owner";
  body: string;
  files: NoteFileView[];
  at: string;
}

export interface NoteAppContextView {
  appUrl: string | null;
  showsManagerUrl: string;
  pages: { name: string; path: string; isHome: boolean }[];
  upcomingShows: {
    title: string;
    startsAt: string;
    hasFlyer: boolean;
    hasTicketLink: boolean;
    performerCount: number;
  }[];
}

export interface NoteRequestView {
  id: string;
  appName: string;
  clientName: string;
  submittedAt: string;
  message: string;
  files: NoteFileView[];
  /** Up to six earlier messages/replies in the same link, oldest first. Never a file URL. */
  context: NoteContextView[];
  /** The editable text on that app's site, so the Studio can propose changes against real keys. */
  fields: { key: string; label: string; current: string; max: number }[];
  appContext?: NoteAppContextView;
}

function filesOf(value: unknown): NoteFileView[] {
  return parseClientRequestFiles(value).map((file) => ({ name: file.name, type: file.type }));
}

export async function loadAppContext(
  admin: SupabaseClient<Database>,
  app: { id: string; slug: string; custom_domain: string | null; status: string }
): Promise<NoteAppContextView> {
  const showsManagerUrl = `${siteOrigin()}/shows/${app.id}`;

  let appUrl: string | null = null;
  if (app.status !== "published") {
    appUrl = null;
  } else if (app.custom_domain?.trim()) {
    appUrl = `https://${app.custom_domain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  } else {
    const rootDomain = getRootDomain();
    const protocol = rootDomain.startsWith("localhost") || rootDomain.startsWith("127.") ? "http" : "https";
    appUrl = `${protocol}://${app.slug}.${rootDomain}`;
  }

  try {
    const [pagesResult, eventsResult] = await Promise.all([
      admin
        .from("pages")
        .select("name, path, is_home")
        .eq("app_id", app.id)
        .order("position", { ascending: true })
        .limit(20),
      admin
        .from("events")
        .select("id, title, starts_at, image_url, ticket_url")
        .eq("app_id", app.id)
        .gte("starts_at", new Date(Date.now() - 6 * 3600_000).toISOString())
        .order("starts_at", { ascending: true })
        .limit(10),
    ]);

    const pages = (pagesResult.data ?? []).map((row) => ({
      name: row.name,
      path: row.path,
      isHome: row.is_home,
    }));

    const events = eventsResult.data ?? [];
    const counts = new Map<string, number>();
    if (events.length > 0) {
      const eventIds = events.map((row) => row.id);
      const { data: performerRows } = await admin
        .from("event_performers")
        .select("event_id")
        .in("event_id", eventIds);
      for (const row of performerRows ?? []) {
        counts.set(row.event_id, (counts.get(row.event_id) ?? 0) + 1);
      }
    }

    const upcomingShows = events.map((row) => ({
      title: row.title,
      startsAt: row.starts_at,
      hasFlyer: Boolean(row.image_url),
      hasTicketLink: Boolean(row.ticket_url),
      performerCount: counts.get(row.id) ?? 0,
    }));

    return { appUrl, showsManagerUrl, pages, upcomingShows };
  } catch (error) {
    console.error("notes app context lookup failed:", error instanceof Error ? error.message : error);
    return { appUrl, showsManagerUrl, pages: [], upcomingShows: [] };
  }
}

export async function loadEarlierContext(
  admin: SupabaseClient<Database>,
  linkId: string,
  before: string
): Promise<NoteContextView[]> {
  const [requestResult, replyResult] = await Promise.all([
    admin
      .from("client_requests")
      .select("id, message, files, submitted_at")
      .eq("link_id", linkId)
      .in("status", ["new", "done"])
      .lt("submitted_at", before)
      .order("submitted_at", { ascending: false })
      .limit(NOTES_CONTEXT_LIMIT),
    admin
      .from("client_replies")
      .select("id, body, files, created_at")
      .eq("link_id", linkId)
      // A reply still uploading is not part of the conversation Qwen should see.
      .eq("status", "sent")
      .lt("created_at", before)
      .order("created_at", { ascending: false })
      .limit(NOTES_CONTEXT_LIMIT),
  ]);
  if (requestResult.error || replyResult.error) {
    // Context is a nice-to-have; a failed lookup must not hold a request back from being noted.
    console.error(
      "notes context lookup failed:",
      requestResult.error?.message ?? replyResult.error?.message ?? "unknown error"
    );
    return [];
  }

  const items: (NoteContextView & { sortKey: string })[] = [
    ...(requestResult.data ?? []).map((row) => ({
      from: "client" as const,
      body: row.message ?? "",
      files: filesOf(row.files),
      at: row.submitted_at ?? "",
      sortKey: row.submitted_at ?? "",
    })),
    ...(replyResult.data ?? []).map((row) => ({
      from: "owner" as const,
      body: row.body,
      files: filesOf(row.files),
      at: row.created_at,
      sortKey: row.created_at,
    })),
  ];
  items.sort((a, b) => a.sortKey.localeCompare(b.sortKey));

  return items.slice(-NOTES_CONTEXT_LIMIT).map((item) => ({
    from: item.from,
    body: item.body,
    files: item.files,
    at: item.at,
  }));
}

/**
 * The Studio's note queue: submitted requests in `CLIENT_REQUEST_APP_IDS` that Qwen has not noted yet and that carry
 * a message or at least one file, oldest first, at most ten. File names and types only; no download URLs.
 */
export async function listRequestsForNotes(
  admin: SupabaseClient<Database> = createAdminClient()
): Promise<NoteRequestView[]> {
  const appIds = clientRequestAppIds();
  if (appIds.length === 0) return [];

  const { data: rows, error } = await admin
    .from("client_requests")
    .select("id, app_id, link_id, message, files, files_removed_at, submitted_at")
    .in("app_id", appIds)
    .in("status", ["new", "done"])
    .is("ai_noted_at", null)
    .not("submitted_at", "is", null)
    .order("submitted_at", { ascending: true })
    .limit(NOTES_SCAN_LIMIT);
  if (error) throw new Error(`notes request list failed: ${error.message}`);

  const pending = (rows ?? [])
    .filter((row) => (row.message ?? "").trim() !== "" || parseClientRequestFiles(row.files).length > 0)
    .slice(0, NOTES_QUEUE_LIMIT);
  if (pending.length === 0) return [];

  const linkIds = [...new Set(pending.map((row) => row.link_id))];
  const [appResult, linkResult] = await Promise.all([
    admin.from("apps").select("id, name, slug, custom_domain, status").in("id", appIds),
    admin.from("client_request_links").select("id, client_name").in("id", linkIds),
  ]);
  if (appResult.error) throw new Error(`notes app lookup failed: ${appResult.error.message}`);
  if (linkResult.error) throw new Error(`notes link lookup failed: ${linkResult.error.message}`);

  const appNameById = new Map((appResult.data ?? []).map((app) => [app.id, app.name]));
  const clientNameById = new Map((linkResult.data ?? []).map((link) => [link.id, link.client_name]));

  const appContextByAppId = new Map<string, NoteAppContextView>();
  for (const appId of new Set(pending.map((row) => row.app_id))) {
    const app = (appResult.data ?? []).find((a) => a.id === appId);
    if (app) {
      appContextByAppId.set(
        appId,
        await loadAppContext(admin, {
          id: app.id,
          slug: app.slug,
          custom_domain: app.custom_domain,
          status: app.status,
        })
      );
    }
  }

  const fieldsByAppId = new Map<string, NoteRequestView["fields"]>();
  for (const appId of new Set(pending.map((row) => row.app_id))) {
    if (!isClientChangesApp(appId)) {
      fieldsByAppId.set(appId, []);
      continue;
    }
    try {
      const site = await loadAppSite(admin, appId);
      fieldsByAppId.set(
        appId,
        (site?.targets ?? []).map((target) => ({
          key: target.key,
          label: target.label,
          current: target.current,
          max: target.max,
        }))
      );
    } catch (error) {
      console.error("notes field lookup failed:", error instanceof Error ? error.message : error);
      fieldsByAppId.set(appId, []);
    }
  }

  // Sign short-lived image URLs for the CURRENT request's images only (never earlier context messages).
  const pathsToSign: string[] = [];
  for (const row of pending) {
    if (row.files_removed_at) continue;
    let count = 0;
    for (const file of parseClientRequestFiles(row.files)) {
      if (count >= NOTES_MAX_IMAGES) break;
      if (!file.path || !isFlyerImageFile(file)) continue;
      pathsToSign.push(file.path);
      count += 1;
    }
  }
  const urlByPath = new Map<string, string>();
  if (pathsToSign.length > 0) {
    try {
      const uniquePaths = [...new Set(pathsToSign)];
      const { data: signed, error: signError } = await admin.storage
        .from(CLIENT_REQUEST_BUCKET)
        .createSignedUrls(uniquePaths, NOTES_SIGNED_URL_SECONDS);
      if (signError) throw new Error(signError.message);
      for (const item of signed ?? []) {
        if (item.path && item.signedUrl) urlByPath.set(item.path, item.signedUrl);
      }
    } catch (error) {
      console.error("notes image signing failed:", error instanceof Error ? error.message : error);
    }
  }

  const requests: NoteRequestView[] = [];
  for (const row of pending) {
    const submittedAt = row.submitted_at ?? "";
    let signedCount = 0;
    const files: NoteFileView[] = parseClientRequestFiles(row.files).map((file) => {
      if (!row.files_removed_at && signedCount < NOTES_MAX_IMAGES && file.path && isFlyerImageFile(file)) {
        signedCount += 1;
        const url = urlByPath.get(file.path);
        return url ? { name: file.name, type: file.type, url } : { name: file.name, type: file.type };
      }
      return { name: file.name, type: file.type };
    });
    requests.push({
      id: row.id,
      appName: appNameById.get(row.app_id) ?? "your app",
      clientName: clientNameById.get(row.link_id) ?? "your client",
      submittedAt,
      message: row.message ?? "",
      files,
      context: await loadEarlierContext(admin, row.link_id, submittedAt),
      fields: fieldsByAppId.get(row.app_id) ?? [],
      appContext: appContextByAppId.get(row.app_id),
    });
  }
  return requests;
}

export interface NoteBody {
  summary: string;
  draft: string;
  kind?: NoteKind;
  change?: unknown;
}

/** `{ summary, draft, kind?, change? }` from the Studio, or null when invalid. */
export function parseNoteBody(input: unknown): NoteBody | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const {
    summary: rawSummary,
    draft: rawDraft,
    kind: rawKind,
  } = input as { summary?: unknown; draft?: unknown; kind?: unknown };
  if (rawSummary !== undefined && rawSummary !== null && typeof rawSummary !== "string") return null;
  if (rawDraft !== undefined && rawDraft !== null && typeof rawDraft !== "string") return null;

  let kind: NoteKind | undefined;
  if (rawKind !== undefined && rawKind !== null) {
    if (typeof rawKind !== "string" || !(NOTE_KINDS as readonly string[]).includes(rawKind)) {
      return null;
    }
    kind = rawKind as NoteKind;
  }

  if (kind === "chat") {
    return { summary: "", draft: "", kind: "chat" };
  }

  if (typeof rawSummary !== "string") return null;
  const summary = rawSummary.trim();
  const draft = (typeof rawDraft === "string" ? rawDraft : "").trim();
  if (!summary || summary.length > NOTE_SUMMARY_MAX) return null;
  if (draft.length > NOTE_DRAFT_MAX) return null;
  if (summary.includes("\u0000") || draft.includes("\u0000")) return null;
  const result: NoteBody = { summary, draft };
  if (kind !== undefined) result.kind = kind;
  const rawChange = (input as { change?: unknown }).change;
  if (
    (kind === undefined || kind === "website") &&
    rawChange &&
    typeof rawChange === "object" &&
    !Array.isArray(rawChange)
  ) {
    result.change = rawChange;
  }
  return result;
}

export type NoteOutcome =
  | { ok: true }
  | { ok: false; status: 400 | 404 | 500; error: string };

/**
 * Stores one request's Qwen note. Only apps in `CLIENT_REQUEST_APP_IDS` and only submitted requests are eligible;
 * an empty draft is stored as null. A repeat call overwrites the previous note.
 */
export async function saveRequestNote(
  requestId: string,
  summary: string,
  draft: string,
  admin: SupabaseClient<Database> = createAdminClient(),
  now: Date = new Date(),
  change?: unknown,
  kind?: NoteKind
): Promise<NoteOutcome> {
  const { data: row, error } = await admin
    .from("client_requests")
    .select("id, app_id, link_id, status")
    .eq("id", requestId)
    .maybeSingle();
  if (error) return { ok: false, status: 500, error: "Couldn't read that request." };
  if (!row || !isClientRequestsApp(row.app_id)) return { ok: false, status: 404, error: "Not found" };
  if (row.status !== "new" && row.status !== "done") {
    return { ok: false, status: 404, error: "Not found" };
  }

  // "chat" ("Ty", "Yo"): mark noted so Qwen won't re-read it, but show NO note and NO suggested reply.
  if (kind === "chat") {
    const { error: chatErr } = await admin
      .from("client_requests")
      .update({
        ai_summary: null,
        ai_draft: null,
        ai_noted_at: now.toISOString(),
      })
      .eq("id", requestId)
      .eq("app_id", row.app_id);
    if (chatErr) return { ok: false, status: 500, error: "Couldn't save the note." };
    return { ok: true };
  }

  let isReplacementFollowUp = false;
  if (isClientFlyerApp(row.app_id)) {
    try {
      const [{ data: reqRows }, { data: repRows }] = await Promise.all([
        admin
          .from("client_requests")
          .select("id, message, files, created_at, submitted_at")
          .eq("link_id", row.link_id)
          .not("submitted_at", "is", null),
        admin
          .from("client_replies")
          .select("id, body, files, created_at")
          .eq("link_id", row.link_id)
          .eq("status", "sent"),
      ]);
      const thread: CaptionCandidateMessage[] = [
        ...(reqRows ?? []).map((r) => ({
          id: r.id,
          from: "client" as const,
          at: r.submitted_at ?? r.created_at,
          body: r.message ?? "",
          files: parseClientRequestFiles(r.files),
        })),
        ...(repRows ?? []).map((r) => ({
          id: r.id,
          from: "owner" as const,
          at: r.created_at,
          body: r.body ?? "",
          files: parseClientRequestFiles(r.files),
        })),
      ];
      thread.sort(
        (a, b) =>
          Date.parse(a.at) - Date.parse(b.at) ||
          (a.from === b.from ? a.id.localeCompare(b.id) : a.from === "client" ? -1 : 1)
      );
      isReplacementFollowUp = isReplacementFlyerFollowUp(thread, requestId);
    } catch {
      isReplacementFollowUp = false;
    }
  }

  const finalSummary =
    isReplacementFollowUp && /\b(?:website|web\s*site|site|page)\b/i.test(summary)
      ? "Your client wants you to use the replacement flyer they just sent for the Instagram post (not a website change)."
      : summary;

  const safeSummary = redactSensitiveSecrets(finalSummary);
  const safeDraft =
    kind === "post" || kind === "cancel"
      ? null
      : draft
        ? redactSensitiveSecrets(draft)
        : null;

  const { error: updateError } = await admin
    .from("client_requests")
    .update({
      ai_summary: safeSummary,
      ai_draft: safeDraft,
      ai_noted_at: now.toISOString(),
    })
    .eq("id", requestId)
    .eq("app_id", row.app_id);
  if (updateError) return { ok: false, status: 500, error: "Couldn't save the note." };

  if (
    !isReplacementFollowUp &&
    (kind === undefined || kind === "website") &&
    change !== undefined &&
    isClientChangesApp(row.app_id)
  ) {
    try {
      const saved = await saveSuggestion(admin, row.app_id, requestId, change);
      if (saved?.status === "proposed") {
        await notifyOwnerPhones(admin, row.app_id, {
          title: "Ready to approve",
          body: saved.edits.map((e) => `${e.short}: ${e.after}`).join(" · ").slice(0, 120),
          url: clientRequestsInboxPath(row.app_id),
        });
      }
    } catch (error) {
      console.error("client change suggestion failed:", error instanceof Error ? error.message : error);
    }
  }

  return { ok: true };
}
