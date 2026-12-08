import "server-only";
import { timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ClientReplyStatus, ClientRequestFile, ClientRequestStatus, Database } from "@/types/database";
import { CLIENT_REQUEST_BUCKET, clientRequestAppIds, isClientRequestsApp } from "./config";
import { parseClientRequestFiles } from "./paths";

/** A key shorter than this is treated as not configured, so a stray value can never become a weak secret. */
export const WORKER_KEY_MIN_LENGTH = 32;

/** Ten minutes: the same window the dashboard uses for its signed URLs. */
export const WORKER_SIGNED_URL_SECONDS = 600;

/** One GET lists at most this many requests; the Studio comes back every minute anyway. */
export const WORKER_LIST_LIMIT = 20;

/** Per cleanup call, so one run stays well inside a route's time limit. */
export const CLEANUP_ARCHIVE_LIMIT = 50;
export const CLEANUP_ABANDONED_LIMIT = 50;

/** Supabase keeps an archived request's files for this long, to cover a bad copy discovered late. */
export const ARCHIVE_GRACE_MS = 7 * 24 * 60 * 60 * 1000;

/** A row the browser never submitted is abandoned after this long. */
export const ABANDONED_UPLOAD_MS = 24 * 60 * 60 * 1000;

/** Owner files stay in Supabase for this long after the reply was sent; they are never archived to the Studio. */
export const OWNER_FILE_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

/** An owner reply the browser never submitted is abandoned after this long. */
export const ABANDONED_REPLY_MS = 24 * 60 * 60 * 1000;

/** The worker key from the environment, or null when it is unset or too short to trust. */
export function configuredWorkerKey(value: string | undefined = process.env.CLIENT_REQUEST_WORKER_KEY): string | null {
  const key = typeof value === "string" ? value.trim() : "";
  return key.length >= WORKER_KEY_MIN_LENGTH ? key : null;
}

/**
 * The response a worker request should get, or null when it may continue. With no usable key every route looks like
 * it does not exist (404); a configured server with the wrong key answers 401. The comparison is constant-time over
 * the whole header, including "Bearer ", and a different length never matches.
 */
export function checkWorkerAuthorization(request: Request, key: string | null = configuredWorkerKey()): Response | null {
  if (!key) return Response.json({ error: "Not found" }, { status: 404 });

  const given = Buffer.from(request.headers.get("authorization") ?? "", "utf8");
  const expected = Buffer.from(`Bearer ${key}`, "utf8");
  const matches = given.length === expected.length && timingSafeEqual(given, expected);
  return matches ? null : Response.json({ error: "Unauthorized" }, { status: 401 });
}

export interface WorkerRequestFile extends ClientRequestFile {
  /** A ten-minute signed download URL, or null when storage could not sign that path. */
  url: string | null;
}

export interface WorkerRequest {
  id: string;
  appId: string;
  clientName: string;
  submittedAt: string;
  message: string;
  files: WorkerRequestFile[];
}

/**
 * The oldest submitted requests the Studio has not confirmed yet: `new` or `done`, not archived, only for apps in
 * `CLIENT_REQUEST_APP_IDS`, at most twenty. Files come with ten-minute signed download URLs, made here so the Studio
 * never holds a Supabase key.
 */
