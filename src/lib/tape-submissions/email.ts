import { escapeHtml } from "@/lib/notifications/email-content";
import { TAPE_ROLE_LABELS, type TapeSubmissionFields } from "./validation";

export interface TapeSubmissionEmailInput extends TapeSubmissionFields {
  appName: string;
  /** A long-lived signed link to the headshot, or null when it could not be made. */
  headshotUrl: string | null;
}

export function renderTapeSubmissionEmail(input: TapeSubmissionEmailInput): { subject: string; html: string } {
  const handle = input.instagram.replace(/^@/, "");
  const rows: Array<[string, string]> = [
    ["Submitting to", escapeHtml(TAPE_ROLE_LABELS[input.role])],
    ["Full name", escapeHtml(input.fullName)],
    ["Stage name", escapeHtml(input.stageName)],
    ["Email", `<a href="mailto:${escapeHtml(input.email)}">${escapeHtml(input.email)}</a>`],
    ["Instagram", `<a href="https://instagram.com/${escapeHtml(handle)}">${escapeHtml(input.instagram)}</a>`],
    ["Based in", escapeHtml(input.city || "Not given")],
    ["Tape", `<a href="${escapeHtml(input.tapeUrl)}">${escapeHtml(input.tapeUrl)}</a>`],
    ["Credits or bio", escapeHtml(input.bio || "Not given").replace(/\n/g, "<br>")],
  ];
  const table = rows
    .map(
      ([label, value]) =>
        `<tr><td style="padding:6px 12px 6px 0;color:#666;vertical-align:top;white-space:nowrap">${label}</td><td style="padding:6px 0">${value}</td></tr>`,
    )
    .join("");
  const headshot = input.headshotUrl
    ? `<p style="margin:16px 0 8px"><a href="${escapeHtml(input.headshotUrl)}">Open the headshot</a> (the link works for 1 year)</p><img src="${escapeHtml(input.headshotUrl)}" alt="Headshot" width="240" style="max-width:240px;height:auto;border-radius:8px">`
    : `<p style="margin:16px 0 8px;color:#666">The headshot could not be linked. It is saved with the submission.</p>`;
  return {
    subject: `Submission tape for ${input.fullName}`,
    html: `<div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;font-size:15px;color:#111;line-height:1.5"><h2 style="margin:0 0 4px;font-size:18px">New tape for ${escapeHtml(input.appName)}</h2><p style="margin:0 0 12px;color:#666">They confirmed the tape is 5 minutes or longer, clear, and has no subtitles.</p><table style="border-collapse:collapse">${table}</table>${headshot}</div>`,
  };
}
