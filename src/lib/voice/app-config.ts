import { createAdminClient } from "@/lib/supabase/admin";
import type { VoiceChatBlockConfig } from "@/types/database";

/** The app's first Voice chat block, or null when the app has none (which also keeps this route closed for it). */
export async function voiceConfigFor(appId: string): Promise<VoiceChatBlockConfig | null> {
  const admin = createAdminClient();
  const { data: pages } = await admin.from("pages").select("id").eq("app_id", appId);
  const pageIds = (pages ?? []).map((p) => p.id);
  if (pageIds.length === 0) return null;
  const { data: blocks } = await admin.from("blocks").select("config").in("page_id", pageIds).eq("type", "voice_chat").limit(1);
  const found = blocks?.[0];
  return found ? (found.config as VoiceChatBlockConfig) : null;
}