export async function listWorkerRequests(
  admin: SupabaseClient<Database> = createAdminClient()
): Promise<WorkerRequest[]> {
  const appIds = clientRequestAppIds();
  if (appIds.length === 0) return [];

  const { data: rows, error } = await admin
    .from("client_requests")
    .select("id, app_id, link_id, message, files, submitted_at")
    .in("app_id", appIds)
    .in("status", ["new", "done"])
    .is("archived_at", null)
    .not("submitted_at", "is", null)
    .order("submitted_at", { ascending: true })
    .limit(WORKER_LIST_LIMIT);
  if (error) throw new Error(`client request list failed: ${error.message}`);
  if (!rows || rows.length === 0) return [];

  const linkIds = [...new Set(rows.map((row) => row.link_id))];
  const { data: links, error: linkError } = await admin
    .from("client_request_links")
    .select("id, client_name")
    .in("id", linkIds);
  if (linkError) throw new Error(`client request link lookup failed: ${linkError.message}`);
  const clientNameById = new Map((links ?? []).map((link) => [link.id, link.client_name]));

  const filesByRow = rows.map((row) => parseClientRequestFiles(row.files));
  const allPaths = [...new Set(filesByRow.flatMap((files) => files.map((file) => file.path)))];
  const urlByPath = new Map<string, string>();
  for (let index = 0; index < allPaths.length; index += 100) {
    const { data: signed, error: signError } = await admin.storage
      .from(CLIENT_REQUEST_BUCKET)
      .createSignedUrls(allPaths.slice(index, index + 100), WORKER_SIGNED_URL_SECONDS);
    if (signError) throw new Error(`client request signed URLs failed: ${signError.message}`);
    for (const item of signed ?? []) {
      if (item.path && item.signedUrl) urlByPath.set(item.path, item.signedUrl);
    }
  }

  return rows.map((row, index) => ({
    id: row.id,
    appId: row.app_id,
    clientName: clientNameById.get(row.link_id) ?? "Client",
    submittedAt: row.submitted_at ?? "",
    message: row.message,
    files: (filesByRow[index] ?? []).map((file) => ({ ...file, url: urlByPath.get(file.path) ?? null })),
  }));
}

export interface ArchiveFileInput {
  path: string;
  size: number;
}

/**
 * The `{ files: [{ path, size }] }` body of an archive confirmation, or null when any part of it is off. The Studio
 * may only confirm names and sizes, never types or URLs of its own.
 */
export function parseArchiveBody(input: unknown): ArchiveFileInput[] | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const files = (input as { files?: unknown }).files;
  if (!Array.isArray(files)) return null;

  const parsed: ArchiveFileInput[] = [];
  for (const item of files) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const { path, size } = item as { path?: unknown; size?: unknown };
    if (typeof path !== "string" || path === "" || path.length > 1024) return null;
    if (typeof size !== "number" || !Number.isSafeInteger(size) || size <= 0) return null;
    parsed.push({ path, size });
  }
  return parsed;
}

/**
 * Whether the Studio's list is exactly the row's list: the same number of entries, every stored path present once with
 * the stored size. A missing file, an extra one, a different size or a repeated path all say "not a copy of this".
 */
export function filesMatchRequest(stored: ClientRequestFile[], given: ArchiveFileInput[]): boolean {
  if (given.length !== stored.length) return false;

  const expected = new Map(stored.map((file) => [file.path, file.size]));
  if (expected.size !== stored.length) return false;

  for (const file of given) {
    if (expected.get(file.path) !== file.size) return false;
    expected.delete(file.path);
  }
  return expected.size === 0;
}

export type ArchiveOutcome =
  | { ok: true; already: boolean }
  | { ok: false; status: 400 | 404 | 409 | 500; error: string };

/**
 * Confirms that one request's files are saved on the Studio. The row is marked only when the given list matches its
 * files exactly; a repeat call on an already-marked row is a success with no change.
 */
export async function archiveWorkerRequest(
  requestId: string,
  files: ArchiveFileInput[],
  admin: SupabaseClient<Database> = createAdminClient(),
  now: Date = new Date()
): Promise<ArchiveOutcome> {
  const { data: row, error } = await admin
    .from("client_requests")
    .select("id, app_id, files, archived_at")
    .eq("id", requestId)
    .maybeSingle();
  if (error) return { ok: false, status: 500, error: "Couldn't read that request." };
  if (!row || !isClientRequestsApp(row.app_id)) return { ok: false, status: 404, error: "Not found" };
  if (row.archived_at) return { ok: true, already: true };

  const stored = parseClientRequestFiles(row.files);
  const rawCount = Array.isArray(row.files) ? row.files.length : 0;
  if (stored.length !== rawCount || !filesMatchRequest(stored, files)) {
    return { ok: false, status: 409, error: "The file list does not match this request." };
  }

  const { error: updateError } = await admin
    .from("client_requests")
    .update({ archived_at: now.toISOString() })
    .eq("id", requestId)
    .is("archived_at", null);
  if (updateError) return { ok: false, status: 500, error: "Couldn't mark that request as archived." };

  return { ok: true, already: false };
}

