import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/types/database";
import { CLIENT_REQUEST_BUCKET, isClientFlyerApp } from "./config";
import {
  addNamesToCaption,
  findEarlierGoodFlyerJob,
  isFlyerImageFile,
  isValidShowDate,
  selectNearbyClientCaption,
  type CaptionCandidateMessage,
} from "./flyer-caption";
import type {
  ClientFlyerCaptionChoice,
  ClientFlyerCaptionSource,
  ClientFlyerJobStatus,
  FlyerJobView,
} from "./flyer-types";
import { parseClientRequestFiles } from "./paths";

const FLYER_SIGNED_URL_SECONDS = 600;
const MAX_QUEUED_JOBS = 10;
export const MAX_SCAN_ATTEMPTS = 3;

type FlyerJobRow = Database["public"]["Tables"]["client_flyer_jobs"]["Row"];

const FLYER_JOB_SELECT =
  "id, request_id, file_index, status, show_date, folder_path, flyer_file, caption_file, caption_source, caption_text, replaces_job_id, caption_choice, added_names, suggested_caption, is_flyer, scanned_at, scan_attempts, scan_error, headliners, features, error, updated_at";

function toView(row: Pick<
  FlyerJobRow,
  | "id"
  | "request_id"
  | "file_index"
  | "status"
  | "show_date"
  | "folder_path"
  | "flyer_file"
  | "caption_file"
  | "caption_source"
  | "caption_text"
  | "replaces_job_id"
  | "caption_choice"
  | "added_names"
  | "suggested_caption"
  | "is_flyer"
  | "scanned_at"
  | "scan_attempts"
  | "scan_error"
  | "headliners"
  | "features"
  | "error"
  | "updated_at"
>): FlyerJobView {
  return {
    id: row.id,
    requestId: row.request_id,
    fileIndex: row.file_index,
    status: row.status,
    showDate: row.show_date ?? null,
    folderPath: row.folder_path ?? null,
    flyerFile: row.flyer_file ?? null,
    captionFile: row.caption_file ?? null,
    captionSource: row.caption_source ?? null,
    captionText: row.caption_text ?? null,
    replacesJobId: row.replaces_job_id ?? null,
    captionChoice: row.caption_choice ?? null,
    addedNames: row.added_names ?? [],
    suggestedCaption: row.suggested_caption ?? null,
    isFlyer: row.is_flyer ?? null,
    scannedAt: row.scanned_at ?? null,
    scanAttempts: row.scan_attempts ?? 0,
    scanError: row.scan_error ?? null,
    headliners: row.headliners ?? [],
    features: row.features ?? [],
    error: row.error ?? null,
    updatedAt: row.updated_at,
  };
}

export type QueueFlyerJobResult =
  | { ok: true; job: FlyerJobView; created: boolean }
  | { ok: false; status: number; error: string };

export interface QueueFlyerJobOptions {
  captionChoice?: ClientFlyerCaptionChoice | null;
  replacesJobId?: string | null;
  addedNames?: string[] | null;
  suggestedCaption?: string | null;
}

/**
 * Queue one client flyer image to be staged on the owner's MacBook emulator.
 * Idempotent for queued/running/ready jobs; re-queues a failed job on retry.
 * When an earlier good caption exists for this app (excluding caption-2.txt),
 * refuses with 400 until the owner picks reuse / add_names / new.
 */
