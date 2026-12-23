export function seenCookieName(appId: string): string {
  return `chat_seen_${appId}`;
}

export function seenCookie(appId: string, iso: string): string {
  return `${seenCookieName(appId)}=${encodeURIComponent(iso)}; path=/dashboard; max-age=31536000; samesite=lax`;
}

export function parseSeen(value: string | undefined): string | null {
  if (value === undefined || value === "") {
    return null;
  }
  let decoded: string;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return null;
  }
  const date = new Date(decoded);
  if (isNaN(date.getTime())) {
    return null;
  }
  return date.toISOString();
}
