import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ClientRequestFile, ClientRequestStatus, Database } from "@/types/database";
import type { ChatFileView, ClientChatMessage, OwnerChatMessage } from "./chat-types";
import type { ChangeView } from "./changes-types";
import type { EarlierFlyerCaptionView, FlyerJobView } from "./flyer-types";
import { addNamesToCaption, findEarlierGoodFlyerJob, isFlyerImageFile } from "./flyer-caption";
import { CLIENT_REPLY_EMAIL_WINDOW_MS, CLIENT_REQUEST_BUCKET } from "./config";
import { parseClientRequestFiles } from "./paths";

/** Ten minutes: long enough to read a message and save a file, short enough that a copied URL stops working quickly. */
export const CHAT_SIGNED_URL_SECONDS = 600;

/** The newest messages shown in one thread. */
export const CHAT_THREAD_LIMIT = 100;

/** The public side's columns. `ai_summary`, `ai_draft` and `notify_email` are deliberately not in this list. */
const CLIENT_REQUEST_COLUMNS = "id, message, files, status, created_at, submitted_at, files_removed_at";

/** The owner's side also gets the status and the private Qwen note. */
const OWNER_REQUEST_COLUMNS = `${CLIENT_REQUEST_COLUMNS}, archived_at, ai_summary, ai_draft`;

/** Owner files are read here too, but only on `sent` rows: an `uploading` reply is never shown to either side. */
const REPLY_COLUMNS = "id, body, files, status, created_at, files_removed_at";

interface RequestRow {
  id: string;
  message: string;
  files: ClientRequestFile[];
  status: ClientRequestStatus;
  created_at: string;
  submitted_at: string | null;
  files_removed_at: string | null;
  archived_at?: string | null;
  ai_summary?: string | null;
  ai_draft?: string | null;
}

interface ReplyRow {
  id: string;
  body: string;
  files: ClientRequestFile[];
  created_at: string;
  files_removed_at: string | null;
}

interface BuiltMessage {
  id: string;
  from: "client" | "owner";
  at: string;
  body: string;
  files: ClientRequestFile[];
  filesRemoved: boolean;
  status?: "new" | "done";
  archivedAt?: string | null;
  aiSummary?: string | null;
  aiDraft?: string | null;
}

/** The same message after its file paths have been turned into short-lived signed URLs. */
type ThreadMessage = Omit<BuiltMessage, "files"> & { files: ChatFileView[] };

function messageTime(message: BuiltMessage): number {
  const time = Date.parse(message.at);
  return Number.isFinite(time) ? time : 0;
}

/**
 * Loads one link's conversation. Both queries are scoped to `link_id`, so a replaced link can never show the old
 * link's messages, and the explicit column lists are what keep the private Qwen fields off the public thread.
 */
