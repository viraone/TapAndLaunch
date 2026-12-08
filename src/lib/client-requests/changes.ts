import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, ThemeConfig } from "@/types/database";
import type { ChangeAction, ChangeEdit, ClientChangeStatus, EditTarget } from "./changes-types";
import {
  applyBlockEdit,
  applyThemeEdit,
  listEditTargets,
  parseBlockKey,
  parseSuggestion,
  readThemeValue,
  type TargetBlock,
  type TargetPage,
} from "./targets";

type Admin = SupabaseClient<Database>;

export interface AppSite {
  app: {
    id: string;
    name: string;
    slug: string;
    status: string;
    kind: string;
    theme: ThemeConfig;
    custom_domain: string | null;
    custom_domain_status: string | null;
  };
  pages: TargetPage[];
  blocks: TargetBlock[];
  targets: EditTarget[];
}

export async function loadAppSite(admin: Admin, appId: string): Promise<AppSite | null> {
  const { data: app, error: appError } = await admin
    .from("apps")
    .select("id, name, slug, status, kind, theme, custom_domain, custom_domain_status")
    .eq("id", appId)
    .maybeSingle();
  if (appError) throw appError;
  if (!app) return null;

  const { data: pages, error: pagesError } = await admin
    .from("pages")
    .select("id, path, name, is_home")
    .eq("app_id", appId)
    .order("position");
  if (pagesError) throw pagesError;

  const pageIds = (pages ?? []).map((p) => p.id);
  let blocks: TargetBlock[] = [];
  if (pageIds.length > 0) {
    const { data: blockRows, error: blocksError } = await admin
      .from("blocks")
      .select("id, page_id, type, config, position")
      .in("page_id", pageIds);
    if (blocksError) throw blocksError;
    blocks = (blockRows ?? []) as TargetBlock[];
  }

  const theme = (app.theme ?? {}) as ThemeConfig;
  const targets = app.kind === "code" ? [] : listEditTargets(theme, pages ?? [], blocks);

  return { app: { ...app, theme }, pages: (pages ?? []) as TargetPage[], blocks, targets };
}

export async function saveSuggestion(
  admin: Admin,
  appId: string,
  requestId: string,
  raw: unknown,
): Promise<{ status: ClientChangeStatus; edits: ChangeEdit[] } | null> {
  const site = await loadAppSite(admin, appId);
  if (!site) return null;

  const { needsCode, edits } = parseSuggestion(site.targets, raw);
  if (!needsCode && edits.length === 0) return null;

  const status: ClientChangeStatus = needsCode ? "needs_code" : "proposed";
  const { error } = await admin
    .from("client_changes")
    .insert({ app_id: appId, request_id: requestId, status, edits });
  if (error) {
    if (error.code === "23505") return null;
    throw error;
  }
  return { status, edits };
}

export type ActionOutcome = { ok: true } | { ok: false; status: 404 | 409 | 500; error: string };

function currentValue(site: AppSite, key: string): string | null {
  const blockKey = parseBlockKey(key);
  if (blockKey) {
    const block = site.blocks.find((b) => b.id === blockKey.blockId);
    if (!block) return null;
    const cfg = (block.config ?? {}) as Record<string, unknown>;
    const v = cfg[blockKey.field];
    return typeof v === "string" ? v : null;
  }
  return readThemeValue(site.app.theme, key);
}

function isStale(site: AppSite, edit: ChangeEdit, direction: "apply" | "undo"): boolean {
  const expected = direction === "apply" ? edit.before : edit.after;
  const current = currentValue(site, edit.key);
  if (current === null) return true;
  return current !== expected;
}

