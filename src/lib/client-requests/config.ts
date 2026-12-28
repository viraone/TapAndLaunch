/**
 * Limits and wiring shared by the public form, its server routes and the dashboard.
 *
 * The feature is off unless the app id is in `CLIENT_REQUEST_APP_IDS` (comma separated, the same shape as
 * `STUDIO_CHAT_APP_IDS`). With the variable unset, every `/request` page, dashboard page and route returns 404 and
 * no nav link shows.
 */

export const CLIENT_REQUEST_BUCKET = "client-requests";

/** Who the client is talking to, as the chat page and the reply email name them. */
export const CLIENT_CHAT_OWNER_NAME = "Viradeth";

/** The most files one request may carry. */
export const CLIENT_REQUEST_MAX_FILES = 5;

/** One file's largest size the bucket and the routes accept: 50 MB. */
export const CLIENT_REQUEST_MAX_FILE_BYTES = 52428800;

/** The message limit, mirrored by the `client_requests.message` check constraint. */
export const CLIENT_REQUEST_MAX_MESSAGE = 4000;

/** The owner's reply limit, mirrored by the `client_replies.body` check constraint. */
export const CLIENT_REPLY_MAX_BODY = 4000;

/** At most one "new message" email per link in this window, however many replies are sent. */
export const CLIENT_REPLY_EMAIL_WINDOW_MS = 10 * 60 * 1000;

/** At most this many request rows may be started through one link in a rolling hour. */
export const CLIENT_REQUEST_RATE_LIMIT = 20;
export const CLIENT_REQUEST_RATE_WINDOW_MS = 60 * 60 * 1000;

/** The image, video and audio types the private bucket accepts. */
export const CLIENT_REQUEST_ALLOWED_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "audio/mp4",
  "audio/webm",
  "audio/mpeg",
  "audio/ogg",
] as const;

export type ClientRequestAllowedType = (typeof CLIENT_REQUEST_ALLOWED_TYPES)[number];

/** The same list as an `<input type="file" accept>` value, so the two composers cannot drift apart. */
export const CLIENT_REQUEST_ACCEPT = CLIENT_REQUEST_ALLOWED_TYPES.join(",");

/** The dashboard inbox for one app. */
export function clientRequestsInboxPath(appId: string): string {
  return `/dashboard/apps/${appId}/requests`;
}

/** The app ids client requests are switched on for, de-duplicated. Unset or blank means none. */
export function clientRequestAppIds(list: string | undefined = process.env.CLIENT_REQUEST_APP_IDS): string[] {
  if (!list) return [];
  return [...new Set(list.split(",").map((id) => id.trim()).filter(Boolean))];
}

/** Whether client requests are switched on for `appId`. Unset or blank means off. */
export function isClientRequestsApp(appId: string, list: string | undefined = process.env.CLIENT_REQUEST_APP_IDS): boolean {
  if (!appId) return false;
  return clientRequestAppIds(list).includes(appId);
}

/** Whether "approve a change" is on for `appId`: it must be in `CLIENT_CHANGE_APP_IDS` and also have client chat. Unset or blank means off. */
export function isClientChangesApp(appId: string): boolean {
  if (!appId) return false;
  return clientRequestAppIds(process.env.CLIENT_CHANGE_APP_IDS ?? "").includes(appId) && isClientRequestsApp(appId);
}

/** Whether the "Ok" flyer-post button is on for `appId`: it must be in `CLIENT_FLYER_APP_IDS` and also have client chat. Unset or blank means off. */
export function isClientFlyerApp(appId: string): boolean {
  if (!appId) return false;
  return clientRequestAppIds(process.env.CLIENT_FLYER_APP_IDS ?? "").includes(appId) && isClientRequestsApp(appId);
}

export function isAllowedClientRequestType(type: string): type is ClientRequestAllowedType {
  return (CLIENT_REQUEST_ALLOWED_TYPES as readonly string[]).includes(type);
}
