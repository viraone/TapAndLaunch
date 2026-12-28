import { z } from "zod";
import {
  CLIENT_REQUEST_MAX_FILES,
  CLIENT_REQUEST_MAX_FILE_BYTES,
  CLIENT_REQUEST_ALLOWED_TYPES,
  isAllowedClientRequestType,
} from "./config";

export const AI_FILES_MAX = CLIENT_REQUEST_MAX_FILES;

export const AI_FILE_ACCEPT = CLIENT_REQUEST_ALLOWED_TYPES
  .filter((t) => t !== "image/heic" && t !== "image/heif")
  .join(",");

export function aiFilePrefix(appId: string, userId: string): string {
  return `ai/${appId}/${userId}/`;
}

export function isOwnAiFilePath(path: string, appId: string, userId: string): boolean {
  const prefix = aiFilePrefix(appId, userId);
  if (!path.startsWith(prefix)) return false;
  if (path.length <= prefix.length) return false;
  if (path.includes("..")) return false;
  if (path.includes("\\")) return false;
  return true;
}

export function isSeeableImage(type: string, size: number): boolean {
  const allowed = ["image/jpeg", "image/png", "image/gif", "image/webp"];
  return allowed.includes(type) && size <= 20 * 1024 * 1024;
}

const fileSchema = z.object({
  name: z.string().min(1).max(200),
  type: z.string().refine(isAllowedClientRequestType),
  size: z.number().int().min(1).max(CLIENT_REQUEST_MAX_FILE_BYTES),
});

export const AiUploadSchema = z.object({
  files: z.array(fileSchema).min(1).max(AI_FILES_MAX),
});

export const AiFileRefSchema = fileSchema.extend({
  path: z.string().min(1).max(600),
});

export type AiUploadBody = z.input<typeof AiUploadSchema>;
export type AiFileRef = z.input<typeof AiFileRefSchema>;

export interface AiUploadSlot {
  path: string;
  token: string;
}

export function aiMessageBody(text: string, files: { name: string }[]): string {
  const trimmed = text.trim();
  if (trimmed) return trimmed;
  if (files.length === 0) return "";
  const result = "Attached: " + files.map((f) => f.name).join(", ");
  return result.slice(0, 8000);
}
