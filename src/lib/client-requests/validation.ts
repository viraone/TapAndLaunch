import {
  CLIENT_REPLY_MAX_BODY,
  CLIENT_REQUEST_MAX_FILES,
  CLIENT_REQUEST_MAX_FILE_BYTES,
  CLIENT_REQUEST_MAX_MESSAGE,
  isAllowedClientRequestType,
  type ClientRequestAllowedType,
} from "./config";

/** One file as the browser describes it, before the server picks its storage path. */
export interface RequestFileInput {
  name: string;
  type: string;
  size: number;
}

export type RequestValidation =
  | { ok: true; message: string; files: RequestFileInput[] }
  | { ok: false; error: string };

/**
 * A MIME type some browsers report for a format the bucket accepts. Storage checks the uploaded Content-Type against
 * the bucket's list, so these are translated rather than rejected.
 */
const TYPE_ALIASES: Record<string, ClientRequestAllowedType> = {
  "image/jpg": "image/jpeg",
  "image/pjpeg": "image/jpeg",
  "image/x-png": "image/png",
  "video/x-quicktime": "video/quicktime",
};

/** The type the bucket should store, from the browser's MIME type or, when it sends none, the file extension. */
const TYPE_BY_EXTENSION: Record<string, ClientRequestAllowedType> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  jpe: "image/jpeg",
  jfif: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  heic: "image/heic",
  heif: "image/heif",
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
};

export const CLIENT_REQUEST_TYPE_HINT = "JPEG, PNG, WebP, GIF, HEIC or an MP4, QuickTime or WebM video";

/**
 * The type to upload with, or null when neither the browser's type nor the extension is one the bucket accepts.
 * iPhones often send an empty type for HEIC photos and videos; the extension is what saves those.
 */
export function resolveClientRequestType(name: string, type: string): ClientRequestAllowedType | null {
  const normalized = type.split(";")[0]?.trim().toLowerCase() ?? "";
  if (isAllowedClientRequestType(normalized)) return normalized;
  const alias = TYPE_ALIASES[normalized];
  if (alias) return alias;

  const base = name.split(/[\\/]/).pop() ?? "";
  const dot = base.lastIndexOf(".");
  if (dot <= 0) return null;
  return TYPE_BY_EXTENSION[base.slice(dot + 1).trim().toLowerCase()] ?? null;
}

type FileValidation =
  | { ok: true; files: RequestFileInput[] }
  | { ok: false; error: string };

/**
 * The file part of a submission, shared by the client's form and the owner's reply box. Only the metadata is checked
 * here; the stored objects are checked again by each submit route.
 */
function validateFiles(rawFiles: unknown): FileValidation {
  if (rawFiles !== undefined && rawFiles !== null && !Array.isArray(rawFiles)) {
    return { ok: false, error: "Those files didn't look right. Please try again." };
  }
  const rawFileList = Array.isArray(rawFiles) ? rawFiles : [];
  if (rawFileList.length > CLIENT_REQUEST_MAX_FILES) {
    return { ok: false, error: `Send up to ${CLIENT_REQUEST_MAX_FILES} files at a time.` };
  }

  const files: RequestFileInput[] = [];
  for (const value of rawFileList) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return { ok: false, error: "One of the files didn't look right. Please choose it again." };
    }
    const { name, type, size } = value as { name?: unknown; type?: unknown; size?: unknown };
    if (typeof name !== "string" || name.trim() === "" || name.length > 255 || name.includes("\u0000")) {
      return { ok: false, error: "One of the files didn't look right. Please choose it again." };
    }
    if (typeof type !== "string") {
      return { ok: false, error: "One of the files didn't look right. Please choose it again." };
    }
    const resolvedType = resolveClientRequestType(name, type);
    if (!resolvedType) {
      return { ok: false, error: `Each file needs to be a ${CLIENT_REQUEST_TYPE_HINT}.` };
    }
    if (typeof size !== "number" || !Number.isSafeInteger(size) || size <= 0) {
      return { ok: false, error: "One of the files came through empty. Please choose it again." };
    }
    if (size > CLIENT_REQUEST_MAX_FILE_BYTES) {
      return { ok: false, error: "Each file needs to be 50 MB or smaller." };
    }
    files.push({ name: name.trim(), type: resolvedType, size });
  }

  return { ok: true, files };
}

