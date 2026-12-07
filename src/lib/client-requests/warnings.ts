import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { isEmailConfigured, sendEmailBatch } from "@/lib/notifications/email";
import { escapeHtml, fromHeader } from "@/lib/notifications/email-content";
import { siteOrigin } from "@/lib/site";
import type { ClientRequestStatus, Database } from "@/types/database";
import { clientRequestAppIds, clientRequestsInboxPath } from "./config";
import { parseClientRequestFiles } from "./paths";

/** A submitted request older than this that still has no confirmed copy is a problem. */
export const CLIENT_FILES_STALE_MS = 24 * 60 * 60 * 1000;

/** The Free plan holds 1 GB; this leaves headroom before it fills and uploads start failing. */
export const CLIENT_FILES_WARNING_BYTES = 500 * 1024 * 1024;

/** Rows read per page when adding up what is still in storage. */
const BYTES_PAGE_SIZE = 1000;

/** At most this many stale requests are listed in one warning email. */
const STALE_EMAIL_LIMIT = 1000;

export interface ClientRequestWarningRow {
  status: ClientRequestStatus;
  submitted_at: string | null;
  archived_at: string | null;
  files: unknown;
}

/**
 * (a) A submitted request with at least one file, older than 24 hours, and still not archived: the Mac Studio is not
 * copying. A repeat of this check on the next day warns again, which is the point.
 */
export function isStaleClientRequest(row: ClientRequestWarningRow, now: Date): boolean {
  if (row.status !== "new" && row.status !== "done") return false;
  if (!row.submitted_at || row.archived_at) return false;
  if (parseClientRequestFiles(row.files).length === 0) return false;
  const submitted = Date.parse(row.submitted_at);
  return Number.isFinite(submitted) && submitted < now.getTime() - CLIENT_FILES_STALE_MS;
}

/** (b) The bytes still in the bucket, from the sizes recorded when each request was submitted. */
export function remainingClientFileBytes(rows: Array<{ files_removed_at: string | null; files: unknown }>): number {
  let total = 0;
  for (const row of rows) {
    if (row.files_removed_at) continue;
    for (const file of parseClientRequestFiles(row.files)) total += file.size;
  }
  return total;
}

/** `842 MB`, `1.2 GB`: enough for a warning email, not a storage report. */
export function formatClientBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  return `${Math.round(bytes / (1024 ** 2))} MB`;
}

function oneLine(value: string): string {
  return value.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
}

function shortDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "recently" : date.toISOString().slice(0, 10);
}

