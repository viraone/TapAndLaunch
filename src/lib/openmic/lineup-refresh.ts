/**
 * Asks every open StageTime screen (phone, hosts' home, Remote, venue board, AI tab) to reload the
 * lineup feed now, rather than waiting for the next minute. Dispatched only after a successful write,
 * so a failed edit never pings the other screens. The feed reloads with fresh=1 so the server skips its 30-second sheet cache.
 */
export function broadcastLineupRefresh(): void {
  if (typeof window === "undefined" || typeof CustomEvent === "undefined") return;
  window.dispatchEvent(new CustomEvent("openmic-lineup-refresh"));
}

export function freshUrl(url: string): string {
  if (url.includes("fresh=1")) return url;
  return `${url}${url.includes("?") ? "&" : "?"}fresh=1`;
}
