import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/types/database";
import { CLIENT_REQUEST_BUCKET, isClientFlyerApp } from "./config";
import {
  isFlyerImageFile,
  isValidShowDate,
  selectNearbyClientCaption,
  type CaptionCandidateMessage,
} from "./flyer-caption";
import type { ClientFlyerCaptionSource, ClientFlyerJobStatus, FlyerJobView } from "./flyer-types";
import { parseClientRequestFiles } from "./paths";

const FLYER_SIGNED_URL_SECONDS = 600;
const MAX_QUEUED_JOBS = 10;

type FlyerJobRow = Database["public"]["Tables"]["client_flyer_jobs"]["Row"];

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
    error: row.error ?? null,
    updatedAt: row.updated_at,
  };
}

export type QueueFlyerJobResult =
  | { ok: true; job: FlyerJobView; created: boolean }
  | { ok: false; status: number; error: string };

/**
 * Queue one client flyer image to be staged on the owner's MacBook emulator.
 * Idempotent for queued/running/ready jobs; re-queues a failed job on retry.
 */
export async function queueFlyerJob(
  appId: string,
  requestId: string,
  fileIndex: number,
  admin: SupabaseClient<Database> = createAdminClient()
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
    .select(
      "id, request_id, file_index, status, show_date, folder_path, flyer_file, caption_file, caption_source, error, updated_at"
    )
    .eq("request_id", requestId)
    .eq("file_index", fileIndex)
    .maybeSingle();
  if (existError) throw new Error(existError.message);

  if (existing) {
    if (existing.status !== "failed") {
      return { ok: true, job: toView(existing), created: false };
    }
    const { data: requeued, error: requeueError } = await admin
      .from("client_flyer_jobs")
      .update({ status: "queued", error: null, updated_at: new Date().toISOString() })
      .eq("id", existing.id)
      .select(
        "id, request_id, file_index, status, show_date, folder_path, flyer_file, caption_file, caption_source, error, updated_at"
      )
      .single();
    if (requeueError) throw new Error(requeueError.message);
    return { ok: true, job: toView(requeued), created: false };
  }

  const { data: inserted, error: insertError } = await admin
    .from("client_flyer_jobs")
    .insert({ app_id: appId, request_id: requestId, file_index: fileIndex, status: "queued" })
    .select(
      "id, request_id, file_index, status, show_date, folder_path, flyer_file, caption_file, caption_source, error, updated_at"
    )
    .single();
  if (insertError) {
    if (insertError.code === "23505") {
      const { data: winner, error: winError } = await admin
        .from("client_flyer_jobs")
        .select(
          "id, request_id, file_index, status, show_date, folder_path, flyer_file, caption_file, caption_source, error, updated_at"
        )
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
    .select("id, app_id, request_id, file_index, attempts, created_at")
    .eq("status", "queued")
    .order("created_at", { ascending: true })
    .limit(MAX_QUEUED_JOBS);
  if (jobError) throw new Error(jobError.message);

  const jobs = (jobRows ?? []).filter((row) => isClientFlyerApp(row.app_id));
  if (jobs.length === 0) return [];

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
        .eq("link_id", linkId),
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
  if (input.error !== undefined) {
    patch.error = input.error;
  } else if (input.status === "ready_for_audio") {
    patch.error = null;
  }

  const { data: updated, error: updateError } = await admin
    .from("client_flyer_jobs")
    .update(patch)
    .eq("id", jobId)
    .select(
      "id, request_id, file_index, status, show_date, folder_path, flyer_file, caption_file, caption_source, error, updated_at"
    )
    .single();
  if (updateError) throw new Error(updateError.message);

  return { ok: true, job: toView(updated) };
}
