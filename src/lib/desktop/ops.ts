import { normalizeHandle } from "./flyer";

export type DesktopOp =
  | { op: "list"; path: string }
  | { op: "read"; path: string }
  | { op: "save"; file: string; folder: string }
  | { op: "instagram"; path: string; caption: string }
  | { op: "instagram_share" }
  | { op: "flyer_post"; headliner: string; featuring: string }
  | { op: "flyer_story"; image?: string };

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
export const INSTAGRAM_CAPTION_MAX = 2200;

export const SHARE_WORDS = /\b(share|publish|post (it|this|that|the reel|now))\b/i;
// Naming a video means "set this one up", never "publish the one that is waiting".
const VIDEO_NAME = /\.(mp4|mov|m4v)\b/i;

export function guardShareOps(ops: DesktopOp[], ownerMessage: string): DesktopOp[] {
  const hasFlyerOrInstagram = ops.some(
    (o) => o.op === "instagram" || o.op === "flyer_post" || o.op === "flyer_story",
  );
  if (hasFlyerOrInstagram) {
    return ops.filter((o) => o.op !== "instagram_share");
  }
  if (SHARE_WORDS.test(ownerMessage) && !VIDEO_NAME.test(ownerMessage)) {
    return ops;
  }
  return ops.filter((o) => o.op !== "instagram_share");
}

export function guardFlyerOps(ops: DesktopOp[], ownerText: string): DesktopOp[] {
  return ops.filter((o) => {
    if (o.op === "flyer_story") {
      if (!o.image) return true;
      // "random/*" is kept only when Viradeth named that folder himself.
      if (o.image.endsWith("/*")) {
        return handleAppearsInText(o.image.slice(0, -2), ownerText);
      }
      const stripped = o.image.replace(/\.(jpg|jpeg|png|webp)$/i, "");
      return (
        handleAppearsInText(o.image, ownerText) ||
        handleAppearsInText(stripped, ownerText)
      );
    }
    if (o.op !== "flyer_post") return true;
    const headlinerName = o.headliner.replace(/^@/, "");
    const featuringName = o.featuring.replace(/^@/, "");
    return (
      handleAppearsInText(headlinerName, ownerText) &&
      handleAppearsInText(featuringName, ownerText)
    );
  });
}

export const STORY_IMAGE_QUESTION =
  'Which image in your RickShawHAHA folder do you want to use? Give me its name, say "pick one from the random folder", or say "Friday flyer".';

// A Story with no image uses the Friday flyer, so Viradeth has to ask for that himself.
export function needsStoryImage(ops: DesktopOp[], latestMessage: string): boolean {
  return (
    ops.some((o) => o.op === "flyer_story" && !o.image) &&
    !/\b(flyer|friday|default)\b/i.test(latestMessage)
  );
}

function handleAppearsInText(handle: string, text: string): boolean {
  const escaped = handle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(
    `(?<![A-Za-z0-9_])${escaped}(?![A-Za-z0-9_])(?:\\.(?![A-Za-z0-9_]))?`,
    "i",
  );
  return re.test(text);
}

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
    let hasInstagram = false;
    let hasInstagramShare = false;
    let hasFlyerPost = false;
    let hasFlyerStory = false;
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
      } else if (obj.op === "instagram") {
        if (hasInstagram) {
          continue;
        }
        const normalized = normalizeDesktopPath(obj.path);
        if (normalized === null || normalized === "") {
          continue;
        }
        if (!/\.(mp4|mov|m4v)$/i.test(normalized)) {
          continue;
        }
        if (typeof obj.caption !== "string") {
          continue;
        }
        const trimmedCaption = obj.caption.trim();
        if (trimmedCaption.length < 1 || trimmedCaption.length > INSTAGRAM_CAPTION_MAX) {
          continue;
        }
        hasInstagram = true;
        ops.push({ op: "instagram", path: normalized, caption: trimmedCaption });
      } else if (obj.op === "instagram_share") {
        if (hasInstagramShare) {
          continue;
        }
        hasInstagramShare = true;
        ops.push({ op: "instagram_share" });
      } else if (obj.op === "flyer_post") {
        if (hasFlyerPost) {
          continue;
        }
        const headliner = normalizeHandle(obj.headliner);
        const featuring = normalizeHandle(obj.featuring);
        if (headliner === null || featuring === null) {
          continue;
        }
        hasFlyerPost = true;
        ops.push({ op: "flyer_post", headliner, featuring });
      } else if (obj.op === "flyer_story") {
        if (hasFlyerStory) {
          continue;
        }
        if ("image" in obj) {
          const raw = obj.image;
          if (typeof raw !== "string") {
            continue;
          }
          const trimmed = raw.trim();
          const name = trimmed.endsWith("/*") ? trimmed.slice(0, -2) : trimmed;
          if (
            name.length < 1 ||
            trimmed.length > 100 ||
            name.includes("/") ||
            name.includes("\\") ||
            name === "." ||
            name === ".." ||
            // eslint-disable-next-line no-control-regex
            /[\x00-\x1f\x7f]/.test(name)
          ) {
            continue;
          }
          hasFlyerStory = true;
          ops.push({ op: "flyer_story", image: trimmed });
        } else {
          hasFlyerStory = true;
          ops.push({ op: "flyer_story" });
        }
      }
    }
  }

  const hasInstagramOp = ops.some(
    (o) => o.op === "instagram" || o.op === "flyer_post" || o.op === "flyer_story",
  );
  if (hasInstagramOp) {
    const filtered = ops.filter((o) => o.op !== "instagram_share");
    return { cleanText: cleanText.trim(), ops: filtered };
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
  // "Posting it now" is a promise; general talk about posting on Instagram is not.
  if (/\b(posting (it|this|that|the flyer)|(i'll|i will|let me) (post|set up) (it|this|that|the flyer)|sharing it now|i'll share it|posting the flyer)\b/i.test(text)) {
    return true;
  }
  const mentionsMac = /\b(desktop|mac|folder|emulator)\b/i.test(text);
  if (!mentionsMac) {
    return false;
  }

  const hasActionVerb = /\b(trying|retrying|checking|listing|looking|reading|saving|opening|setting up|staging)\b/i.test(text);
  const hasFutureAction = /\b(i'll|i will|let me)\s+(try|check|list|look|read|save|open)\b/i.test(text);

  return hasActionVerb || hasFutureAction;
}
