export interface CleanedCaption {
  text: string;
  hadPercent: boolean;
  removedCount: number;
}

const ASCII_REPLACEMENTS: Record<string, string> = {
  "\u2018": "'",
  "\u2019": "'",
  "\u201A": "'",
  "\u2032": "'",
  "\u201C": '"',
  "\u201D": '"',
  "\u201E": '"',
  "\u2033": '"',
  "\u2013": "-",
  "\u2014": "-",
  "\u2015": "-",
  "\u2212": "-",
  "\u2026": "...",
  "\u00A0": " ",
  "\u2022": "|",
  "\u00B7": "|",
};

const IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "webp", "heic", "heif", "gif"]);
const VIDEO_EXTENSIONS = new Set(["mp4", "mov", "m4v", "webm", "avi", "mkv"]);

/**
 * Convert a client caption into ASCII text safe for `adb input text`,
 * stripping emojis and non-ASCII symbols while keeping plain quotes/dashes
 * and the blank-line paragraph layout.
 */
export function cleanCaptionForAndroid(raw: string): CleanedCaption {
  const normalized = raw.replace(/\r\n?/g, "\n");
  let out = "";
  let removedCount = 0;
  for (const ch of normalized) {
    if (ch === "\n") {
      out += ch;
      continue;
    }
    const mapped = ASCII_REPLACEMENTS[ch];
    if (mapped !== undefined) {
      out += mapped;
      continue;
    }
    const code = ch.codePointAt(0) ?? 0;
    if (code >= 32 && code <= 126) {
      out += ch;
    } else {
      removedCount += 1;
    }
  }
  const hadPercent = out.includes("%");
  if (hadPercent) {
    out = out.replace(/(\d)%/g, "$1 percent").replace(/%/g, " percent ");
  }
  const lines = out
    .split("\n")
    .map((line) => line.replace(/[ \t]{2,}/g, " ").trim());
  const text = lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return { text, hadPercent, removedCount };
}

/** Enforce the blank-line paragraph layout between non-empty sections. */
export function formatBlankLineCaption(paragraphs: ReadonlyArray<string>): string {
  return paragraphs
    .map((p) => p.trim())
    .filter(Boolean)
    .join("\n\n");
}

/** Strict MM-DD-YYYY check that also verifies the calendar date exists. */
export function isValidShowDate(value: string): boolean {
  const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(value);
  if (!match) return false;
  const month = Number(match[1]);
  const day = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 2000 || year > 2100) {
    return false;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** Whether a chat attachment is a still image (never a video, which Instagram turns into a Reel). */
export function isFlyerImageFile(file: { type?: string | null; name?: string | null }): boolean {
  const mime = (file.type ?? "").trim().toLowerCase();
  if (mime.startsWith("video/")) return false;
  if (mime.startsWith("image/")) return true;
  const name = (file.name ?? "").trim().toLowerCase();
  const dot = name.lastIndexOf(".");
  if (dot < 0) return false;
  const ext = name.slice(dot + 1);
  if (VIDEO_EXTENSIONS.has(ext)) return false;
  return IMAGE_EXTENSIONS.has(ext);
}

export interface CaptionCandidateMessage {
  id: string;
  from: "client" | "owner";
  at: string;
  body: string;
  files: ReadonlyArray<{ type?: string | null; name?: string | null }>;
}

const DATE_OR_TIME_RE =
  /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}\b|\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b|\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/i;

/** Whether a client message reads like an Instagram caption (not a short chat line like "Nevermind found it"). */
export function looksLikeCaption(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (/#[A-Za-z0-9_]+/.test(trimmed)) return true;
  if (DATE_OR_TIME_RE.test(trimmed)) return true;
  if (trimmed.length >= 120) return true;
  const nonEmptyLines = trimmed.split(/\r?\n/).filter((line) => line.trim().length > 0);
  return nonEmptyLines.length >= 3;
}

/**
 * Pick ONE client caption message sent with or around a flyer message.
 * Never joins multiple messages. Uses the flyer message's own body if it reads
 * like a caption; otherwise picks the nearest caption-like client message within
 * `windowMinutes`, preferring a message sent AFTER the flyer over one sent before.
 * Skips short chat lines (e.g. "Nevermind found it"). Returns null if none qualifies.
 */
export function selectNearbyClientCaption(
  messages: ReadonlyArray<CaptionCandidateMessage>,
  targetId: string,
  windowMinutes = 15
): string | null {
  const idx = messages.findIndex((m) => m.id === targetId);
  if (idx < 0) return null;
  const target = messages[idx];
  const direct = target.body.trim();
  if (direct && looksLikeCaption(direct)) return direct;

  const targetMs = Date.parse(target.at);
  if (!Number.isFinite(targetMs)) return null;
  const maxDeltaMs = windowMinutes * 60 * 1000;

  // Prefer the nearest caption-like message sent AFTER the flyer.
  for (let i = idx + 1; i < messages.length; i++) {
    const m = messages[i];
    if (m.from !== "client") break;
    if (m.files.some((f) => isFlyerImageFile(f))) break;
    const ms = Date.parse(m.at);
    if (!Number.isFinite(ms) || ms - targetMs > maxDeltaMs) break;
    const text = m.body.trim();
    if (text && looksLikeCaption(text)) return text;
  }

  // Otherwise check the nearest caption-like message sent BEFORE the flyer.
  for (let i = idx - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.from !== "client") break;
    if (m.files.some((f) => isFlyerImageFile(f))) break;
    const ms = Date.parse(m.at);
    if (!Number.isFinite(ms) || targetMs - ms > maxDeltaMs) break;
    const text = m.body.trim();
    if (text && looksLikeCaption(text)) return text;
  }

  return null;
}
