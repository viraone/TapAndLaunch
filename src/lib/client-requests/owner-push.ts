import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { isPushConfigured, sendPush, type PushPayload } from "@/lib/notifications/push";
import { isEditorRole } from "@/lib/org";
import { isClientChangesApp } from "./config";

type Admin = SupabaseClient<Database>;

export function parseSubscription(raw: unknown): { endpoint: string; p256dh: string; auth: string } | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const endpoint = obj.endpoint;
  if (typeof endpoint !== "string" || !endpoint.startsWith("https://") || endpoint.length > 1000) return null;
  const keys = obj.keys;
  if (!keys || typeof keys !== "object") return null;
  const k = keys as Record<string, unknown>;
  const p256dh = k.p256dh;
  const auth = k.auth;
  if (typeof p256dh !== "string" || p256dh.length === 0 || p256dh.length > 300) return null;
  if (typeof auth !== "string" || auth.length === 0 || auth.length > 100) return null;
  return { endpoint, p256dh, auth };
}

export async function saveOwnerSubscription(
  admin: Admin,
  appId: string,
  userId: string,
  sub: { endpoint: string; p256dh: string; auth: string }
): Promise<boolean> {
  const { error } = await admin
    .from("owner_push_subscriptions")
    .upsert({ app_id: appId, user_id: userId, ...sub }, { onConflict: "app_id,endpoint" });
  if (error) {
    console.error(error.message);
    return false;
  }
  return true;
}

export async function removeOwnerSubscription(admin: Admin, appId: string, userId: string, endpoint: string): Promise<void> {
  await admin
    .from("owner_push_subscriptions")
    .delete()
    .eq("app_id", appId)
    .eq("user_id", userId)
    .eq("endpoint", endpoint);
}

export async function notifyOwnerPhones(admin: Admin, appId: string, payload: PushPayload): Promise<void> {
  if (!isClientChangesApp(appId)) return;
  try {
    if (!isPushConfigured()) return;

    const { data: subs, error: subsError } = await admin
      .from("owner_push_subscriptions")
      .select("id, user_id, endpoint, p256dh, auth")
      .eq("app_id", appId);
    if (subsError || !subs || subs.length === 0) return;

    const userIds = subs.map((s) => s.user_id);
    const { data: app, error: appError } = await admin
      .from("apps")
      .select("organization_id")
      .eq("id", appId)
      .maybeSingle();
    if (appError || !app) return;

    const { data: memberships, error: memError } = await admin
      .from("memberships")
      .select("user_id, role")
      .eq("organization_id", app.organization_id)
      .in("user_id", userIds);
    if (memError || !memberships) return;

    const editorUserIds = new Set(memberships.filter((m) => isEditorRole(m.role)).map((m) => m.user_id));

    for (const sub of subs) {
      if (!editorUserIds.has(sub.user_id)) continue;
      const result = await sendPush({ endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth }, payload);
      if (!result.ok && result.stale) {
        await admin.from("owner_push_subscriptions").delete().eq("id", sub.id);
      } else if (!result.ok) {
        console.error(result.error);
      }
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Unknown error");
  }
}
