/**
 * Asks every open StageTime screen (phone, hosts' home, Remote, venue board, AI tab) to reload the
 * lineup feed now, rather than waiting for the next minute. Dispatched only after a successful write,
 * so a failed edit never pings the other screens.
 */
export function broadcastLineupRefresh(): void {
  if (typeof window === "undefined" || typeof CustomEvent === "undefined") return;
  window.dispatchEvent(new CustomEvent("openmic-lineup-refresh"));
}