async function loadThread(
  linkId: string,
  admin: SupabaseClient<Database>,
  owner: boolean
): Promise<ThreadMessage[]> {
  const [requestResult, replyResult] = await Promise.all([
    admin
      .from("client_requests")
      .select(owner ? OWNER_REQUEST_COLUMNS : CLIENT_REQUEST_COLUMNS)
      .eq("link_id", linkId)
      .in("status", ["new", "done"])
      .order("submitted_at", { ascending: false })
      .limit(CHAT_THREAD_LIMIT),
    admin
      .from("client_replies")
      .select(REPLY_COLUMNS)
      .eq("link_id", linkId)
      .eq("status", "sent")
      .order("created_at", { ascending: false })
      .limit(CHAT_THREAD_LIMIT),
  ]);

  if (requestResult.error) throw new Error(`chat request lookup failed: ${requestResult.error.message}`);
  if (replyResult.error) throw new Error(`chat reply lookup failed: ${replyResult.error.message}`);

  // The select string is built from constants above, but its parsed type is broader than this row shape.
  const requestRows = (requestResult.data ?? []) as unknown as RequestRow[];
  const replyRows = (replyResult.data ?? []) as ReplyRow[];

  const messages: BuiltMessage[] = [
    ...requestRows.map((row) => ({
      id: row.id,
      from: "client" as const,
      at: row.submitted_at ?? row.created_at,
      body: row.message ?? "",
      files: parseClientRequestFiles(row.files),
      filesRemoved: Boolean(row.files_removed_at),
      ...(owner
        ? {
            status: row.status === "done" ? ("done" as const) : ("new" as const),
            archivedAt: row.archived_at ?? null,
            aiSummary: row.ai_summary ?? null,
            aiDraft: row.ai_draft ?? null,
          }
        : {}),
    })),
    ...replyRows.map((row) => ({
      id: row.id,
      from: "owner" as const,
      at: row.created_at,
      body: row.body,
      files: parseClientRequestFiles(row.files),
      filesRemoved: Boolean(row.files_removed_at),
    })),
  ];

  messages.sort(
    (a, b) =>
      messageTime(a) - messageTime(b) ||
      (a.from === b.from ? a.id.localeCompare(b.id) : a.from === "client" ? -1 : 1)
  );

  // The 100 newest overall, still oldest first for the screen.
  const recent = messages.slice(-CHAT_THREAD_LIMIT);

  // Files that were removed after a confirmed copy are gone from storage; there is nothing left to sign.
  const paths = [
    ...new Set(
      recent
        .filter((message) => !message.filesRemoved)
        .flatMap((message) => message.files.map((file) => file.path))
    ),
  ];
  const urlByPath = new Map<string, string>();
  for (let index = 0; index < paths.length; index += 100) {
    const { data: signed, error } = await admin.storage
      .from(CLIENT_REQUEST_BUCKET)
      .createSignedUrls(paths.slice(index, index + 100), CHAT_SIGNED_URL_SECONDS);
    if (error) {
      console.error("client chat signed URLs failed:", error.message);
      break;
    }
    for (const item of signed ?? []) {
      if (item.path && item.signedUrl) urlByPath.set(item.path, item.signedUrl);
    }
  }

  return recent.map((message) => ({
    ...message,
    files: message.files.map((file) => ({
      name: file.name,
      type: file.type,
      size: file.size,
      url: message.filesRemoved ? null : urlByPath.get(file.path) ?? null,
    })),
  }));
}

/** The thread the client sees: no AI fields, no owner email, no other link's rows. */
export async function loadClientThread(
  linkId: string,
  admin: SupabaseClient<Database> = createAdminClient()
): Promise<ClientChatMessage[]> {
  const messages = await loadThread(linkId, admin, false);
  return messages.map((message) => ({
    id: message.id,
    from: message.from,
    at: message.at,
    body: message.body,
    files: message.files,
    filesRemoved: message.filesRemoved,
  }));
}

