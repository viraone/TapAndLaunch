import type { ClientRequestFile } from "@/types/database";

const MAX_STEM_LENGTH = 60;

/**
 * The file's own name, made safe to use as the last part of a storage path. The browser's name is display-only;
 * slashes, backslashes, spaces and anything else that isn't a letter, number, dot, dash or underscore are replaced,
 * so `../../evil.jpg` becomes `evil.jpg` and can never climb out of its folder.
 */
export function safeFileName(name: string): string {
  const base = (name.split(/[\\/]/).pop() ?? "").trim();
  const dot = base.lastIndexOf(".");
  const rawExtension = dot > 0 ? base.slice(dot + 1) : "";
  const extension = rawExtension.replace(/[^A-Za-z0-9]/g, "").slice(0, 10).toLowerCase();

  let stem = (dot > 0 ? base.slice(0, dot) : base)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-._]+|[-._]+$/g, "");
  if (stem.length > MAX_STEM_LENGTH) stem = stem.slice(0, MAX_STEM_LENGTH).replace(/[-._]+$/g, "");
  if (!stem) stem = "file";

  return extension ? `${stem}.${extension}` : stem;
}

/**
 * The only place an object path is made. The app id and request id are rows the server just made, and the file name
 * is reduced by `safeFileName`, so no part of this comes from the browser unchecked.
 */
export function buildStoragePath(appId: string, requestId: string, index: number, name: string): string {
  const safeIndex = Number.isSafeInteger(index) && index >= 0 ? index : 0;
  return `${appId}/${requestId}/${safeIndex}-${safeFileName(name)}`;
}

/** `client_requests.files` is jsonb; this keeps malformed or old rows from breaking a dashboard render. */
export function parseClientRequestFiles(value: unknown): ClientRequestFile[] {
  if (!Array.isArray(value)) return [];
  const files: ClientRequestFile[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const { path, name, type, size } = item as Record<string, unknown>;
    if (typeof path !== "string" || path === "" || typeof name !== "string" || typeof type !== "string") continue;
    if (typeof size !== "number" || !Number.isSafeInteger(size) || size <= 0) continue;
    files.push({ path, name, type, size });
  }
  return files;
}
