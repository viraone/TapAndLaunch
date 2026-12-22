export const TAPE_ROLES = ["feature", "headline", "either"] as const;
export type TapeRole = (typeof TAPE_ROLES)[number];
export const TAPE_ROLE_LABELS: Record<TapeRole, string> = { feature: "Feature", headline: "Headline", either: "Either" };
export const TAPE_HEADSHOT_MAX_BYTES = 8 * 1024 * 1024;
export const TAPE_HEADSHOT_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
/** Where the form posts, relative to the published site. */
export const TAPE_SUBMIT_PATH = "/tape-submission";
export const TAPE_BUCKET = "tape-submissions";
/** Most submissions one app accepts in an hour. */
export const TAPE_MAX_PER_HOUR = 20;

export interface TapeSubmissionFields {
  role: TapeRole;
  fullName: string;
  stageName: string;
  email: string;
  /** Always stored as "@handle". */
  instagram: string;
  city: string;
  tapeUrl: string;
  bio: string;
}

export type TapeValidation = { ok: true; value: TapeSubmissionFields } | { ok: false; error: string };

function text(input: Record<string, unknown>, key: string): string {
  const value = input[key];
  return typeof value === "string" ? value.trim() : "";
}

/** Accepts "@name", "name" or an instagram.com profile link; returns "@name" or null. */
export function normalizeInstagram(input: string): string | null {
  const handle = input
    .trim()
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "")
    .replace(/[/?#].*$/, "")
    .replace(/^@/, "");
  return /^[A-Za-z0-9._]{1,30}$/.test(handle) ? `@${handle}` : null;
}

/** Returns a full http(s) address, adding https:// when it is missing, or null when it is not a web address. */
export function normalizeTapeUrl(input: string): string | null {
  const raw = input.trim();
  if (!raw || /\s/.test(raw)) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.hostname.includes(".") ? url.href : null;
  } catch {
    return null;
  }
}

/** `input` holds the form's own field names: role, full_name, stage_name, email, instagram, city, tape_url, bio, confirm. */
export function validateTapeSubmission(input: Record<string, unknown>): TapeValidation {
  const role = text(input, "role");
  if (!(TAPE_ROLES as readonly string[]).includes(role)) return { ok: false, error: "Choose Feature, Headline or Either." };
  const fullName = text(input, "full_name");
  if (!fullName) return { ok: false, error: "Enter your full name." };
  const stageName = text(input, "stage_name");
  if (!stageName) return { ok: false, error: "Enter your stage name." };
  const email = text(input, "email");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Enter a valid email address." };
  const instagram = normalizeInstagram(text(input, "instagram"));
  if (!instagram) return { ok: false, error: "Enter your Instagram handle, like @yourname." };
  const tapeUrl = normalizeTapeUrl(text(input, "tape_url"));
  if (!tapeUrl) return { ok: false, error: "Paste a link to your tape. YouTube links work best." };
  const city = text(input, "city");
  const bio = text(input, "bio");
  if (fullName.length > 120 || stageName.length > 120 || email.length > 200 || city.length > 120 || tapeUrl.length > 500 || bio.length > 1000) {
    return { ok: false, error: "One of your answers is too long. Shorten it and try again." };
  }
  if (text(input, "confirm") !== "yes") {
    return { ok: false, error: "Confirm your tape is 5 minutes or longer, clear, and has no subtitles." };
  }
  return { ok: true, value: { role: role as TapeRole, fullName, stageName, email, instagram, city, tapeUrl, bio } };
}

/** Returns the message to show, or null when the photo is fine. */
export function checkHeadshot(file: { type: string; size: number } | null): string | null {
  if (!file || file.size === 0) return "Add a headshot photo.";
  if (!(TAPE_HEADSHOT_TYPES as readonly string[]).includes(file.type)) return "Use a JPG, PNG or WebP photo.";
  if (file.size > TAPE_HEADSHOT_MAX_BYTES) return "That photo is over 8 MB. Pick a smaller one.";
  return null;
}

export function headshotExtension(type: string): "jpg" | "png" | "webp" {
  if (type === "image/png") return "png";
  if (type === "image/webp") return "webp";
  return "jpg";
}