async function writeSite(admin: Admin, appId: string, site: AppSite, edits: ChangeEdit[], direction: "apply" | "undo"): Promise<boolean> {
  const blockEdits = new Map<string, ChangeEdit[]>();
  const themeEdits: ChangeEdit[] = [];
  for (const edit of edits) {
    const blockKey = parseBlockKey(edit.key);
    if (blockKey) {
      const list = blockEdits.get(blockKey.blockId) ?? [];
      list.push(edit);
      blockEdits.set(blockKey.blockId, list);
    } else {
      themeEdits.push(edit);
    }
  }

  for (const [blockId, list] of blockEdits) {
    const block = site.blocks.find((b) => b.id === blockId);
    if (!block) return false;
    let config = block.config;
    for (const edit of list) {
      const blockKey = parseBlockKey(edit.key);
      if (!blockKey) continue;
      const value = direction === "apply" ? edit.after : edit.before;
      config = applyBlockEdit(config, blockKey.field, value);
    }
    const { error } = await admin.from("blocks").update({ config: config as never }).eq("id", blockId);
    if (error) return false;
  }

  if (themeEdits.length > 0) {
    let theme = site.app.theme;
    for (const edit of themeEdits) {
      theme = applyThemeEdit(theme, edit, direction);
    }
    const { error } = await admin.from("apps").update({ theme }).eq("id", appId);
    if (error) return false;
  }

  return true;
}

export async function actOnChange(
  admin: Admin,
  appId: string,
  changeId: string,
  action: ChangeAction,
  now: Date = new Date(),
): Promise<ActionOutcome> {
  const { data: row, error: rowError } = await admin
    .from("client_changes")
    .select("id, request_id, status, edits")
    .eq("id", changeId)
    .eq("app_id", appId)
    .maybeSingle();
  if (rowError) throw rowError;
  if (!row) return { ok: false, status: 404, error: "Not found" };

  const status = row.status as ClientChangeStatus;
  const edits = (row.edits ?? []) as ChangeEdit[];

  async function conditionalUpdate(update: { status: ClientChangeStatus; check_attempts?: number; applied_at?: string; preview?: boolean }, fromStatus: ClientChangeStatus): Promise<ActionOutcome | null> {
    const { data: updated, error } = await admin
      .from("client_changes")
      .update(update)
      .eq("id", changeId)
      .eq("status", fromStatus)
      .select("id");
    if (error) throw error;
    if (!updated || updated.length === 0) return { ok: false, status: 409, error: "That was already handled." };
    return null;
  }

  if (action === "dismiss") {
    if (status !== "proposed" && status !== "needs_code") return { ok: false, status: 409, error: "That was already handled." };
    const conflict = await conditionalUpdate({ status: "dismissed" }, status);
    if (conflict) return conflict;
    return { ok: true };
  }

  if (action === "retry") {
    if (status !== "check_failed") return { ok: false, status: 409, error: "That was already handled." };
    const conflict = await conditionalUpdate({ status: "applied", check_attempts: 0 }, status);
    if (conflict) return conflict;
    return { ok: true };
  }

  if (action === "approve") {
    if (status !== "proposed") return { ok: false, status: 409, error: "That was already handled." };
    const site = await loadAppSite(admin, appId);
    if (!site) return { ok: false, status: 404, error: "Not found" };

    if (edits.some((e) => isStale(site, e, "apply"))) {
      await admin.from("client_changes").delete().eq("id", changeId);
      await admin.from("client_requests").update({ ai_noted_at: null }).eq("id", row.request_id);
      return { ok: false, status: 409, error: "The site was edited since this suggestion. A fresh one is coming." };
    }

    const claim = await conditionalUpdate(
      { status: "applied", applied_at: now.toISOString(), check_attempts: 0, preview: site.app.status !== "published" },
      status,
    );
    if (claim) return claim;

    const wrote = await writeSite(admin, appId, site, edits, "apply");
    if (!wrote) {
      await admin.from("client_changes").update({ status: "proposed" }).eq("id", changeId);
      return { ok: false, status: 500, error: "Couldn't save the change. Try again." };
    }
    return { ok: true };
  }

  if (action === "undo") {
    if (status !== "applied" && status !== "checked" && status !== "check_failed") {
      return { ok: false, status: 409, error: "That was already handled." };
    }
    const site = await loadAppSite(admin, appId);
    if (!site) return { ok: false, status: 404, error: "Not found" };

    if (edits.some((e) => isStale(site, e, "undo"))) {
      return { ok: false, status: 409, error: "The site was edited since, so Undo can't put the old words back safely." };
    }

    const wrote = await writeSite(admin, appId, site, edits, "undo");
    if (!wrote) return { ok: false, status: 500, error: "Couldn't save the change. Try again." };

    const conflict = await conditionalUpdate({ status: "undone" }, status);
    if (conflict) return conflict;
    return { ok: true };
  }

  return { ok: false, status: 409, error: "That was already handled." };
}
