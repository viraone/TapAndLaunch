import { CLIENT_CHAT_OWNER_NAME } from "./config";
import { escapeHtml } from "@/lib/notifications/email-content";

/** How much of the client's message the email shows before linking to the full request. */
const EXCERPT_LENGTH = 600;

export interface ClientRequestEmailInput {
  appName: string;
  clientName: string;
  message: string;
  fileCount: number;
  inboxUrl: string;
}

/** A subject is one header: line breaks in a name would let it become a second one. */
function oneLine(value: string): string {
  return value.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * The owner's "you have a new request" email. The message is escaped before it is put in the HTML, so a client can
 * never add tags, links or a script of their own. There are no attachments: the dashboard shows the files.
 */
export function renderClientRequestEmail(input: ClientRequestEmailInput): { subject: string; html: string } {
  const appName = oneLine(input.appName) || "your app";
  const clientName = oneLine(input.clientName) || "your client";
  const subject = `New request from ${clientName} for ${appName}`;

  const message = input.message.trim();
  const excerpt = message.length > EXCERPT_LENGTH ? `${message.slice(0, EXCERPT_LENGTH).trimEnd()}…` : message;
  const messageHtml = excerpt
    ? escapeHtml(excerpt).replace(/\n/g, "<br>")
    : "<span style=\"color:#6e6e73\">No message.</span>";
  const filesLine =
    input.fileCount === 0
      ? "A note, with no files."
      : input.fileCount === 1
        ? "1 file attached to the request."
        : `${input.fileCount} files attached to the request.`;
  const inboxUrl = escapeHtml(input.inboxUrl);

  const html = `<!doctype html><html><body style="margin:0;background:#f5f5f7;padding:24px 12px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#1d1d1f">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:12px;padding:28px">
<p style="margin:0 0 20px;font-size:13px;color:#6e6e73">${escapeHtml(appName)}</p>
<h1 style="margin:0 0 12px;font-size:22px;line-height:1.25">New request from ${escapeHtml(clientName)}</h1>
<p style="margin:0 0 16px;font-size:15px;color:#6e6e73">${escapeHtml(filesLine)}</p>
<div style="margin:0 0 20px;padding:14px 16px;border-left:3px solid #d4d4d8;background:#fafafa;font-size:16px;line-height:1.5">${messageHtml}</div>
<p style="margin:0"><a href="${inboxUrl}" style="display:inline-block;background:#18181b;color:#ffffff;text-decoration:none;border-radius:999px;padding:11px 18px;font-size:15px;font-weight:600">Open the chat</a></p>
</div>
</body></html>`;

  return { subject, html };
}

export interface ClientReplyEmailInput {
  appName: string;
  /** The client's private `/request/<token>` link. */
  chatUrl: string;
}

/**
 * The client's "you have a new message" email. It deliberately carries no message text: the private link is the
 * only way to read the conversation, and email is not a second copy of it.
 */
export function renderClientReplyEmail(input: ClientReplyEmailInput): { subject: string; html: string } {
  const appName = oneLine(input.appName) || "your app";
  // The app is usually named after the client, so naming it as the sender would look like mail from themselves.
  const subject = `New reply about your ${appName} site`;
  const chatUrl = escapeHtml(input.chatUrl);

  const html = `<!doctype html><html><body style="margin:0;background:#f5f5f7;padding:24px 12px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#1d1d1f">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:12px;padding:28px">
<p style="margin:0 0 20px;font-size:13px;color:#6e6e73">${escapeHtml(appName)}</p>
<h1 style="margin:0 0 12px;font-size:22px;line-height:1.25">You have a new message</h1>
<p style="margin:0 0 20px;font-size:16px;line-height:1.5">${CLIENT_CHAT_OWNER_NAME} replied in your private chat. Open it to read the message and write back.</p>
<p style="margin:0"><a href="${chatUrl}" style="display:inline-block;background:#18181b;color:#ffffff;text-decoration:none;border-radius:999px;padding:11px 18px;font-size:15px;font-weight:600">Open the chat</a></p>
<p style="margin:20px 0 0;font-size:12px;line-height:1.5;color:#6e6e73">This link is private to you. Please don't forward it.</p>
</div>
</body></html>`;

  return { subject, html };
}
