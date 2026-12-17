const DIRTY_KEY = "openmic-lineup-dirty-at";
export const FRESH_WINDOW_MS = 90_000;

function markLineupChanged(now: number = Date.now()): void {
  try {
    window.sessionStorage.setItem(DIRTY_KEY, String(now));
  } catch {
    /* storage may be missing or blocked: the event alone still works */
  }
}

export function lineupChangedRecently(now: number = Date.now(), windowMs: number = FRESH_WINDOW_MS): boolean {
  if (typeof window === "undefined") return false;
  try {
    const at = Number(window.sessionStorage.getItem(DIRTY_KEY));
    return Number.isFinite(at) && at > 0 && now - at >= 0 && now - at < windowMs;
  } catch {
    return false;
  }
}

/**
 * Asks every open StageTime screen (phone, hosts' home, Remote, venue board, AI tab) to reload the
 * lineup feed now, rather than waiting for the next minute. Dispatched only after a successful write,
 * so a failed edit never pings the other screens. The feed reloads with fresh=1 so the server skips its 30-second sheet cache.
 */
export function broadcastLineupRefresh(): void {
  if (typeof window === "undefined" || typeof CustomEvent === "undefined") return;
  markLineupChanged();
  window.dispatchEvent(new CustomEvent("openmic-lineup-refresh"));
}

export function freshUrl(url: string): string {
  if (url.includes("fresh=1")) return url;
  return `${url}${url.includes("?") ? "&" : "?"}fresh=1`;
}
