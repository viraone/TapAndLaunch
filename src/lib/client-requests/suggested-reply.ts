import type { OwnerChatMessage } from "./chat-types";

/**
 * Returns the timestamp (ms since epoch) of the newest owner reply in the thread,
 * or null if there are no owner replies with a valid timestamp.
 */
export function getLatestOwnerReplyAt(
  messages: ReadonlyArray<Pick<OwnerChatMessage, "from" | "at">>
): number | null {
  let latest: number | null = null;
  for (const message of messages) {
    if (message.from !== "owner") continue;
    const ms = Date.parse(message.at);
    if (!Number.isFinite(ms)) continue;
    if (latest === null || ms > latest) latest = ms;
  }
  return latest;
}

/**
 * Whether to show the suggested reply for a client message.
 * Hidden when the message is not from the client, has no non-blank draft,
 * or already has an owner reply at the same timestamp or newer.
 */
export function shouldShowSuggestedReply(
  message: Pick<OwnerChatMessage, "from" | "at" | "aiDraft">,
  latestOwnerReplyAt: number | null
): boolean {
  if (message.from !== "client") return false;
  if (!message.aiDraft || !message.aiDraft.trim()) return false;
  if (latestOwnerReplyAt === null) return true;
  const messageAt = Date.parse(message.at);
  if (!Number.isFinite(messageAt)) return true;
  return latestOwnerReplyAt < messageAt;
}
