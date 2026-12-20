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

const REPLACEMENT_POST_RE =
  /\b(?:use|post|swap(?:\s+in)?|replace(?:\s+with)?)\s+(?:this|the\s+new)\s+(?:image|flyer|photo|pic(?:ture)?|one)(?:\s+instead)?\b|\bwhen\s+you\s+post\b|\binstead\s+of\s+(?:the\s+)?(?:old|last|other|earlier)\s+(?:image|flyer|photo|pic(?:ture)?|one)\b/i;

const WEBSITE_MENTION_RE =
  /\b(?:website|web\s*site|site|homepage|home\s+page|page|banner|header|footer|app|link\s+in\s+bio)\b/i;

/**
 * Whether a short client follow-up message (e.g. "Just use this image instead when you post")
 * sent right after a flyer image means "use this replacement flyer for the Instagram post"
 * rather than "change an image on the website".
 */
export function isReplacementFlyerFollowUp(
  messages: ReadonlyArray<CaptionCandidateMessage>,
  targetId: string,
  windowMinutes = 15
): boolean {
  const idx = messages.findIndex((m) => m.id === targetId);
  if (idx < 0) return false;
  const target = messages[idx];
  if (target.from !== "client") return false;
  if (target.files.some((f) => isFlyerImageFile(f))) return false;
  const text = target.body.trim();
  if (!text || text.length > 140) return false;
  if (WEBSITE_MENTION_RE.test(text)) return false;
  if (!REPLACEMENT_POST_RE.test(text)) return false;

  const targetMs = Date.parse(target.at);
  if (!Number.isFinite(targetMs)) return false;
  const maxDeltaMs = windowMinutes * 60 * 1000;

  for (let i = idx - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.from !== "client") break;
    const ms = Date.parse(m.at);
    if (!Number.isFinite(ms) || targetMs - ms > maxDeltaMs) break;
    if (m.files.some((f) => isFlyerImageFile(f))) return true;
  }
  return false;
}

/** Format a list of comic names cleanly: "A", "A and B", "A, B and C". */
export function formatNameList(names: ReadonlyArray<string>): string {
  const clean = names.map((n) => n.trim()).filter(Boolean);
  if (clean.length === 0) return "";
  if (clean.length === 1) return clean[0];
  if (clean.length === 2) return `${clean[0]} and ${clean[1]}`;
  return `${clean.slice(0, -1).join(", ")} and ${clean[clean.length - 1]}`;
}

export interface AddedNamesResult {
  caption: string;
  addedNames: string[];
}

/**
 * Add newly read headliner/feature names from a replacement flyer into an earlier good caption,
 * skipping any name already present (case-insensitive) and preserving the blank-line layout.
 */
export function addNamesToCaption(
  earlierCaption: string,
  headliners: ReadonlyArray<string>,
  features: ReadonlyArray<string>
): AddedNamesResult {
  const base = cleanCaptionForAndroid(earlierCaption).text;
  const lower = base.toLowerCase();
  const dedupe = (list: ReadonlyArray<string>): string[] => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of list) {
      const name = raw.trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (seen.has(key) || lower.includes(key)) continue;
      seen.add(key);
      out.push(name);
    }
    return out;
  };

  const newHeadliners = dedupe(headliners);
  const newFeatures = dedupe(features);
  const addedNames = [...newHeadliners, ...newFeatures];
  if (addedNames.length === 0) {
    return { caption: base, addedNames: [] };
  }

  const parts: string[] = [];
  if (newHeadliners.length > 0) {
    const verb = newHeadliners.length === 1 ? "headlines" : "headline";
    parts.push(`${formatNameList(newHeadliners)} ${verb}`);
  }
  if (newFeatures.length > 0) {
    const verb = newFeatures.length === 1 ? "features" : "feature";
    parts.push(`${formatNameList(newFeatures)} ${verb}`);
  }
  const lineupLine = `${parts.join(", ")}.`;

  if (!base) {
    return { caption: lineupLine, addedNames };
  }

  const blocks = base.split("\n\n").map((b) => b.trim()).filter(Boolean);
  let insertAt = 1;
  if (blocks.length >= 2 && /sign\s*up/i.test(blocks[1])) {
    insertAt = 2;
  }
  blocks.splice(Math.min(insertAt, blocks.length), 0, lineupLine);
  return { caption: formatBlankLineCaption(blocks), addedNames };
}

export interface EarlierJobCandidate {
  id: string;
  status: string;
  showDate: string | null;
  captionFile: string | null;
  captionText: string | null;
  updatedAt: string;
}

const FINAL_FLYER_JOB_STATUSES = new Set(["ready_for_audio", "failed"]);

/**
 * Pick the newest earlier job with a saved caption for the EXACT same show date.
 * - Accepts any final status ("ready_for_audio" or "failed") so a caption saved before
 *   a later staging failure is still reused.
 * - Requires a valid showDate: never returns a caption for a missing or different date.
 * - Does NOT block caption-2.txt (it is a normal name for a show's second caption).
 */
export function findEarlierGoodFlyerJob<T extends EarlierJobCandidate>(
  jobs: ReadonlyArray<T>,
  showDate: string | null | undefined,
  excludeJobId?: string | null
): T | null {
  if (!showDate || !isValidShowDate(showDate)) return null;
  const candidates = jobs.filter((job) => {
    if (excludeJobId && job.id === excludeJobId) return false;
    if (!FINAL_FLYER_JOB_STATUSES.has(job.status)) return false;
    if (job.showDate !== showDate) return false;
    if (!job.captionText || !job.captionText.trim()) return false;
    return true;
  });
  if (candidates.length === 0) return null;
  return [...candidates].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0];
}