export interface CleanupCounts {
  archivedChecked: number;
  archivedCleaned: number;
  archivedFailed: number;
  abandonedChecked: number;
  abandonedDeleted: number;
  abandonedFailed: number;
  ownerFilesChecked: number;
  ownerFilesCleaned: number;
  ownerFilesFailed: number;
  abandonedRepliesChecked: number;
  abandonedRepliesDeleted: number;
  abandonedRepliesFailed: number;
}

/**
 * Whether cleanup (a) may touch this row: archived, files still present, and submitted more than seven days ago. A row
 * that was never archived is never eligible, no matter how old it is.
 */
export function isArchiveCleanupDue(
  row: { archived_at: string | null; files_removed_at: string | null; submitted_at: string | null },
  now: Date
): boolean {
  if (!row.archived_at || row.files_removed_at || !row.submitted_at) return false;
  const submitted = Date.parse(row.submitted_at);
  return Number.isFinite(submitted) && submitted < now.getTime() - ARCHIVE_GRACE_MS;
}

/** Whether cleanup (b) may delete this row: still `uploading` and created more than 24 hours ago. */
export function isAbandonedUpload(row: { status: ClientRequestStatus; created_at: string }, now: Date): boolean {
  if (row.status !== "uploading") return false;
  const created = Date.parse(row.created_at);
  return Number.isFinite(created) && created < now.getTime() - ABANDONED_UPLOAD_MS;
}

/**
 * Whether cleanup (c) may remove an owner reply's files: sent, still carrying files, not already removed, and sent
 * more than 30 days ago. An `uploading` reply is handled by the abandoned-reply cleanup instead.
 */
export function isOwnerFileCleanupDue(
  row: { status: ClientReplyStatus; created_at: string; files_removed_at: string | null; files: unknown },
  now: Date
): boolean {
  if (row.status !== "sent" || row.files_removed_at) return false;
  if (parseClientRequestFiles(row.files).length === 0) return false;
  const created = Date.parse(row.created_at);
  return Number.isFinite(created) && created < now.getTime() - OWNER_FILE_RETENTION_MS;
}

/** Whether cleanup (d) may delete this reply row: still `uploading` and created more than 24 hours ago. */
export function isAbandonedReply(row: { status: ClientReplyStatus; created_at: string }, now: Date): boolean {
  if (row.status !== "uploading") return false;
  const created = Date.parse(row.created_at);
  return Number.isFinite(created) && created < now.getTime() - ABANDONED_REPLY_MS;
}

/**
 * The object paths of one row, but only when every entry is well formed and sits under that row's own folder. A
 * corrupted row is refused whole, so cleanup never removes a path that belongs to something else.
 */
function ownObjectPaths(row: { id: string; app_id: string; files: unknown }): string[] | null {
  const rawCount = Array.isArray(row.files) ? row.files.length : 0;
  const files = parseClientRequestFiles(row.files);
  if (files.length !== rawCount) return null;

  const prefix = `${row.app_id}/${row.id}/`;
  if (files.some((file) => !file.path.startsWith(prefix))) return null;
  return files.map((file) => file.path);
}

/**
 * One cleanup pass. (a) For archived client requests submitted over seven days ago, remove the stored objects and only
 * then set `files_removed_at`; a row that is not archived can never reach this. (b) Delete client `uploading` rows over
 * 24 hours old, after removing whatever reached storage at their paths. (c) For sent owner replies over 30 days old,
 * remove the owner's files and set `files_removed_at`; the message stays. (d) Delete `uploading` owner replies over 24
 * hours old the same way as (b). At most 50 rows per part per call.
 */