function warningHtml(input: { appName: string; heading: string; paragraphs: string[]; inboxUrl: string }): string {
  const body = input.paragraphs
    .map((paragraph) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.5">${paragraph}</p>`)
    .join("");
  const inboxUrl = escapeHtml(input.inboxUrl);
  const appName = escapeHtml(input.appName);

  return `<!doctype html><html><body style="margin:0;background:#f5f5f7;padding:24px 12px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#1d1d1f">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:12px;padding:28px">
<p style="margin:0 0 20px;font-size:13px;color:#6e6e73">${appName}</p>
<h1 style="margin:0 0 12px;font-size:22px;line-height:1.25">${escapeHtml(input.heading)}</h1>
${body}
<p style="margin:0"><a href="${inboxUrl}" style="display:inline-block;background:#18181b;color:#ffffff;text-decoration:none;border-radius:999px;padding:11px 18px;font-size:15px;font-weight:600">Open the requests inbox</a></p>
</div>
</body></html>`;
}

export interface StaleArchiveRequest {
  clientName: string;
  submittedAt: string;
  fileCount: number;
}

/** "The Mac Studio is not copying": a request is old enough that it should have been copied and confirmed by now. */
export function renderStaleArchiveEmail(input: {
  appName: string;
  inboxUrl: string;
  requests: StaleArchiveRequest[];
}): { subject: string; html: string } {
  const appName = oneLine(input.appName) || "your app";
  const subject = `Client files for ${appName} are not being copied`;
  const items = input.requests
    .map((request) => {
      const name = escapeHtml(oneLine(request.clientName) || "A client");
      const files = request.fileCount === 1 ? "1 file" : `${request.fileCount} files`;
      return `<li style="margin:0 0 6px">${name} — ${files}, sent ${escapeHtml(shortDate(request.submittedAt))}</li>`;
    })
    .join("");

  return {
    subject,
    html: warningHtml({
      appName,
      heading: "The Mac Studio is not copying client files",
      paragraphs: [
        `These requests have been waiting more than 24 hours for a confirmed copy:`,
        `<ul style="margin:0 0 16px;padding-left:20px;font-size:15px;line-height:1.5">${items}</ul>`,
        `Check that the archive job is running on the Mac Studio. Until it confirms a copy, the files stay in Supabase.`,
      ],
      inboxUrl: input.inboxUrl,
    }),
  };
}

/** The storage warning: the Free plan is filling up faster than the seven-day cleanup empties it. */
export function renderStorageSizeEmail(input: {
  appName: string;
  inboxUrl: string;
  totalBytes: number;
}): { subject: string; html: string } {
  const appName = oneLine(input.appName) || "your app";
  const total = formatClientBytes(input.totalBytes);
  return {
    subject: "Client files in Supabase are over 500 MB",
    html: warningHtml({
      appName,
      heading: "Client files in Supabase are piling up",
      paragraphs: [
        `Client files still in Supabase add up to about <strong>${escapeHtml(total)}</strong>, over the 500 MB warning line. The Free plan holds 1 GB.`,
        `Files are removed only after the Mac Studio confirms a copy, and then seven days later. If this keeps growing, check that the archive job is running.`,
      ],
      inboxUrl: input.inboxUrl,
    }),
  };
}

async function sendWarning(input: {
  to: string;
  appName: string;
  subject: string;
  html: string;
  label: string;
}): Promise<boolean> {
  if (!isEmailConfigured()) {
    console.warn(`client files warning (${input.label}) skipped: Resend is not configured`);
    return false;
  }
  try {
    const result = await sendEmailBatch(fromHeader(input.appName, process.env.RESEND_FROM_EMAIL ?? ""), [
      { to: input.to, subject: input.subject, html: input.html },
    ]);
    if (result.failed > 0) {
      console.error(`client files warning (${input.label}) could not be sent:`, result.error ?? "unknown error");
      return false;
    }
    return true;
  } catch (error) {
    console.error(
      `client files warning (${input.label}) could not be sent:`,
      error instanceof Error ? error.message : error
    );
    return false;
  }
}

export interface ClientFilesCheckResult {
  staleRequests: number;
  remainingBytes: number;
  staleEmails: number;
  sizeEmails: number;
}

/**
 * The daily check behind `/api/cron/client-files-check`. It emails each affected app's live link when a request is
 * stale or when the bucket total is over the warning line, and does nothing otherwise. A send failure is logged and
 * counted, never thrown; a database lookup failure is thrown for the route to report.
 */
export async function runClientFilesCheck(
  admin: SupabaseClient<Database> = createAdminClient(),
  now: Date = new Date()
): Promise<ClientFilesCheckResult> {
  const result: ClientFilesCheckResult = { staleRequests: 0, remainingBytes: 0, staleEmails: 0, sizeEmails: 0 };

  const appIds = clientRequestAppIds();
  if (appIds.length === 0) return result;

  const [linksResult, appsResult] = await Promise.all([
    admin
      .from("client_request_links")
      .select("id, app_id, notify_email")
      .in("app_id", appIds)
      .is("revoked_at", null),
    admin.from("apps").select("id, name").in("id", appIds).is("deleted_at", null),
  ]);
  if (linksResult.error) throw new Error(`client request links lookup failed: ${linksResult.error.message}`);
  if (appsResult.error) throw new Error(`apps lookup failed: ${appsResult.error.message}`);

  const liveLinkByApp = new Map((linksResult.data ?? []).map((link) => [link.app_id, link]));
  const appNameById = new Map((appsResult.data ?? []).map((app) => [app.id, app.name]));

  const staleCutoff = new Date(now.getTime() - CLIENT_FILES_STALE_MS).toISOString();
  const { data: staleRows, error: staleError } = await admin
    .from("client_requests")
    .select("id, app_id, link_id, status, submitted_at, archived_at, files")
    .in("app_id", appIds)
    .in("status", ["new", "done"])
    .is("archived_at", null)
    .lt("submitted_at", staleCutoff)
    .limit(STALE_EMAIL_LIMIT);
  if (staleError) throw new Error(`stale client request lookup failed: ${staleError.message}`);

  const staleRowsByApp = new Map<string, Array<{ linkId: string; submittedAt: string; fileCount: number }>>();
  for (const row of staleRows ?? []) {
    if (!isStaleClientRequest(row, now)) continue;
    const group = staleRowsByApp.get(row.app_id) ?? [];
    group.push({
      linkId: row.link_id,
      submittedAt: row.submitted_at ?? "",
      fileCount: parseClientRequestFiles(row.files).length,
    });
    staleRowsByApp.set(row.app_id, group);
    result.staleRequests += 1;
  }

  if (staleRowsByApp.size > 0) {
    const linkIds = [...new Set([...staleRowsByApp.values()].flatMap((group) => group.map((row) => row.linkId)))];
    const { data: clientLinks, error: clientLinkError } = await admin
      .from("client_request_links")
      .select("id, client_name")
      .in("id", linkIds);
    if (clientLinkError) throw new Error(`client request link lookup failed: ${clientLinkError.message}`);
    const clientNameById = new Map((clientLinks ?? []).map((link) => [link.id, link.client_name]));

    for (const [appId, group] of staleRowsByApp) {
      const liveLink = liveLinkByApp.get(appId);
      if (!liveLink) {
        console.warn("client files warning skipped: this app has no live client request link");
        continue;
      }
      const appName = appNameById.get(appId) ?? "your app";
      const { subject, html } = renderStaleArchiveEmail({
        appName,
        inboxUrl: `${siteOrigin()}${clientRequestsInboxPath(appId)}`,
        requests: group.map((row) => ({
          clientName: clientNameById.get(row.linkId) ?? "A client",
          submittedAt: row.submittedAt,
          fileCount: row.fileCount,
        })),
      });
      if (await sendWarning({ to: liveLink.notify_email, appName, subject, html, label: "stale request" })) {
        result.staleEmails += 1;
      }
    }
  }

  result.remainingBytes = await sumRemainingBytes(admin, appIds);
  if (result.remainingBytes > CLIENT_FILES_WARNING_BYTES) {
    const warned = new Set<string>();
    for (const link of linksResult.data ?? []) {
      if (warned.has(link.notify_email)) continue;
      warned.add(link.notify_email);
      const appId = link.app_id;
      const appName = appNameById.get(appId) ?? "your app";
      const { subject, html } = renderStorageSizeEmail({
        appName,
        inboxUrl: `${siteOrigin()}${clientRequestsInboxPath(appId)}`,
        totalBytes: result.remainingBytes,
      });
      if (await sendWarning({ to: link.notify_email, appName, subject, html, label: "storage size" })) {
        result.sizeEmails += 1;
      }
    }
  }

  return result;
}

/** Pages through the rows whose files are still in storage and adds up the recorded sizes. */
async function sumRemainingBytes(admin: SupabaseClient<Database>, appIds: string[]): Promise<number> {
  let total = 0;
  for (let from = 0; ; from += BYTES_PAGE_SIZE) {
    const { data, error } = await admin
      .from("client_requests")
      .select("files, files_removed_at")
      .in("app_id", appIds)
      .is("files_removed_at", null)
      .order("id", { ascending: true })
      .range(from, from + BYTES_PAGE_SIZE - 1);
    if (error) throw new Error(`client request storage total failed: ${error.message}`);

    const rows = data ?? [];
    total += remainingClientFileBytes(rows);
    if (rows.length < BYTES_PAGE_SIZE) return total;
  }
}
