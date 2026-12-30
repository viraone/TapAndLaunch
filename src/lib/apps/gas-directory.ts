import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/**
 * Which of these apps have a `gas_directory` block on one of their pages.
 * The dashboard only offers "Gas stations" to an app that actually uses the block, so an app
 * without one (StageTime has no stations to manage) gets no card and no menu entry.
 * Two small lookups, the same shape as getChecklists: the apps' pages, then the blocks on them.
 * (RLS limits both to the signed-in customer's organization.)
 */
export async function appsWithGasDirectory(supabase: SupabaseClient<Database>, appIds: string[]): Promise<Set<string>> {
  const result = new Set<string>();
  if (!appIds.length) return result;

  const { data: pages } = await supabase.from("pages").select("id, app_id").in("app_id", appIds);
  const appByPage = new Map((pages ?? []).map((p) => [p.id, p.app_id]));
  if (!appByPage.size) return result;

  const { data: blocks } = await supabase
    .from("blocks")
    .select("page_id")
    .eq("type", "gas_directory")
    .in("page_id", [...appByPage.keys()])
    .limit(5000);
  for (const b of blocks ?? []) {
    const appId = appByPage.get(b.page_id);
    if (appId) result.add(appId);
  }
  return result;
}