export async function cleanupClientFiles(
  admin: SupabaseClient<Database> = createAdminClient(),
  now: Date = new Date()
): Promise<CleanupCounts> {
  const counts: CleanupCounts = {
    archivedChecked: 0,
    archivedCleaned: 0,
    archivedFailed: 0,
    abandonedChecked: 0,
    abandonedDeleted: 0,
    abandonedFailed: 0,
    ownerFilesChecked: 0,
    ownerFilesCleaned: 0,
    ownerFilesFailed: 0,
    abandonedRepliesChecked: 0,
    abandonedRepliesDeleted: 0,
    abandonedRepliesFailed: 0,
  };

  const appIds = clientRequestAppIds();
  if (appIds.length === 0) return counts;

  const archiveCutoff = new Date(now.getTime() - ARCHIVE_GRACE_MS).toISOString();
  const { data: archivedRows, error: archivedError } = await admin
    .from("client_requests")
    .select("id, app_id, files, archived_at, files_removed_at, submitted_at")
    .in("app_id", appIds)
    .not("archived_at", "is", null)
    .is("files_removed_at", null)
    .lt("submitted_at", archiveCutoff)
    .order("submitted_at", { ascending: true })
    .limit(CLEANUP_ARCHIVE_LIMIT);
  if (archivedError) throw new Error(`archived request cleanup lookup failed: ${archivedError.message}`);

  for (const row of archivedRows ?? []) {
    counts.archivedChecked += 1;
    // The query already says this; checking again keeps a stale read or a race from ever costing a file.
    if (!isArchiveCleanupDue(row, now)) continue;

    const paths = ownObjectPaths(row);
    if (!paths) {
      counts.archivedFailed += 1;
      console.error("client request cleanup skipped a row with malformed file paths:", row.id);
      continue;
    }

    if (paths.length > 0) {
      const { error: removeError } = await admin.storage.from(CLIENT_REQUEST_BUCKET).remove(paths);
      if (removeError) {
        counts.archivedFailed += 1;
        console.error("client request cleanup could not remove files:", removeError.message);
        continue;
      }
    }

    // The not-null archive condition is repeated here on purpose: files may only go once a copy was confirmed.
    const { error: updateError } = await admin
      .from("client_requests")
      .update({ files_removed_at: now.toISOString() })
      .eq("id", row.id)
      .not("archived_at", "is", null)
      .is("files_removed_at", null);
    if (updateError) {
      counts.archivedFailed += 1;
      console.error("client request cleanup could not mark files removed:", updateError.message);
      continue;
    }
    counts.archivedCleaned += 1;
  }

  const abandonedCutoff = new Date(now.getTime() - ABANDONED_UPLOAD_MS).toISOString();
  const { data: abandonedRows, error: abandonedError } = await admin
    .from("client_requests")
    .select("id, app_id, files, status, created_at")
    .in("app_id", appIds)
    .eq("status", "uploading")
    .lt("created_at", abandonedCutoff)
    .order("created_at", { ascending: true })
    .limit(CLEANUP_ABANDONED_LIMIT);
  if (abandonedError) throw new Error(`abandoned upload cleanup lookup failed: ${abandonedError.message}`);

  for (const row of abandonedRows ?? []) {
    counts.abandonedChecked += 1;
    if (!isAbandonedUpload(row, now)) continue;

    const paths = ownObjectPaths(row);
    if (!paths) {
      counts.abandonedFailed += 1;
      console.error("abandoned upload cleanup skipped a row with malformed file paths:", row.id);
      continue;
    }

    if (paths.length > 0) {
      const { error: removeError } = await admin.storage.from(CLIENT_REQUEST_BUCKET).remove(paths);
      if (removeError) {
        // Keep the row: it is the only record of what to remove, so a later run can try again.
        counts.abandonedFailed += 1;
        console.error("abandoned upload cleanup could not remove files:", removeError.message);
        continue;
      }
    }

    const { error: deleteError } = await admin
      .from("client_requests")
      .delete()
      .eq("id", row.id)
      .eq("status", "uploading");
    if (deleteError) {
      counts.abandonedFailed += 1;
      console.error("abandoned upload cleanup could not delete the row:", deleteError.message);
      continue;
    }
    counts.abandonedDeleted += 1;
  }

  const ownerCutoff = new Date(now.getTime() - OWNER_FILE_RETENTION_MS).toISOString();
  const { data: ownerRows, error: ownerError } = await admin
    .from("client_replies")
    .select("id, app_id, files, status, created_at, files_removed_at")
    .in("app_id", appIds)
    .eq("status", "sent")
    .filter("files", "neq", "[]")
    .is("files_removed_at", null)
    .lt("created_at", ownerCutoff)
    .order("created_at", { ascending: true })
    .limit(CLEANUP_ARCHIVE_LIMIT);
  if (ownerError) throw new Error(`owner reply cleanup lookup failed: ${ownerError.message}`);

  for (const row of ownerRows ?? []) {
    counts.ownerFilesChecked += 1;
    // The query already says this; checking again keeps a stale read or a race from ever costing a file.
    if (!isOwnerFileCleanupDue(row, now)) continue;

    const paths = ownObjectPaths(row);
    if (!paths) {
      counts.ownerFilesFailed += 1;
      console.error("owner reply cleanup skipped a row with malformed file paths:", row.id);
      continue;
    }

    const { error: removeError } = await admin.storage.from(CLIENT_REQUEST_BUCKET).remove(paths);
    if (removeError) {
      // Keep files_removed_at null: the row is the record of what to remove, so a later run can retry.
      counts.ownerFilesFailed += 1;
      console.error("owner reply cleanup could not remove files:", removeError.message);
      continue;
    }

    const { error: updateError } = await admin
      .from("client_replies")
      .update({ files_removed_at: now.toISOString() })
      .eq("id", row.id)
      .eq("status", "sent")
      .is("files_removed_at", null);
    if (updateError) {
      counts.ownerFilesFailed += 1;
      console.error("owner reply cleanup could not mark files removed:", updateError.message);
      continue;
    }
    counts.ownerFilesCleaned += 1;
  }

  const abandonedReplyCutoff = new Date(now.getTime() - ABANDONED_REPLY_MS).toISOString();
  const { data: abandonedReplyRows, error: abandonedReplyError } = await admin
    .from("client_replies")
    .select("id, app_id, files, status, created_at")
    .in("app_id", appIds)
    .eq("status", "uploading")
    .lt("created_at", abandonedReplyCutoff)
    .order("created_at", { ascending: true })
    .limit(CLEANUP_ABANDONED_LIMIT);
  if (abandonedReplyError) throw new Error(`abandoned reply cleanup lookup failed: ${abandonedReplyError.message}`);

  for (const row of abandonedReplyRows ?? []) {
    counts.abandonedRepliesChecked += 1;
    if (!isAbandonedReply(row, now)) continue;

    const paths = ownObjectPaths(row);
    if (!paths) {
      counts.abandonedRepliesFailed += 1;
      console.error("abandoned reply cleanup skipped a row with malformed file paths:", row.id);
      continue;
    }

    if (paths.length > 0) {
      const { error: removeError } = await admin.storage.from(CLIENT_REQUEST_BUCKET).remove(paths);
      if (removeError) {
        // Keep the row: it is the only record of what to remove, so a later run can try again.
        counts.abandonedRepliesFailed += 1;
        console.error("abandoned reply cleanup could not remove files:", removeError.message);
        continue;
      }
    }

    const { error: deleteError } = await admin
      .from("client_replies")
      .delete()
      .eq("id", row.id)
      .eq("status", "uploading");
    if (deleteError) {
      counts.abandonedRepliesFailed += 1;
      console.error("abandoned reply cleanup could not delete the row:", deleteError.message);
      continue;
    }
    counts.abandonedRepliesDeleted += 1;
  }

  return counts;
}
