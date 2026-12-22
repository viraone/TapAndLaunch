import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailClientReplyOnce } from "./reply";

/** How many due replies one cron run sends; the next run, five minutes later, takes the rest. */
export const SCHEDULED_REPLY_BATCH = 20;

export interface ScheduledReplySummary {
  due: number;
  sent: number;
  failed: number;
}

/**
 * Sends owner replies whose `scheduled_for` time has passed (migration 0075). Each row is flipped from `scheduled`
 * to `sent` with one conditional update, so a cancelled reply or a second cron run sends nothing twice. The flip also
 * moves `created_at` to now, so the reply lands in the chat at the time it was really sent. The client is emailed
 * only after the flip, through the same once-per-window helper the live reply routes use.
 */
export async function runScheduledReplySender(
  admin: SupabaseClient<Database> = createAdminClient(),
  now: Date = new Date()
): Promise<ScheduledReplySummary> {
  const summary: ScheduledReplySummary = { due: 0, sent: 0, failed: 0 };
  const nowIso = now.toISOString();

  const { data: dueRows, error } = await admin
    .from("client_replies")
    .select("id, app_id, link_id")
    .eq("status", "scheduled")
    .lte("scheduled_for", nowIso)
    .order("scheduled_for", { ascending: true })
    .limit(SCHEDULED_REPLY_BATCH);
  if (error) {
    console.error("scheduled replies lookup failed:", error.message);
    return summary;
  }

  for (const row of dueRows ?? []) {
    summary.due += 1;

    const { data: flipped, error: flipError } = await admin
      .from("client_replies")
      .update({ status: "sent", created_at: nowIso })
      .eq("id", row.id)
      .eq("status", "scheduled")
      .select("id")
      .maybeSingle();
    if (flipError) {
      console.error("scheduled reply send failed:", flipError.message);
      summary.failed += 1;
      continue;
    }
    // Cancelled, or another run got there first: nothing to send.
    if (!flipped) continue;
    summary.sent += 1;

    const { data: link } = await admin
      .from("client_request_links")
      .select("id, token, client_email")
      .eq("id", row.link_id)
      .is("revoked_at", null)
      .maybeSingle();
    if (link) await emailClientReplyOnce(admin, row.app_id, link, row.id);
  }

  return summary;
}
