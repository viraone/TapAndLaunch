import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { ChangeEdit } from "./changes-types";
import { CLIENT_REQUEST_BUCKET, clientRequestAppIds, clientRequestsInboxPath, isClientChangesApp } from "./config";
import { notifyOwnerPhones } from "./owner-push";
import { emailClientReplyOnce } from "./reply";
import { getRootDomain } from "@/lib/tenant";
import { siteOrigin } from "@/lib/site";
import { PREVIEW_QUERY, signPreviewToken } from "@/lib/pwa/preview";

type Admin = SupabaseClient<Database>;

export const CHECK_MAX_ATTEMPTS = 3;
export const CHECK_QUEUE_LIMIT = 5;
export const SCREENSHOT_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export interface CheckJob {
  id: string;
  url: string;
  expect: string[];
  preview: boolean;
}

export function checkUrl(
  app: { slug: string; custom_domain: string | null; custom_domain_status: string | null },
  pagePath: string,
  preview: boolean,
  now = Date.now()
): string {
  const path = pagePath.replace(/^\/+/, "");
  const protocol = siteOrigin().startsWith("http://") ? "http:" : "https:";
  let origin = `${protocol}//${app.slug}.${getRootDomain()}`;
  if (!preview && app.custom_domain && app.custom_domain_status === "verified") {
    origin = `https://${app.custom_domain}`;
  }
  let url = `${origin}/${path}`;
  if (preview) url += `?${PREVIEW_QUERY}=${encodeURIComponent(signPreviewToken(app.slug, now))}`;
  return url;
}

export function checkPlan(edits: ChangeEdit[]): { pagePath: string; expect: string[] } {
  const blockEdit = edits.find((e) => e.key.startsWith("block:"));
  const pagePath = blockEdit ? blockEdit.pagePath : "";
  const expect = edits.filter((e) => e.key.startsWith("theme.") || e.pagePath === pagePath).map((e) => e.after);
  return { pagePath, expect };
}

export function doneMessage(edits: ChangeEdit[], preview: boolean): string {
  let msg: string;
  if (edits.length === 1) {
    const { short, after } = edits[0];
    msg = after.length <= 200 ? `Done! Your ${short} now says "${after}".` : `Done! I updated your ${short}.`;
  } else {
    msg = "Done! I made those changes.";
  }
  if (preview) msg += " It will show when your site goes live.";
  return msg;
}

export async function listChecks(admin: Admin, now = new Date()): Promise<CheckJob[]> {
  const ids = clientRequestAppIds().filter((id) => isClientChangesApp(id));
  if (ids.length === 0) return [];
  const { data: rows, error } = await admin
    .from("client_changes")
    .select("id, app_id, edits, preview")
    .eq("status", "applied")
    .in("app_id", ids)
    .order("applied_at", { ascending: true })
    .limit(CHECK_QUEUE_LIMIT);
  if (error) throw error;
  const jobs: CheckJob[] = [];
  for (const row of rows ?? []) {
    const { data: app } = await admin
      .from("apps")
      .select("slug, custom_domain, custom_domain_status")
      .eq("id", row.app_id)
      .maybeSingle();
    if (!app) continue;
    const plan = checkPlan(row.edits as ChangeEdit[]);
    jobs.push({
      id: row.id,
      url: checkUrl(app, plan.pagePath, row.preview, now.getTime()),
      expect: plan.expect,
      preview: row.preview,
    });
  }
  return jobs;
}

export async function recordCheck(
  admin: Admin,
  changeId: string,
  result: { found: boolean; screenshot: Uint8Array | null },
  now = new Date()
): Promise<{ ok: true; status: string } | { ok: false; status: 404 | 500; error: string }> {
  const { data: row } = await admin
    .from("client_changes")
    .select("id, app_id, request_id, edits, preview, check_attempts, status")
    .eq("id", changeId)
    .maybeSingle();
  if (!row || !isClientChangesApp(row.app_id) || row.status !== "applied") return { ok: false, status: 404, error: "Not found" };

  let path: string | null = null;
  if (result.screenshot) {
    path = `${row.app_id}/checks/${row.id}.jpg`;
    const { error: uploadError } = await admin.storage
      .from(CLIENT_REQUEST_BUCKET)
      .upload(path, result.screenshot, { contentType: "image/jpeg", upsert: true });
    if (uploadError) {
      console.error(uploadError.message);
      path = null;
    }
  }

  const url = clientRequestsInboxPath(row.app_id);
  const edits = row.edits as ChangeEdit[];

  if (result.found) {
    const { data: updated } = await admin
      .from("client_changes")
      .update({ status: "checked", checked_at: now.toISOString(), screenshot_path: path })
      .eq("id", row.id)
      .eq("status", "applied")
      .select("id");
    if (!updated || updated.length === 0) return { ok: false, status: 404, error: "Not found" };

    try {
      const { data: req } = await admin.from("client_requests").select("link_id").eq("id", row.request_id).maybeSingle();
      if (req?.link_id) {
        const { data: link } = await admin
          .from("client_request_links")
          .select("id, token, client_email")
          .eq("id", req.link_id)
          .is("revoked_at", null)
          .maybeSingle();
        if (link) {
          const { data: reply } = await admin
            .from("client_replies")
            .insert({ app_id: row.app_id, link_id: link.id, body: doneMessage(edits, row.preview), status: "sent" })
            .select("id")
            .single();
          if (reply) {
            await admin.from("client_changes").update({ done_reply_id: reply.id }).eq("id", row.id);
            await emailClientReplyOnce(admin, row.app_id, link, reply.id);
          }
        }
      }
    } catch (error) {
      console.error(error instanceof Error ? error.message : error);
    }

    await notifyOwnerPhones(admin, row.app_id, {
      title: row.preview ? "✅ Saved (not public yet)" : "✅ Live",
      body: edits.map((e) => e.after).join(" · ").slice(0, 120),
      url,
    });
    return { ok: true, status: "checked" };
  }

  const attempts = row.check_attempts + 1;
  if (attempts < CHECK_MAX_ATTEMPTS) {
    await admin.from("client_changes").update({ check_attempts: attempts }).eq("id", row.id).eq("status", "applied");
    return { ok: true, status: "applied" };
  }

  await admin
    .from("client_changes")
    .update({ status: "check_failed", check_attempts: attempts, checked_at: now.toISOString(), screenshot_path: path })
    .eq("id", row.id)
    .eq("status", "applied");
  await notifyOwnerPhones(admin, row.app_id, {
    title: "⚠️ Didn't update",
    body: "The new words aren't showing on the site.",
    url,
  });
  return { ok: true, status: "check_failed" };
}

export async function removeOldScreenshots(admin: Admin, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - SCREENSHOT_RETENTION_MS).toISOString();
  const { data: rows, error: selectError } = await admin
    .from("client_changes")
    .select("id, screenshot_path")
    .not("screenshot_path", "is", null)
    .lt("checked_at", cutoff)
    .limit(50);
  if (selectError) {
    console.error(selectError.message);
    return 0;
  }
  if (!rows || rows.length === 0) return 0;

  const paths = rows.map((r) => r.screenshot_path).filter((p): p is string => !!p);
  const { error: removeError } = await admin.storage.from(CLIENT_REQUEST_BUCKET).remove(paths);
  if (removeError) {
    console.error(removeError.message);
    return 0;
  }

  const ids = rows.map((r) => r.id);
  await admin.from("client_changes").update({ screenshot_path: null }).in("id", ids);
  return ids.length;
}