/**
 * Checks one public submission. The browser is never trusted: this runs again on the server before a row is made,
 * and the file objects are checked again when the request is submitted.
 */
export function validateClientRequest(input: unknown): RequestValidation {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: "That didn't look right. Please try again." };
  }

  const { message: rawMessage, files: rawFiles } = input as { message?: unknown; files?: unknown };
  if (rawMessage !== undefined && rawMessage !== null && typeof rawMessage !== "string") {
    return { ok: false, error: "That message didn't look right. Please try again." };
  }
  const message = (typeof rawMessage === "string" ? rawMessage : "").trim();
  if (message.includes("\u0000")) return { ok: false, error: "That message didn't look right. Please try again." };
  if (message.length > CLIENT_REQUEST_MAX_MESSAGE) {
    return { ok: false, error: `Keep the message under ${CLIENT_REQUEST_MAX_MESSAGE.toLocaleString("en-US")} characters.` };
  }

  const checked = validateFiles(rawFiles);
  if (!checked.ok) return checked;
  if (message === "" && checked.files.length === 0) {
    return { ok: false, error: "Add a message or at least one file." };
  }

  return { ok: true, message, files: checked.files };
}

/** How far ahead an owner reply can be scheduled (seven days). */
export const CLIENT_REPLY_MAX_SCHEDULE_MS = 7 * 24 * 60 * 60 * 1000;

/** What the dashboard posts to the replies route. `scheduledFor` is an ISO time; leave it out to send now. */
export interface OwnerReplyBody {
  body: string;
  files: RequestFileInput[];
  scheduledFor?: string | null;
}

export type OwnerReplyValidation =
  | { ok: true; body: string; files: RequestFileInput[]; scheduledFor?: string }
  | { ok: false; error: string };

/**
 * Checks one owner reply, with the same file rules as the client's form. An attachment-only reply is allowed; the
 * body may be empty exactly when at least one file is attached. An optional `scheduledFor` must be a real time in the
 * future, at most seven days ahead; it comes back as a UTC ISO string.
 */
export function validateOwnerReply(input: unknown, now: Date = new Date()): OwnerReplyValidation {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: "That didn't look right. Please try again." };
  }

  const { body: rawBody, files: rawFiles, scheduledFor: rawScheduledFor } = input as {
    body?: unknown;
    files?: unknown;
    scheduledFor?: unknown;
  };
  if (rawBody !== undefined && rawBody !== null && typeof rawBody !== "string") {
    return { ok: false, error: "That reply didn't look right. Please try again." };
  }
  const body = (typeof rawBody === "string" ? rawBody : "").trim();
  if (body.includes("\u0000")) return { ok: false, error: "That reply didn't look right. Please try again." };
  if (body.length > CLIENT_REPLY_MAX_BODY) {
    return { ok: false, error: `Keep the reply under ${CLIENT_REPLY_MAX_BODY.toLocaleString("en-US")} characters.` };
  }

  let scheduledFor: string | undefined;
  if (rawScheduledFor !== undefined && rawScheduledFor !== null) {
    const at = typeof rawScheduledFor === "string" ? Date.parse(rawScheduledFor) : Number.NaN;
    if (Number.isNaN(at)) {
      return { ok: false, error: "That send time didn't look right. Please pick it again." };
    }
    if (at <= now.getTime()) return { ok: false, error: "Pick a send time in the future." };
    if (at > now.getTime() + CLIENT_REPLY_MAX_SCHEDULE_MS) {
      return { ok: false, error: "Schedule a reply within the next 7 days." };
    }
    scheduledFor = new Date(at).toISOString();
  }

  const checked = validateFiles(rawFiles);
  if (!checked.ok) return checked;
  if (body === "" && checked.files.length === 0) {
    return { ok: false, error: "Write a reply or attach at least one file." };
  }

  return scheduledFor
    ? { ok: true, body, files: checked.files, scheduledFor }
    : { ok: true, body, files: checked.files };
}
