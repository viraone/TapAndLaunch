import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { CLIENT_REQUEST_BUCKET } from "@/lib/client-requests/config";
import { parseClientRequestFiles } from "@/lib/client-requests/paths";
import {
  DESKTOP_JOB_TTL_MS,
  DESKTOP_RESULT_MAX,
  desktopFileId,
  type DesktopFileRef,
  type DesktopOp,
} from "./ops";
import { upcomingFriday, buildFlyerCaption } from "./flyer";

export type DesktopJobRow = Database["public"]["Tables"]["desktop_jobs"]["Row"];

export interface RecentClientFile extends DesktopFileRef {
  path: string;
  label?: string;
}

export interface WorkerDesktopJob {
  id: string;
  op: "list" | "read" | "save" | "instagram" | "instagram_share" | "flyer_post" | "flyer_story";
  path: string;
  fileName: string | null;
  caption: string | null;
  downloadUrl: string | null;
}

const SIGNED_URL_SECONDS = 600;

export async function listRecentClientFiles(
  admin: SupabaseClient<Database>,
  appId: string,
  userId?: string,
): Promise<RecentClientFile[]> {
  const result: RecentClientFile[] = [];

  if (userId) {
    const { data: chatData, error: chatError } = await admin
      .from("owner_ai_chat_messages")
      .select("id, files, created_at")
      .eq("app_id", appId)
      .eq("role", "user")
      .eq("created_by", userId)
      .order("created_at", { ascending: false })
      .limit(15);
    if (chatError) throw new Error(chatError.message);

    for (const row of chatData ?? []) {
      const files = parseClientRequestFiles(row.files);
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        result.push({
          id: row.id.slice(0, 8) + "-" + i,
          name: f.name,
          type: f.type,
          size: f.size,
          submittedAt: row.created_at!,
          path: f.path,
          label: "attached by Viradeth in the AI chat",
        });
      }
    }
  }

  const { data, error } = await admin
    .from("client_requests")
    .select("id, files, submitted_at")
    .eq("app_id", appId)
    .in("status", ["new", "done"])
    .not("submitted_at", "is", null)
    .is("files_removed_at", null)
    .order("submitted_at", { ascending: false })
    .limit(15);
  if (error) throw new Error(error.message);

  for (const row of data ?? []) {
    const files = parseClientRequestFiles(row.files);
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      result.push({
        id: desktopFileId(row.id, i),
        name: f.name,
        type: f.type,
        size: f.size,
        submittedAt: row.submitted_at!,
        path: f.path,
      });
    }
  }
  return result;
}

export async function queueDesktopJobs(
  admin: SupabaseClient<Database>,
  input: {
    appId: string;
    ownerId: string;
    ops: DesktopOp[];
    depth: number;
    files: RecentClientFile[];
  },
): Promise<{ queued: number; problems: string[] }> {
  const batchId = crypto.randomUUID();
  const problems: string[] = [];
  const rows: Database["public"]["Tables"]["desktop_jobs"]["Insert"][] = [];

  for (const op of input.ops) {
    if (op.op === "list" || op.op === "read") {
      rows.push({
        app_id: input.appId,
        owner_id: input.ownerId,
        batch_id: batchId,
        op: op.op,
        path: op.path,
        depth: input.depth,
        status: "queued",
      });
    } else if (op.op === "instagram") {
      rows.push({
        app_id: input.appId,
        owner_id: input.ownerId,
        batch_id: batchId,
        op: "instagram",
        path: op.path,
        caption: op.caption,
        depth: input.depth,
        status: "queued",
      });
    } else if (op.op === "instagram_share") {
      rows.push({
        app_id: input.appId,
        owner_id: input.ownerId,
        batch_id: batchId,
        op: "instagram_share",
        path: "",
        depth: input.depth,
        status: "queued",
      });
    } else if (op.op === "flyer_post") {
      const show = upcomingFriday(new Date());
      rows.push({
        app_id: input.appId,
        owner_id: input.ownerId,
        batch_id: batchId,
        op: "flyer_post",
        path: show.folder,
        caption: buildFlyerCaption({ headliner: op.headliner, featuring: op.featuring, label: show.label }),
        depth: input.depth,
        status: "queued",
      });
    } else if (op.op === "flyer_story") {
      const show = upcomingFriday(new Date());
      rows.push({
        app_id: input.appId,
        owner_id: input.ownerId,
        batch_id: batchId,
        op: "flyer_story",
        path: op.image ?? show.folder,
        depth: input.depth,
        status: "queued",
      });
    } else {
      const file = input.files.find((f) => f.id === op.file);
      if (!file) {
        problems.push("I couldn't find that file.");
        continue;
      }
      rows.push({
        app_id: input.appId,
        owner_id: input.ownerId,
        batch_id: batchId,
        op: "save",
        path: op.folder,
        file_path: file.path,
        file_name: file.name,
        depth: input.depth,
        status: "queued",
      });
    }
  }

  if (rows.length === 0) {
    return { queued: 0, problems };
  }

  const { error } = await admin.from("desktop_jobs").insert(rows);
  if (error) {
    return { queued: 0, problems: [...problems, "Couldn't send that to your Mac."] };
  }

  return { queued: rows.length, problems };
}

