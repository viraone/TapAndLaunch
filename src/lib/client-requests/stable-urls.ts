import type { ChatFileView } from "./chat-types";

/** Reuse a signed URL for eight of its ten minutes, then take the fresh one before it expires. */
export const FILE_URL_REUSE_MS = 8 * 60 * 1000;

export type FileUrlCache = Map<string, { url: string; at: number }>;

/**
 * Every refresh signs new URLs, and a changed `src` makes the browser download the photo or video again. On the
 * Supabase Free plan that is real money, so a file keeps the first URL it was shown with until it is close to expiry.
 */
export function keepFileUrls<T extends { id: string; files: ChatFileView[] }>(
  cache: FileUrlCache,
  messages: T[],
  now: number = Date.now()
): T[] {
  return messages.map((message) => ({
    ...message,
    files: message.files.map((file, index) => {
      if (!file.url) return file;
      const key = `${message.id}:${index}`;
      const kept = cache.get(key);
      if (kept && now - kept.at < FILE_URL_REUSE_MS) return { ...file, url: kept.url };
      cache.set(key, { url: file.url, at: now });
      return file;
    }),
  }));
}
