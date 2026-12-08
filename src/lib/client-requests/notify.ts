import "server-only";
import { isEmailConfigured, sendEmailBatch } from "@/lib/notifications/email";
import { fromHeader } from "@/lib/notifications/email-content";
import { siteOrigin } from "@/lib/site";
import { clientRequestsInboxPath } from "./config";
import { renderClientReplyEmail, renderClientRequestEmail } from "./email";

export interface ClientRequestNotification {
  appId: string;
  appName: string;
  clientName: string;
  message: string;
  fileCount: number;
  to: string;
}

/**
 * Emails the link's `notify_email` that a request arrived. Never throws on a send failure or when Resend is not
 * configured: the request is already saved, and the owner will still see it in the inbox.
 */
export async function notifyClientRequest(input: ClientRequestNotification): Promise<void> {
  if (!isEmailConfigured()) {
    console.warn("client request email skipped: Resend is not configured");
    return;
  }

  const inboxUrl = `${siteOrigin()}${clientRequestsInboxPath(input.appId)}`;
  const { subject, html } = renderClientRequestEmail({
    appName: input.appName,
    clientName: input.clientName,
    message: input.message,
    fileCount: input.fileCount,
    inboxUrl,
  });

  const result = await sendEmailBatch(fromHeader(input.appName, process.env.RESEND_FROM_EMAIL ?? ""), [
    { to: input.to, subject, html },
  ]);
  if (result.failed > 0) console.error("client request email failed:", result.error ?? "unknown error");
}

export interface ClientReplyNotification {
  appName: string;
  to: string;
  chatUrl: string;
}

/**
 * Emails the link's `client_email` that the owner replied. The message text is never included. Like the new-request
 * email, this never throws: the reply is already saved and waiting in the chat.
 */
export async function notifyClientReply(input: ClientReplyNotification): Promise<void> {
  try {
    if (!isEmailConfigured()) {
      console.warn("client reply email skipped: Resend is not configured");
      return;
    }

    const { subject, html } = renderClientReplyEmail({ appName: input.appName, chatUrl: input.chatUrl });
    const result = await sendEmailBatch(fromHeader("TapAndLaunch", process.env.RESEND_FROM_EMAIL ?? ""), [
      { to: input.to, subject, html },
    ]);
    if (result.failed > 0) console.error("client reply email failed:", result.error ?? "unknown error");
  } catch (error) {
    console.error("client reply email failed:", error instanceof Error ? error.message : error);
  }
}
