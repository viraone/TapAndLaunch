import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { siteOrigin } from "@/lib/site";
import { hasRecentReplyEmail } from "./chat";
import { notifyClientReply } from "./notify";

/** The live link fields both reply routes already have loaded. */
export interface ClientReplyLink {
  id: string;
  token: string;
  client_email: string | null;
}

/**
 * Emails the client that an owner reply was sent, at most once per ten-minute window. Only called after the reply is
 * `sent` (text-only) or has just been flipped to `sent` by the submit route, so an uploading reply can never trigger
 * an email. A send failure is logged, never thrown: the reply is already saved and waiting in the chat.
 */
export async function emailClientReplyOnce(
  admin: SupabaseClient<Database>,
  appId: string,
  link: ClientReplyLink,
  replyId: string
): Promise<void> {
  if (!link.client_email) return;

  try {
    const recentlyEmailed = await hasRecentReplyEmail(link.id, replyId, admin);
    if (recentlyEmailed) return;

    const { data: app } = await admin.from("apps").select("name").eq("id", appId).maybeSingle();
    await notifyClientReply({
      appName: app?.name ?? "own",
      to: link.client_email,
      chatUrl: `${siteOrigin()}/request/${link.token}`,
    });
  } catch (error) {
    // The reply is saved and visible in both chats; an email problem must not undo that.
    console.error("client reply email failed:", error instanceof Error ? error.message : error);
  }
}
