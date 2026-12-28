export type DesktopOp =
  | { op: "list"; path: string }
  | { op: "read"; path: string }
  | { op: "save"; file: string; folder: string };

export interface DesktopFileRef {
  id: string;
  name: string;
  type: string;
  size: number;
  submittedAt: string;
}

export const DESKTOP_MAX_OPS = 3;
export const DESKTOP_MAX_DEPTH = 3;
export const DESKTOP_RESULT_MAX = 20000;
export const DESKTOP_JOB_TTL_MS = 10 * 60 * 1000;

export function normalizeDesktopPath(input: unknown): string | null {
  if (typeof input !== "string") {
    return null;
  }
  const trimmed = input.trim();
  if (trimmed.includes("\\") || trimmed.includes("\0")) {
    return null;
  }
  if (trimmed.length > 500) {
    return null;
  }
  if (trimmed === "~/Desktop" || trimmed === "Desktop") {
    return "";
  }
  let rest = trimmed;
  if (rest.startsWith("~/Desktop/")) {
    rest = rest.slice("~/Desktop/".length);
  } else if (rest.startsWith("Desktop/")) {
    rest = rest.slice("Desktop/".length);
  }
  if (rest.startsWith("/") || rest.startsWith("~")) {
    return null;
  }
  const segments = rest.split("/").filter((s) => s !== "" && s !== ".");
  for (const seg of segments) {
    if (seg.startsWith(".")) {
      return null;
    }
  }
  return segments.join("/");
}

export function parseDesktopOps(raw: string): { cleanText: string; ops: DesktopOp[] } {
  const ops: DesktopOp[] = [];
  let cleanText = raw;
  const startMarker = "<<<DESKTOP>>>";
  const endMarker = "<<<END_DESKTOP>>>";

  while (true) {
    const startIdx = cleanText.indexOf(startMarker);
    if (startIdx === -1) {
      break;
    }
    const afterStart = startIdx + startMarker.length;
    const endIdx = cleanText.indexOf(endMarker, afterStart);
    let blockContent: string;
    let afterEnd: number;
    if (endIdx === -1) {
      blockContent = cleanText.slice(afterStart);
      afterEnd = cleanText.length;
    } else {
      blockContent = cleanText.slice(afterStart, endIdx);
      afterEnd = endIdx + endMarker.length;
    }
    cleanText = cleanText.slice(0, startIdx) + cleanText.slice(afterEnd);

    let parsed: unknown;
    try {
      parsed = JSON.parse(blockContent);
    } catch {
      continue;
    }
    if (!Array.isArray(parsed)) {
      continue;
    }
    for (const item of parsed) {
      if (ops.length >= DESKTOP_MAX_OPS) {
        break;
      }
      if (item === null || typeof item !== "object") {
        continue;
      }
      const obj = item as Record<string, unknown>;
      if (obj.op === "list") {
        const rawPath = obj.path;
        const pathStr = rawPath === undefined ? "" : rawPath;
        const normalized = normalizeDesktopPath(pathStr);
        if (normalized === null) {
          continue;
        }
        ops.push({ op: "list", path: normalized });
      } else if (obj.op === "read") {
        const normalized = normalizeDesktopPath(obj.path);
        if (normalized === null || normalized === "") {
          continue;
        }
        ops.push({ op: "read", path: normalized });
      } else if (obj.op === "save") {
        if (typeof obj.file !== "string" || !/^[0-9a-f]{8}-\d+$/.test(obj.file)) {
          continue;
        }
        const rawFolder = obj.folder;
        const folderStr = rawFolder === undefined ? "" : rawFolder;
        const normalizedFolder = normalizeDesktopPath(folderStr);
        if (normalizedFolder === null) {
          continue;
        }
        ops.push({ op: "save", file: obj.file, folder: normalizedFolder });
      }
    }
  }

  return { cleanText: cleanText.trim(), ops };
}

export function desktopAccessAllowed(
  userId: string,
  allowed: string | undefined = process.env.DESKTOP_ACCESS_USER_ID,
): boolean {
  if (allowed === undefined) {
    return false;
  }
  const trimmedAllowed = allowed.trim();
  if (trimmedAllowed === "") {
    return false;
  }
  if (userId === "") {
    return false;
  }
  return userId === trimmedAllowed;
}

export function desktopFileId(requestId: string, index: number): string {
  return `${requestId.slice(0, 8)}-${index}`;
}

export function followUpOps(ops: DesktopOp[], anySucceeded: boolean): DesktopOp[] {
  if (!anySucceeded) {
    return [];
  }
  return ops.filter((o) => o.op === "list" || o.op === "read");
}

export function isUnsentDesktopPromise(text: string): boolean {
  const mentionsMac = /\b(desktop|mac|folder)\b/i.test(text);
  if (!mentionsMac) {
    return false;
  }

  const hasActionVerb = /\b(trying|retrying|checking|listing|looking|reading|saving|opening)\b/i.test(text);
  const hasFutureAction = /\b(i'll|i will|let me)\s+(try|check|list|look|read|save|open)\b/i.test(text);

  return hasActionVerb || hasFutureAction;
}
