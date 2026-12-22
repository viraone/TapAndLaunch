import { CLIENT_REQUEST_MAX_FILES, CLIENT_REQUEST_MAX_FILE_BYTES } from "./config";
import type { ScheduledReplyView } from "./scheduled-types";
import { CLIENT_REQUEST_TYPE_HINT, resolveClientRequestType, type OwnerReplyBody } from "./validation";

export interface ReplyFileLike {
  name: string;
  type: string;
  size: number;
}

export type ReplyFilesCheck = { ok: true; types: string[] } | { ok: false; error: string };

/** The same file rules the server applies, checked in the browser first so a bad file fails before any upload. */
export function checkReplyFiles(files: ReplyFileLike[]): ReplyFilesCheck {
  if (files.length > CLIENT_REQUEST_MAX_FILES) {
    return { ok: false, error: `Send up to ${CLIENT_REQUEST_MAX_FILES} files at a time.` };
  }
  const types: string[] = [];
  for (const file of files) {
    const type = resolveClientRequestType(file.name, file.type);
    if (!type) {
      return { ok: false, error: `"${file.name}" isn't a photo or video we can take (${CLIENT_REQUEST_TYPE_HINT}).` };
    }
    if (file.size <= 0) {
      return { ok: false, error: `"${file.name}" came through empty. Please choose it again.` };
    }
    if (file.size > CLIENT_REQUEST_MAX_FILE_BYTES) {
      return { ok: false, error: `"${file.name}" is too big. Each file needs to be 50 MB or smaller.` };
    }
    types.push(type);
  }
  return { ok: true, types };
}

export interface UploadSlot {
  path: string;
  token: string;
}

export interface SentReplyView {
  id: string;
  body: string;
  createdAt: string;
}

export type SendOwnerReplyResult =
  | { ok: true; kind: "sent"; reply: SentReplyView | null }
  | { ok: true; kind: "scheduled"; scheduled: ScheduledReplyView }
  | { ok: false; error: string };

export interface SendOwnerReplyInput {
  appId: string;
  body: string;
  files: File[];
  scheduledFor?: string | null;
  /** Uploads one file to its signed slot; resolves false when the upload failed. */
  uploadFile: (slot: UploadSlot, file: File, contentType: string) => Promise<boolean>;
  onProgress?: (text: string) => void;
  fetchImpl?: typeof fetch;
}

interface RepliesPostResponse {
  error?: string;
  reply?: SentReplyView;
  scheduled?: ScheduledReplyView;
  replyId?: string;
  uploads?: UploadSlot[];
}

const SEND_FAILED = "Couldn't send that reply. Try again.";

/**
 * Sends one owner reply through the replies route. Text-only: one call. With files: the route answers with signed
 * upload slots, each file is uploaded, then the submit route finishes it. A reply with `scheduledFor` comes back as
 * `scheduled` (saved, hidden from the chat until the cron sends it). `reply` is null for a sent reply with files: the
 * caller reloads the chat to get its file links.
 */
export async function sendOwnerReply(input: SendOwnerReplyInput): Promise<SendOwnerReplyResult> {
  const { appId, files, uploadFile, onProgress } = input;
  const doFetch = input.fetchImpl ?? fetch;

  const checked = checkReplyFiles(files);
  if (!checked.ok) return checked;

  const payload: OwnerReplyBody = {
    body: input.body.trim(),
    files: files.map((file, index) => ({ name: file.name, type: checked.types[index], size: file.size })),
    scheduledFor: input.scheduledFor ?? null,
  };
  const res = await doFetch(`/api/apps/${appId}/client-requests/replies`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const result = (await res.json().catch(() => null)) as RepliesPostResponse | null;
  if (!res.ok || !result) return { ok: false, error: result?.error ?? SEND_FAILED };

  if (files.length === 0) {
    if (result.scheduled) return { ok: true, kind: "scheduled", scheduled: result.scheduled };
    if (result.reply) return { ok: true, kind: "sent", reply: result.reply };
    return { ok: false, error: SEND_FAILED };
  }

  if (!result.replyId || !result.uploads || result.uploads.length !== files.length) {
    return { ok: false, error: result.error ?? SEND_FAILED };
  }

  for (let index = 0; index < files.length; index++) {
    const file = files[index];
    const type = checked.types[index];
    onProgress?.(files.length === 1 ? "Uploading your file…" : `Uploading ${index + 1} of ${files.length}…`);
    // Some phones send no type (or a generic one) for HEIC photos and videos: upload with the type we resolved.
    const upload = file.type.toLowerCase() === type ? file : new File([file], file.name, { type });
    const uploaded = await uploadFile(result.uploads[index], upload, type);
    if (!uploaded) {
      return { ok: false, error: `Couldn't upload "${file.name}". Check your connection and try again.` };
    }
  }

  onProgress?.("Finishing…");
  const submitRes = await doFetch(
    `/api/apps/${appId}/client-requests/replies/${encodeURIComponent(result.replyId)}/submit`,
    { method: "POST" }
  );
  const submitted = (await submitRes.json().catch(() => null)) as {
    error?: string;
    scheduled?: ScheduledReplyView;
  } | null;
  if (!submitRes.ok) {
    return { ok: false, error: submitted?.error ?? "Couldn't send that reply. Check your connection and try again." };
  }
  if (submitted?.scheduled) return { ok: true, kind: "scheduled", scheduled: submitted.scheduled };
  return { ok: true, kind: "sent", reply: null };
}
