/** One owner reply waiting to be sent, as the dashboard shows it. Client-safe: types only. */
export interface ScheduledReplyView {
  id: string;
  body: string;
  /** UTC ISO time the cron will send it at. */
  scheduledFor: string;
  fileCount: number;
}