/** The conversation the owner sees, with each client message's status and private Qwen note. */
export async function loadOwnerThread(
  linkId: string,
  admin: SupabaseClient<Database> = createAdminClient()
): Promise<OwnerChatMessage[]> {
  const messages = await loadThread(linkId, admin, true);

  const clientIds = messages.filter((message) => message.from === "client").map((message) => message.id);
  const changeByRequest = new Map<string, ChangeView>();
  if (clientIds.length > 0) {
    try {
      const { data: rows, error } = await admin
        .from("client_changes")
        .select("id, request_id, status, edits, preview, screenshot_path")
        .in("request_id", clientIds);
      if (error) throw new Error(error.message);

      const paths = (rows ?? []).map((row) => row.screenshot_path).filter((path): path is string => Boolean(path));
      const urlByPath = new Map<string, string>();
      if (paths.length > 0) {
        const { data: signed, error: signError } = await admin.storage
          .from(CLIENT_REQUEST_BUCKET)
          .createSignedUrls(paths, CHAT_SIGNED_URL_SECONDS);
        if (signError) throw new Error(signError.message);
        for (const item of signed ?? []) {
          if (item.path && item.signedUrl) urlByPath.set(item.path, item.signedUrl);
        }
      }

      for (const row of rows ?? []) {
        if (row.status === "needs_code") continue;
        changeByRequest.set(row.request_id, {
          id: row.id,
          requestId: row.request_id,
          status: row.status,
          edits: (row.edits ?? []).map(({ label, before, after }) => ({ label, before, after })),
          preview: row.preview,
          screenshotUrl: row.screenshot_path ? urlByPath.get(row.screenshot_path) ?? null : null,
        });
      }
    } catch (error) {
      // The chat must never fail because of the change lookup: on any error, show no changes.
      console.error("client chat change lookup failed:", error);
    }
  }

  const flyerJobsByRequest = new Map<string, FlyerJobView[]>();
  const earlierJobsForApp: Array<{
    id: string;
    status: string;
    showDate: string | null;
    captionFile: string | null;
    captionText: string | null;
    updatedAt: string;
  }> = [];
  if (clientIds.length > 0) {
    try {
      const { data: jobRows, error: jobError } = await admin
        .from("client_flyer_jobs")
        .select(
          "id, request_id, file_index, status, show_date, folder_path, flyer_file, caption_file, caption_source, caption_text, replaces_job_id, caption_choice, added_names, suggested_caption, is_flyer, scanned_at, scan_attempts, scan_error, headliners, features, error, updated_at"
        )
        .in("request_id", clientIds)
        .order("file_index", { ascending: true });
      if (jobError) throw new Error(jobError.message);
      for (const row of jobRows ?? []) {
        const list = flyerJobsByRequest.get(row.request_id) ?? [];
        list.push({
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
        });
        flyerJobsByRequest.set(row.request_id, list);
      }

      const { data: linkRow } = await admin
        .from("client_request_links")
        .select("app_id")
        .eq("id", linkId)
        .maybeSingle();
      const appIdForLookup = linkRow?.app_id ?? null;

      if (appIdForLookup) {
        const { data: earlierRows } = await admin
          .from("client_flyer_jobs")
          .select("id, status, show_date, caption_file, caption_text, updated_at")
          .eq("app_id", appIdForLookup)
          .in("status", ["ready_for_audio", "failed"])
          .order("updated_at", { ascending: false })
          .limit(30);
        for (const row of earlierRows ?? []) {
          earlierJobsForApp.push({
            id: row.id,
            status: row.status,
            showDate: row.show_date ?? null,
            captionFile: row.caption_file ?? null,
            captionText: row.caption_text ?? null,
            updatedAt: row.updated_at,
          });
        }
      }
    } catch (error) {
      // The chat must never fail because of the flyer job lookup: on any error, show no jobs.
      console.error("client chat flyer job lookup failed:", error);
    }
  }

  return messages.map((message) => {
    const flyerJobs = flyerJobsByRequest.get(message.id) ?? [];
    let earlierFlyerCaption: EarlierFlyerCaptionView | null = null;
    if (message.from === "client" && message.files.some((f) => isFlyerImageFile(f))) {
      // C2 & C4: ONLY offer an earlier caption when THIS image was scanned as a flyer
      // AND has a showDate matching a final job (ready_for_audio or failed) with caption_text.
      const scanRow = flyerJobs.find((j) => j.isFlyer === true && Boolean(j.showDate));
      if (scanRow && scanRow.showDate) {
        const best = findEarlierGoodFlyerJob(earlierJobsForApp, scanRow.showDate, scanRow.id);
        if (best && best.showDate && best.captionText) {
          const merged = addNamesToCaption(
            best.captionText,
            scanRow.headliners ?? [],
            scanRow.features ?? []
          );
          earlierFlyerCaption = {
            jobId: best.id,
            showDate: best.showDate,
            captionText: best.captionText,
            addedNames: merged.addedNames,
            suggestedCaption: merged.addedNames.length > 0 ? merged.caption : null,
          };
        }
      }
    }

    return {
      id: message.id,
      from: message.from,
      at: message.at,
      body: message.body,
      files: message.files,
      filesRemoved: message.filesRemoved,
      ...(message.from === "client"
        ? {
            status: message.status ?? "new",
            archivedAt: message.archivedAt ?? null,
            aiSummary: message.aiSummary ?? null,
            aiDraft: message.aiDraft ?? null,
            change: changeByRequest.get(message.id) ?? null,
            flyerJobs,
            earlierFlyerCaption,
          }
        : {}),
    };
  });
}

/**
 * Whether a reply sent just before this one was already announced by email. Counting the link's other replies in
 * the last ten minutes is the whole limit: a reply saved during a failed send is not retried.
 */
export async function hasRecentReplyEmail(
  linkId: string,
  replyId: string,
  admin: SupabaseClient<Database> = createAdminClient(),
  now: Date = new Date()
): Promise<boolean> {
  const since = new Date(now.getTime() - CLIENT_REPLY_EMAIL_WINDOW_MS).toISOString();
  const { count, error } = await admin
    .from("client_replies")
    .select("id", { count: "exact", head: true })
    .eq("link_id", linkId)
    .eq("status", "sent")
    .gte("created_at", since)
    .neq("id", replyId);
  if (error) {
    // Without a count the safe answer is "don't send": the client must never get a burst of emails.
    console.error("client reply email window check failed:", error.message);
    return true;
  }
  return (count ?? 0) > 0;
}
