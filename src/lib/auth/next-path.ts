/**
 * Where to send someone after an auth link: only a path on this site ("/reset-password"), never another site, so a
 * link in an email can't be used to bounce people to a look-alike page.
 */
export function safeNextPath(raw: string | null | undefined, fallback: string): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\") || raw.length > 200) return fallback;
  return raw;
}

/** `/login?next=…` and friends: the path with a `next` carried along, or plain when there is none. */
export function withNext(path: string, next: string | null): string {
  return next ? `${path}?next=${encodeURIComponent(next)}` : path;
}

/** Request header the proxy sets so a server layout knows which page was asked for. */
export const RETURN_PATH_HEADER = "x-return-path";

/** The login address for someone who asked for `returnPath` while signed out. */
export function loginPath(returnPath: string | null): string {
  return withNext("/login", safeNextPath(returnPath, "") || null);
}
