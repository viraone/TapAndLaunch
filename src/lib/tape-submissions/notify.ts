import "server-only";
import { isEmailConfigured, sendEmailBatch } from "@/lib/notifications/email";
import { fromHeader } from "@/lib/notifications/email-content";
import { renderTapeSubmissionEmail, type TapeSubmissionEmailInput } from "./email";

/** Emails every address on the app's notify list. Never throws: the submission is already saved. */
export async function notifyTapeSubmission(to: string[], input: TapeSubmissionEmailInput): Promise<void> {
  try {
    if (to.length === 0) {
      console.warn("tape submission email skipped: no notify emails are set for this app");
      return;
    }
    if (!isEmailConfigured()) {
      console.warn("tape submission email skipped: Resend is not configured");
      return;
    }
    const { subject, html } = renderTapeSubmissionEmail(input);
    const result = await sendEmailBatch(
      fromHeader(input.appName, process.env.RESEND_FROM_EMAIL ?? ""),
      to.map((address) => ({ to: address, subject, html })),
    );
    if (result.failed > 0) console.error("tape submission email failed:", result.error ?? "unknown error");
  } catch (error) {
    console.error("tape submission email failed:", error instanceof Error ? error.message : error);
  }
}