export async function claimDesktopJobs(
  admin: SupabaseClient<Database>,
  ownerId: string | undefined = process.env.DESKTOP_ACCESS_USER_ID,
  now: Date = new Date(),
): Promise<WorkerDesktopJob[]> {
  if (!ownerId || ownerId.trim() === "") {
    return [];
  }

  const cutoff = new Date(now.getTime() - DESKTOP_JOB_TTL_MS).toISOString();

  const { data, error } = await admin
    .from("desktop_jobs")
    .update({ status: "running", updated_at: now.toISOString() })
    .eq("status", "queued")
    .eq("owner_id", ownerId.trim())
    .gte("created_at", cutoff)
    .select();
  if (error) throw new Error(error.message);

  const jobs: WorkerDesktopJob[] = [];
  for (const row of data ?? []) {
    let downloadUrl: string | null = null;
    if (row.op === "save" && row.file_path) {
      const { data: signed, error: signError } = await admin.storage
        .from(CLIENT_REQUEST_BUCKET)
        .createSignedUrl(row.file_path, SIGNED_URL_SECONDS);
      if (!signError && signed) {
        downloadUrl = signed.signedUrl;
      }
    }
    jobs.push({
      id: row.id,
      op: row.op as "list" | "read" | "save" | "instagram" | "instagram_share" | "flyer_post" | "flyer_story",
      path: row.path,
      fileName: row.file_name ?? null,
      caption: row.caption ?? null,
      downloadUrl,
    });
  }

  return jobs;
}

export async function finishDesktopJob(
  admin: SupabaseClient<Database>,
  id: string,
  outcome: { ok: boolean; result: string },
  now: Date = new Date(),
): Promise<DesktopJobRow | null> {
  const { data, error } = await admin
    .from("desktop_jobs")
    .update({
      status: outcome.ok ? "done" : "failed",
      result: outcome.result.slice(0, DESKTOP_RESULT_MAX),
      updated_at: now.toISOString(),
    })
    .eq("id", id)
    .eq("status", "running")
    .select()
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ?? null;
}

export async function listBatchJobs(
  admin: SupabaseClient<Database>,
  batchId: string,
): Promise<DesktopJobRow[]> {
  const { data, error } = await admin
    .from("desktop_jobs")
    .select("*")
    .eq("batch_id", batchId)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function hasPendingDesktopJobs(
  admin: SupabaseClient<Database>,
  appId: string,
  ownerId: string,
): Promise<boolean> {
  const { count, error } = await admin
    .from("desktop_jobs")
    .select("id", { count: "exact", head: true })
    .eq("app_id", appId)
    .eq("owner_id", ownerId)
    .in("status", ["queued", "running"]);
  if (error) throw new Error(error.message);
  return (count ?? 0) > 0;
}

export interface DesktopJobProgressEntry {
  message: string;
  at: string;
}

export interface LiveDesktopJob {
  id: string;
  op: string;
  status: "queued" | "running";
  path: string;
  createdAt: string;
  updatedAt: string;
  progress: DesktopJobProgressEntry[];
}

export async function addDesktopJobProgress(
  admin: SupabaseClient<Database>,
  id: string,
  message: string,
  now: Date = new Date(),
): Promise<boolean> {
  const trimmed = message.trim();
  if (trimmed === "") return false;
  const capped = trimmed.slice(0, 300);

  const { data, error } = await admin
    .from("desktop_jobs")
    .select("status, progress")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data || data.status !== "running") return false;

  const existing = Array.isArray(data.progress) ? data.progress : [];
  const next = [...existing, { message: capped, at: now.toISOString() }].slice(-100);

  const { error: updateError } = await admin
    .from("desktop_jobs")
    .update({ progress: next })
    .eq("id", id)
    .eq("status", "running");
  if (updateError) throw new Error(updateError.message);

  return true;
}

export async function listLiveDesktopJobs(
  admin: SupabaseClient<Database>,
  appId: string,
  ownerId: string,
): Promise<LiveDesktopJob[]> {
  const { data, error } = await admin
    .from("desktop_jobs")
    .select("id, op, status, path, created_at, updated_at, progress")
    .eq("app_id", appId)
    .eq("owner_id", ownerId)
    .in("status", ["queued", "running"])
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => ({
    id: row.id,
    op: row.op,
    status: row.status as "queued" | "running",
    path: row.path,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    progress: Array.isArray(row.progress) ? row.progress : [],
  }));
}

export async function expireDesktopJobs(
  admin: SupabaseClient<Database>,
  appId: string,
  ownerId: string,
  now: Date = new Date(),
): Promise<number> {
  const cutoff = new Date(now.getTime() - DESKTOP_JOB_TTL_MS).toISOString();
  const { data, error } = await admin
    .from("desktop_jobs")
    .update({
      status: "failed",
      result: "Timed out",
      updated_at: now.toISOString(),
    })
    .eq("app_id", appId)
    .eq("owner_id", ownerId)
    .in("status", ["queued", "running"])
    .lt("created_at", cutoff)
    .select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length;
}