export async function queueFlyerJob(
  appId: string,
  requestId: string,
  fileIndex: number,
  admin: SupabaseClient<Database> = createAdminClient(),
  options: QueueFlyerJobOptions = {}
): Promise<QueueFlyerJobResult> {
  if (!Number.isInteger(fileIndex) || fileIndex < 0) {
    return { ok: false, status: 400, error: "Choose a valid flyer image." };
  }

  const { data: request, error: reqError } = await admin
    .from("client_requests")
    .select("id, app_id, link_id, files, files_removed_at")
    .eq("id", requestId)
    .eq("app_id", appId)
    .maybeSingle();
  if (reqError) throw new Error(reqError.message);
  if (!request) {
    return { ok: false, status: 404, error: "Message not found." };
  }
  if (request.files_removed_at) {
    return { ok: false, status: 409, error: "Those files were already removed from TapAndLaunch." };
  }

  const files = parseClientRequestFiles(request.files);
  const file = files[fileIndex];
  if (!file) {
    return { ok: false, status: 400, error: "That image wasn't found on this message." };
  }
  if (!isFlyerImageFile(file)) {
    return {
      ok: false,
      status: 400,
      error: "Only still flyer images can be sent to Instagram (not videos).",
    };
  }

  const { data: existing, error: existError } = await admin
    .from("client_flyer_jobs")
    .select(FLYER_JOB_SELECT)
    .eq("request_id", requestId)
    .eq("file_index", fileIndex)
    .maybeSingle();
  if (existError) throw new Error(existError.message);

  // If already queued, running, or finished successfully, return idempotently.
  if (existing && existing.status !== "failed" && existing.status !== "scanned") {
    return { ok: true, job: toView(existing), created: false };
  }

  // T1: Refuse an unscanned image so tapping Ok early can never skip the caption question.
  // Retry on an existing failed job keeps working even if scanned_at is null.
  // An image marked unreadable after MAX_SCAN_ATTEMPTS (scan_error set) is allowed through.
  if (!existing || (existing.status === "scanned" && !existing.scanned_at && !existing.scan_error)) {
    return {
      ok: false,
      status: 409,
      error: "Still reading the flyer on your MacBook. Wait a moment and try again.",
    };
  }

  // Only check for an earlier caption when THIS image was scanned as a flyer with a known show_date.
  // Never offer or apply a caption from a different show date, and never ask on random non-flyer photos.
  let replacesJobId: string | null = options.replacesJobId ?? null;
  const captionChoice: ClientFlyerCaptionChoice | null = options.captionChoice ?? null;
  let addedNames: string[] | null = options.addedNames ?? null;
  let suggestedCaption: string | null = options.suggestedCaption ?? null;

  const targetShowDate = existing.is_flyer && !existing.scan_error ? existing.show_date ?? null : null;
  if (targetShowDate && isValidShowDate(targetShowDate)) {
    const { data: earlierRows, error: earlierError } = await admin
      .from("client_flyer_jobs")
      .select("id, status, show_date, caption_file, caption_text, updated_at")
      .eq("app_id", appId)
      .in("status", ["ready_for_audio", "failed"])
      .eq("show_date", targetShowDate)
      .order("updated_at", { ascending: false })
      .limit(20);
    if (earlierError) throw new Error(earlierError.message);

    const earlier = findEarlierGoodFlyerJob(
      (earlierRows ?? []).map((row) => ({
        id: row.id,
        status: row.status,
        showDate: row.show_date ?? null,
        captionFile: row.caption_file ?? null,
        captionText: row.caption_text ?? null,
        updatedAt: row.updated_at,
      })),
      targetShowDate,
      existing?.id ?? null
    );
    if (earlier && !captionChoice) {
      return {
        ok: false,
        status: 400,
        error: "Choose whether to use the earlier caption, add the new names, or write a new one.",
      };
    }
    if (earlier && captionChoice === "add_names") {
      const merged = addNamesToCaption(
        earlier.captionText ?? "",
        existing?.headliners ?? [],
        existing?.features ?? []
      );
      if (merged.addedNames.length === 0) {
        return {
          ok: false,
          status: 400,
          error: "No new names could be read from this flyer. Choose Use it or Write a new one.",
        };
      }
      addedNames = merged.addedNames;
      suggestedCaption = merged.caption;
    }
    if (earlier && !replacesJobId) {
      replacesJobId = earlier.id;
    }
  } else if (captionChoice === "add_names") {
    return {
      ok: false,
      status: 400,
      error: "No matching earlier caption was found for this flyer's show date.",
    };
  }

  if (existing) {
    const { data: requeued, error: requeueError } = await admin
      .from("client_flyer_jobs")
      .update({
        status: "queued",
        error: null,
        ...(captionChoice !== null ? { caption_choice: captionChoice } : {}),
        ...(replacesJobId !== null ? { replaces_job_id: replacesJobId } : {}),
        ...(addedNames !== null ? { added_names: addedNames } : {}),
        ...(suggestedCaption !== null ? { suggested_caption: suggestedCaption } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id)
      .select(FLYER_JOB_SELECT)
      .single();
    if (requeueError) throw new Error(requeueError.message);
    return { ok: true, job: toView(requeued), created: false };
  }

  const { data: inserted, error: insertError } = await admin
    .from("client_flyer_jobs")
    .insert({
      app_id: appId,
      request_id: requestId,
      file_index: fileIndex,
      status: "queued",
      caption_choice: captionChoice,
      replaces_job_id: replacesJobId,
      added_names: addedNames,
      suggested_caption: suggestedCaption,
    })
    .select(FLYER_JOB_SELECT)
    .single();
  if (insertError) {
    if (insertError.code === "23505") {
      const { data: winner, error: winError } = await admin
        .from("client_flyer_jobs")
        .select(FLYER_JOB_SELECT)
        .eq("request_id", requestId)
        .eq("file_index", fileIndex)
        .maybeSingle();
      if (winError) throw new Error(winError.message);
      if (winner) return { ok: true, job: toView(winner), created: false };
    }
    throw new Error(insertError.message);
  }

  return { ok: true, job: toView(inserted), created: true };
}

export interface WorkerFlyerJob {
  id: string;
  appId: string;
  requestId: string;
  fileIndex: number;
  fileName: string;
  fileType: string;
  downloadUrl: string;
  clientCaption: string | null;
  captionChoice: ClientFlyerCaptionChoice | null;
  replacesJobId: string | null;
  earlierShowDate: string | null;
  earlierCaptionText: string | null;
  suggestedCaption: string | null;
  attempts: number;
  createdAt: string;
}

/**
 * List queued flyer jobs for apps with CLIENT_FLYER_APP_IDS enabled, attaching a short-lived
 * signed download URL and any client caption written with or right around the flyer.
 */
export async function listQueuedFlyerJobs(
  admin: SupabaseClient<Database> = createAdminClient()
): Promise<WorkerFlyerJob[]> {
  const { data: jobRows, error: jobError } = await admin
    .from("client_flyer_jobs")
    .select(
      "id, app_id, request_id, file_index, caption_choice, replaces_job_id, suggested_caption, attempts, created_at"
    )
    .eq("status", "queued")
    .order("created_at", { ascending: true })
    .limit(MAX_QUEUED_JOBS);
  if (jobError) throw new Error(jobError.message);

  const jobs = (jobRows ?? []).filter((row) => isClientFlyerApp(row.app_id));
  if (jobs.length === 0) return [];

  const replacesIds = [...new Set(jobs.map((job) => job.replaces_job_id).filter((id): id is string => Boolean(id)))];
  const earlierById = new Map<string, { showDate: string | null; captionText: string }>();
  if (replacesIds.length > 0) {
    const { data: earlierRows } = await admin
      .from("client_flyer_jobs")
      .select("id, show_date, caption_text")
      .in("id", replacesIds);
    for (const row of earlierRows ?? []) {
      if (row.caption_text && row.caption_text.trim()) {
        earlierById.set(row.id, { showDate: row.show_date ?? null, captionText: row.caption_text });
      }
    }
  }

  const requestIds = [...new Set(jobs.map((job) => job.request_id))];
  const { data: requestRows, error: reqError } = await admin
    .from("client_requests")
    .select("id, app_id, link_id, message, files, files_removed_at, created_at, submitted_at")
    .in("id", requestIds);
  if (reqError) throw new Error(reqError.message);

  const requestById = new Map((requestRows ?? []).map((row) => [row.id, row]));
  const linkIds = [...new Set((requestRows ?? []).map((row) => row.link_id).filter(Boolean))];

  const threadByLink = new Map<string, CaptionCandidateMessage[]>();
  for (const linkId of linkIds) {
    const [{ data: linkReqs, error: lrErr }, { data: linkReps, error: lpErr }] = await Promise.all([
      admin
        .from("client_requests")
        .select("id, message, files, created_at, submitted_at")
        .eq("link_id", linkId)
        .not("submitted_at", "is", null),
      admin
        .from("client_replies")
        .select("id, body, files, created_at")
        .eq("link_id", linkId)
        .eq("status", "sent"),
    ]);
    if (lrErr) throw new Error(lrErr.message);
    if (lpErr) throw new Error(lpErr.message);

    const thread: CaptionCandidateMessage[] = [
      ...(linkReqs ?? []).map((row) => ({
        id: row.id,
        from: "client" as const,
        at: row.submitted_at ?? row.created_at,
        body: row.message ?? "",
        files: parseClientRequestFiles(row.files),
      })),
      ...(linkReps ?? []).map((row) => ({
        id: row.id,
        from: "owner" as const,
        at: row.created_at,
        body: row.body ?? "",
        files: parseClientRequestFiles(row.files),
      })),
    ];
    thread.sort(
      (a, b) =>
        Date.parse(a.at) - Date.parse(b.at) ||
        (a.from === b.from ? a.id.localeCompare(b.id) : a.from === "client" ? -1 : 1)
    );
    threadByLink.set(linkId, thread);
  }

  const pathsToSign: string[] = [];
  const targetByJobId = new Map<string, { path: string; name: string; type: string; linkId: string }>();
  for (const job of jobs) {
    const request = requestById.get(job.request_id);
    if (!request || request.files_removed_at) continue;
    const files = parseClientRequestFiles(request.files);
    const file = files[job.file_index];
    if (!file || !file.path || !isFlyerImageFile(file)) continue;
    pathsToSign.push(file.path);
    targetByJobId.set(job.id, {
      path: file.path,
      name: file.name,
      type: file.type,
      linkId: request.link_id,
    });
  }
  if (pathsToSign.length === 0) return [];

  const uniquePaths = [...new Set(pathsToSign)];
  const { data: signed, error: signError } = await admin.storage
    .from(CLIENT_REQUEST_BUCKET)
    .createSignedUrls(uniquePaths, FLYER_SIGNED_URL_SECONDS);
  if (signError) throw new Error(signError.message);

  const urlByPath = new Map<string, string>();
  for (const item of signed ?? []) {
    if (item.path && item.signedUrl) urlByPath.set(item.path, item.signedUrl);
  }

  const out: WorkerFlyerJob[] = [];
  for (const job of jobs) {
    const target = targetByJobId.get(job.id);
    if (!target) continue;
    const downloadUrl = urlByPath.get(target.path);
    if (!downloadUrl) continue;
    const thread = threadByLink.get(target.linkId) ?? [];
    out.push({
      id: job.id,
      appId: job.app_id,
      requestId: job.request_id,
      fileIndex: job.file_index,
      fileName: target.name,
      fileType: target.type,
      downloadUrl,
      clientCaption: selectNearbyClientCaption(thread, job.request_id),
      captionChoice: job.caption_choice ?? null,
      replacesJobId: job.replaces_job_id ?? null,
      earlierShowDate: job.replaces_job_id ? earlierById.get(job.replaces_job_id)?.showDate ?? null : null,
      earlierCaptionText: job.replaces_job_id ? earlierById.get(job.replaces_job_id)?.captionText ?? null : null,
      suggestedCaption: job.suggested_caption ?? null,
      attempts: job.attempts,
      createdAt: job.created_at,
    });
  }
  return out;
}

export interface UpdateFlyerJobInput {
  status: ClientFlyerJobStatus;
  showDate?: string | null;
  folderPath?: string | null;
  flyerFile?: string | null;
  captionFile?: string | null;
  captionSource?: ClientFlyerCaptionSource | null;
  captionText?: string | null;
  addedNames?: string[] | null;
  suggestedCaption?: string | null;
  error?: string | null;
}

/** Update a flyer job's status and result fields from the MacBook worker. */
export async function updateFlyerJob(
  jobId: string,
  input: UpdateFlyerJobInput,
  admin: SupabaseClient<Database> = createAdminClient()
): Promise<{ ok: true; job: FlyerJobView } | { ok: false; status: number; error: string }> {
  if (input.showDate && !isValidShowDate(input.showDate)) {
    return { ok: false, status: 400, error: "Invalid showDate (expected MM-DD-YYYY)." };
  }

  const { data: existing, error: fetchError } = await admin
    .from("client_flyer_jobs")
    .select("id, app_id, attempts")
    .eq("id", jobId)
    .maybeSingle();
  if (fetchError) throw new Error(fetchError.message);
  if (!existing || !isClientFlyerApp(existing.app_id)) {
    return { ok: false, status: 404, error: "Flyer job not found." };
  }

  const patch: Database["public"]["Tables"]["client_flyer_jobs"]["Update"] = {
    status: input.status,
    updated_at: new Date().toISOString(),
    attempts: input.status === "running" ? existing.attempts + 1 : existing.attempts,
  };
  if (input.showDate !== undefined) patch.show_date = input.showDate;
  if (input.folderPath !== undefined) patch.folder_path = input.folderPath;
  if (input.flyerFile !== undefined) patch.flyer_file = input.flyerFile;
  if (input.captionFile !== undefined) patch.caption_file = input.captionFile;
  if (input.captionSource !== undefined) patch.caption_source = input.captionSource;
  if (input.captionText !== undefined) patch.caption_text = input.captionText;
  if (input.addedNames !== undefined) patch.added_names = input.addedNames;
  if (input.suggestedCaption !== undefined) patch.suggested_caption = input.suggestedCaption;
  if (input.error !== undefined) {
    patch.error = input.error;
  } else if (input.status === "ready_for_audio") {
    patch.error = null;
  }

  const { data: updated, error: updateError } = await admin
    .from("client_flyer_jobs")
    .update(patch)
    .eq("id", jobId)
    .select(FLYER_JOB_SELECT)
    .single();
  if (updateError) throw new Error(updateError.message);

  return { ok: true, job: toView(updated) };
}

export interface UnscannedFlyerImage {
  appId: string;
  requestId: string;
  fileIndex: number;
  fileName: string;
  fileType: string;
  downloadUrl: string;
}

/**
 * List recent client images (for apps with CLIENT_FLYER_APP_IDS enabled) that have not yet been
 * pre-scanned by Qwen for is_flyer, show_date, headliners, and features.
 */
export async function listUnscannedFlyerImages(
  admin: SupabaseClient<Database> = createAdminClient()
): Promise<UnscannedFlyerImage[]> {
  const { data: requests, error: reqError } = await admin
    .from("client_requests")
    .select("id, app_id, files, files_removed_at, submitted_at")
    .not("submitted_at", "is", null)
    .is("files_removed_at", null)
    .order("submitted_at", { ascending: false })
    .limit(40);
  if (reqError) throw new Error(reqError.message);

  const eligible = (requests ?? []).filter((row) => isClientFlyerApp(row.app_id));
  if (eligible.length === 0) return [];

  const requestIds = eligible.map((row) => row.id);
  const { data: scannedRows, error: scanErr } = await admin
    .from("client_flyer_jobs")
    .select("request_id, file_index, scanned_at, scan_attempts, scan_error")
    .in("request_id", requestIds);
  if (scanErr) throw new Error(scanErr.message);

  // T3: Skip images already scanned, marked unreadable (scan_error set), or at MAX_SCAN_ATTEMPTS.
  const doneKeys = new Set(
    (scannedRows ?? [])
      .filter((row) => Boolean(row.scanned_at) || Boolean(row.scan_error) || (row.scan_attempts ?? 0) >= MAX_SCAN_ATTEMPTS)
      .map((row) => `${row.request_id}:${row.file_index}`)
  );

  const pending: { appId: string; requestId: string; fileIndex: number; path: string; name: string; type: string }[] = [];
  for (const row of eligible) {
    const files = parseClientRequestFiles(row.files);
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      if (!f.path || !isFlyerImageFile(f)) continue;
      if (doneKeys.has(`${row.id}:${i}`)) continue;
      pending.push({ appId: row.app_id, requestId: row.id, fileIndex: i, path: f.path, name: f.name, type: f.type });
      if (pending.length >= MAX_QUEUED_JOBS) break;
    }
    if (pending.length >= MAX_QUEUED_JOBS) break;
  }
  if (pending.length === 0) return [];

  const uniquePaths = [...new Set(pending.map((p) => p.path))];
  const { data: signed, error: signErr } = await admin.storage
    .from(CLIENT_REQUEST_BUCKET)
    .createSignedUrls(uniquePaths, FLYER_SIGNED_URL_SECONDS);
  if (signErr) throw new Error(signErr.message);

  const urlByPath = new Map<string, string>();
  for (const item of signed ?? []) {
    if (item.path && item.signedUrl) urlByPath.set(item.path, item.signedUrl);
  }

  return pending
    .map((item) => {
      const downloadUrl = urlByPath.get(item.path);
      if (!downloadUrl) return null;
      return {
        appId: item.appId,
        requestId: item.requestId,
        fileIndex: item.fileIndex,
        fileName: item.name,
        fileType: item.type,
        downloadUrl,
      };
    })
    .filter((item): item is UnscannedFlyerImage => item !== null);
}

export interface SaveFlyerScanInput {
  appId: string;
  requestId: string;
  fileIndex: number;
  isFlyer?: boolean;
  showDate?: string | null;
  headliners?: string[];
  features?: string[];
  scanFailed?: boolean;
  error?: string | null;
}

/**
 * Save pre-scan metadata (is_flyer, show_date, headliners, features) without queuing or touching the emulator.
 * T3: On `scanFailed`, increments `scan_attempts`; once it hits MAX_SCAN_ATTEMPTS (3), marks the image
 * unreadable (`scan_error` + `scanned_at`) so Qwen isn't called forever and Ok becomes available with a note.
 */
export async function saveFlyerScan(
  input: SaveFlyerScanInput,
  admin: SupabaseClient<Database> = createAdminClient()
): Promise<{ ok: true; job: FlyerJobView } | { ok: false; status: number; error: string }> {
  if (!isClientFlyerApp(input.appId)) {
    return { ok: false, status: 404, error: "Not found." };
  }
  if (!input.scanFailed && input.showDate && !isValidShowDate(input.showDate)) {
    return { ok: false, status: 400, error: "Invalid showDate (expected MM-DD-YYYY)." };
  }

  const now = new Date().toISOString();
  const { data: existing, error: exErr } = await admin
    .from("client_flyer_jobs")
    .select("id, status, scan_attempts")
    .eq("request_id", input.requestId)
    .eq("file_index", input.fileIndex)
    .maybeSingle();
  if (exErr) throw new Error(exErr.message);

  if (input.scanFailed) {
    const nextAttempts = (existing?.scan_attempts ?? 0) + 1;
    const giveUp = nextAttempts >= MAX_SCAN_ATTEMPTS;
    const failureMessage = giveUp
      ? input.error?.trim() || "Couldn't read the flyer to check for an earlier caption."
      : null;

    if (existing) {
      const { data: updated, error: upErr } = await admin
        .from("client_flyer_jobs")
        .update({
          scan_attempts: nextAttempts,
          ...(giveUp ? { scan_error: failureMessage, scanned_at: now } : {}),
          updated_at: now,
        })
        .eq("id", existing.id)
        .select(FLYER_JOB_SELECT)
        .single();
      if (upErr) throw new Error(upErr.message);
      return { ok: true, job: toView(updated) };
    }

    const { data: inserted, error: inErr } = await admin
      .from("client_flyer_jobs")
      .insert({
        app_id: input.appId,
        request_id: input.requestId,
        file_index: input.fileIndex,
        status: "scanned",
        scan_attempts: nextAttempts,
        ...(giveUp ? { scan_error: failureMessage, scanned_at: now } : {}),
      })
      .select(FLYER_JOB_SELECT)
      .single();
    if (inErr) throw new Error(inErr.message);
    return { ok: true, job: toView(inserted) };
  }

  if (existing) {
    const { data: updated, error: upErr } = await admin
      .from("client_flyer_jobs")
      .update({
        is_flyer: Boolean(input.isFlyer),
        show_date: input.showDate ?? null,
        headliners: input.headliners ?? [],
        features: input.features ?? [],
        scanned_at: now,
        scan_error: null,
        updated_at: now,
      })
      .eq("id", existing.id)
      .select(FLYER_JOB_SELECT)
      .single();
    if (upErr) throw new Error(upErr.message);
    return { ok: true, job: toView(updated) };
  }

  const { data: inserted, error: inErr } = await admin
    .from("client_flyer_jobs")
    .insert({
      app_id: input.appId,
      request_id: input.requestId,
      file_index: input.fileIndex,
      status: "scanned",
      is_flyer: Boolean(input.isFlyer),
      show_date: input.showDate ?? null,
      headliners: input.headliners ?? [],
      features: input.features ?? [],
      scanned_at: now,
      scan_error: null,
    })
    .select(FLYER_JOB_SELECT)
    .single();
  if (inErr) throw new Error(inErr.message);
  return { ok: true, job: toView(inserted) };
}
