import { z } from "zod";

export const EVENT_MEDIA_BUCKET = "event-media";
export const EVENT_MEDIA_MAX_BYTES = 8 * 1024 * 1024;
export const EVENT_MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
export const PERFORMER_ROLES = ["Headliner", "Feature", "Host", "Guest"] as const;

export function normalizeInstagramHandle(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  let value = raw.trim();
  if (value === "") return null;

  if (value.startsWith("http://") || value.startsWith("https://") || value.includes("instagram.com/")) {
    const idx = value.indexOf("instagram.com/");
    if (idx !== -1) {
      let rest = value.slice(idx + "instagram.com/".length);
      const qIdx = rest.indexOf("?");
      if (qIdx !== -1) rest = rest.slice(0, qIdx);
      const hIdx = rest.indexOf("#");
      if (hIdx !== -1) rest = rest.slice(0, hIdx);
      if (rest.endsWith("/")) rest = rest.slice(0, -1);
      const firstSegment = rest.split("/")[0];
      value = firstSegment;
    }
  }

  value = value.replace(/^@+/, "").trim();

  if (!/^[a-zA-Z0-9._]{1,30}$/.test(value)) return null;

  return value;
}

export function instagramProfileUrl(handle: string | null | undefined): string | null {
  const clean = normalizeInstagramHandle(handle);
  if (clean === null) return null;
  return `https://www.instagram.com/${clean}/`;
}

export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (url == null) return false;
  if (url === "") return false;
  return /^https?:\/\//i.test(url);
}

export function resolveEventMediaExt(fileName: string, mimeType: string): string | null {
  switch (mimeType) {
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/gif":
      return "gif";
    default:
      return null;
  }
}

const httpUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === "" || /^https?:\/\//i.test(v), {
    message: "Must be a valid http/https URL",
  });

export const CreateShowSchema = z.object({
  title: z.string().trim().min(1).max(200),
  starts_at: z.string().min(1),
  ends_at: z.string().min(1).nullish(),
  description: z.string().trim().max(2000).nullish(),
  location: z.string().trim().max(300).nullish(),
  capacity: z.number().int().min(1).nullish(),
  ticket_url: httpUrlSchema.nullish(),
  image_url: httpUrlSchema.nullish(),
});

export const UpdateShowSchema = z.object({
  title: z.string().trim().min(1).max(200).nullish(),
  starts_at: z.string().min(1).nullish(),
  ends_at: z.string().min(1).nullish(),
  description: z.string().trim().max(2000).nullish(),
  location: z.string().trim().max(300).nullish(),
  capacity: z.number().int().min(1).nullish(),
  ticket_url: httpUrlSchema.nullish(),
  image_url: httpUrlSchema.nullish(),
});

export const PerformerSchema = z.object({
  name: z.string().trim().min(1).max(120),
  role: z.string().trim().max(40).nullish(),
  bio: z.string().trim().max(500).nullish(),
  instagram: z
    .string()
    .trim()
    .max(200)
    .nullish()
    .transform((v) => normalizeInstagramHandle(v ?? undefined)),
  photo_url: httpUrlSchema.nullish(),
  position: z.number().int().min(0).optional(),
});

export const UpdatePerformerSchema = PerformerSchema.partial();

export const ReorderPerformersSchema = z.object({
  orderedIds: z.array(z.string().uuid()).min(1).max(100),
});

export const AddManagerSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
});

export const MagicLinkSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
});

export const EventMediaUploadSchema = z.object({
  kind: z.enum(["flyer", "performer"]),
  name: z.string().min(1).max(200),
  type: z.enum(EVENT_MEDIA_TYPES),
  size: z.number().int().min(1).max(EVENT_MEDIA_MAX_BYTES),
});

export type CreateShowBody = z.input<typeof CreateShowSchema>;
export type UpdateShowBody = z.input<typeof UpdateShowSchema>;
export type CreatePerformerBody = z.input<typeof PerformerSchema>;
export type UpdatePerformerBody = z.input<typeof UpdatePerformerSchema>;
export type ReorderPerformersBody = z.input<typeof ReorderPerformersSchema>;
export type AddManagerBody = z.input<typeof AddManagerSchema>;
export type MagicLinkBody = z.input<typeof MagicLinkSchema>;
export type EventMediaUploadBody = z.input<typeof EventMediaUploadSchema>;
