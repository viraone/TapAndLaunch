/**
 * Small pure helpers for deciding whether a chat attachment is a video, used by the open-mic chat screens.
 * No side effects, no imports: easy to unit-test and safe to call from anywhere.
 */

/** Largest video a comedian may attach to a chat message (50 MB). */
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

/** True when the path ends in .mp4, .mov or .webm (any letter case). */
export function isVideoPath(path: string): boolean {
  const lower = path.toLowerCase();
  return lower.endsWith(".mp4") || lower.endsWith(".mov") || lower.endsWith(".webm");
}

/** The short file extension for a video MIME type, or null if it is not a known video type. */
export function videoExtension(mime: string): string | null {
  const base = mime.toLowerCase().split(";")[0].trim();
  if (base === "video/mp4") return "mp4";
  if (base === "video/quicktime") return "mov";
  if (base === "video/webm") return "webm";
  return null;
}
