import type { ThemeConfig } from "@/types/database";
import type { ChangeEdit, EditTarget } from "./changes-types";
import { TEXT_FIELDS } from "@/lib/ai/studio-edits";
import { isHeaderBannerActive } from "@/lib/pwa/header-banner";

export interface TargetPage { id: string; path: string; name: string; is_home: boolean }
export interface TargetBlock { id: string; page_id: string; type: string; config: unknown; position: number }
export const MAX_TARGETS = 60;
export const MAX_EDITS = 5;

const HERO_LABELS: Record<string, { label: string; short: string }> = {
  headline: { label: "Big banner headline", short: "banner" },
  eyebrow: { label: "Small line above the banner headline", short: "banner" },
  subtext: { label: "Text under the banner headline", short: "banner text" },
  button_label: { label: "Banner button", short: "banner button" },
};

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function blockFields(type: string): Record<string, number> {
  const base = TEXT_FIELDS[type];
  if (type === "hero") return { ...(base ?? {}), button_label: 40 };
  return base ?? {};
}

export function listEditTargets(theme: ThemeConfig, pages: TargetPage[], blocks: TargetBlock[], now: Date = new Date()): EditTarget[] {
  const home = pages.find((p) => p.is_home);
  const ordered = home ? [home, ...pages.filter((p) => !p.is_home)] : pages;
  const blockTargets: EditTarget[] = [];
  const typeCount = new Map<string, number>();

  for (const page of ordered) {
    const pageBlocks = blocks
      .filter((b) => b.page_id === page.id)
      .sort((a, b) => a.position - b.position);
    for (const block of pageBlocks) {
      const fields = blockFields(block.type);
      const cfg = (block.config ?? {}) as Record<string, unknown>;
      const countKey = `${page.id}:${block.type}`;
      let suffix = "";
      let counted = false;
      for (const [field, max] of Object.entries(fields)) {
        const raw = cfg[field];
        if (typeof raw !== "string" || !raw.trim()) continue;
        if (!counted) {
          const n = (typeCount.get(countKey) ?? 0) + 1;
          typeCount.set(countKey, n);
          suffix = n > 1 ? ` #${n}` : "";
          counted = true;
        }
        let label: string;
        let short: string;
        if (block.type === "hero" && HERO_LABELS[field]) {
          label = `${HERO_LABELS[field].label} (${page.name} page)`;
          short = HERO_LABELS[field].short;
        } else {
          const words = block.type.replace(/_/g, " ");
          label = `${capitalize(words)} ${field} (${page.name} page)`;
          short = `${words} ${field}`;
        }
        blockTargets.push({
          key: `block:${block.id}:${field}`,
          label: label + suffix,
          short,
          pagePath: page.is_home ? "" : page.path,
          current: raw,
          max,
        });
      }
    }
  }

  const themeTargets: EditTarget[] = [];
  const ann = theme.announcement;
  themeTargets.push({
    key: "theme.announcement.text",
    label: "Top bar message (every page)",
    short: "top bar",
    pagePath: "",
    current: ann?.enabled ? (ann.text ?? "") : "",
    max: 120,
  });
  if (theme.header_title?.trim()) {
    themeTargets.push({ key: "theme.header_title", label: "Header name (every page)", short: "header name", pagePath: "", current: theme.header_title, max: 60 });
  }
  if (theme.header_tagline?.trim()) {
    themeTargets.push({ key: "theme.header_tagline", label: "Header tagline (every page)", short: "tagline", pagePath: "", current: theme.header_tagline, max: 100 });
  }
  if (theme.footer?.text?.trim()) {
    themeTargets.push({ key: "theme.footer.text", label: "Footer line (every page)", short: "footer", pagePath: "", current: theme.footer.text, max: 160 });
  }
  if (isHeaderBannerActive(theme.header_banner, now)) {
    const hb = theme.header_banner!;
    const hbFields: [string, string, string, number][] = [
      ["title", "Header banner title", "banner", 60],
      ["sub", "Header banner subtitle", "banner", 100],
      ["label", "Header banner small label", "banner", 40],
      ["button", "Header banner button", "banner", 60],
    ];
    for (const [field, label, short, max] of hbFields) {
      const v = (hb as Record<string, unknown>)[field];
      if (typeof v === "string" && v.trim()) {
        themeTargets.push({ key: `theme.header_banner.${field}`, label: `${label} (every page)`, short, pagePath: "", current: v, max });
      }
    }
  }

  const room = MAX_TARGETS - themeTargets.length;
  return [...blockTargets.slice(0, Math.max(0, room)), ...themeTargets];
}

const BAD_CHARS = /[\u0000-\u0009\u000b-\u001f\u007f]/;

export function parseSuggestion(targets: EditTarget[], raw: unknown): { needsCode: boolean; edits: ChangeEdit[] } {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return { needsCode: false, edits: [] };
  const obj = raw as Record<string, unknown>;
  if (obj.needs_code === true) return { needsCode: true, edits: [] };
  const rawEdits = Array.isArray(obj.edits) ? obj.edits : [];
  const byKey = new Map(targets.map((t) => [t.key, t]));
  const seen = new Set<string>();
  const edits: ChangeEdit[] = [];
  for (const e of rawEdits) {
    if (edits.length >= MAX_EDITS) break;
    if (typeof e !== "object" || e === null) continue;
    const { key, value } = e as Record<string, unknown>;
    if (typeof key !== "string" || seen.has(key)) continue;
    const target = byKey.get(key);
    if (!target) continue;
    if (typeof value !== "string") continue;
    const trimmed = value.trim();
    if (!trimmed) continue;
    if (trimmed.length > target.max) continue;
    if (trimmed === target.current) continue;
    if (BAD_CHARS.test(trimmed)) continue;
    if (trimmed.includes("\n") && !key.endsWith(":body")) continue;
    seen.add(key);
    const edit: ChangeEdit = { key, label: target.label, short: target.short, pagePath: target.pagePath, before: target.current, after: trimmed };
    if (key === "theme.announcement.text") edit.wasEnabled = target.current !== "";
    edits.push(edit);
  }
  return { needsCode: false, edits };
}

export function parseBlockKey(key: string): { blockId: string; field: string } | null {
  const parts = key.split(":");
  if (parts.length !== 3) return null;
  const [prefix, blockId, field] = parts;
  if (prefix !== "block" || !blockId || !field) return null;
  return { blockId, field };
}

export function applyBlockEdit(config: unknown, field: string, value: string): Record<string, unknown> {
  return { ...(config as Record<string, unknown>), [field]: value };
}

export function readThemeValue(theme: ThemeConfig, key: string): string | null {
  if (key === "theme.announcement.text") {
    const ann = theme.announcement;
    return ann?.enabled ? (ann.text ?? "") : "";
  }
  if (key === "theme.header_title") return typeof theme.header_title === "string" ? theme.header_title : null;
  if (key === "theme.header_tagline") return typeof theme.header_tagline === "string" ? theme.header_tagline : null;
  if (key === "theme.footer.text") return typeof theme.footer?.text === "string" ? theme.footer.text : null;
  if (key.startsWith("theme.header_banner.")) {
    const field = key.slice("theme.header_banner.".length);
    const hb = theme.header_banner as Record<string, unknown> | undefined;
    const v = hb?.[field];
    return typeof v === "string" ? v : null;
  }
  return null;
}

export function applyThemeEdit(theme: ThemeConfig, edit: ChangeEdit, direction: "apply" | "undo"): ThemeConfig {
  const value = direction === "apply" ? edit.after : edit.before;
  if (edit.key === "theme.announcement.text") {
    const old = theme.announcement ?? { enabled: false, text: "" };
    if (direction === "apply") return { ...theme, announcement: { ...old, enabled: true, text: edit.after } };
    if (edit.wasEnabled === false) return { ...theme, announcement: { ...old, enabled: false } };
    return { ...theme, announcement: { ...old, enabled: true, text: edit.before } };
  }
  if (edit.key === "theme.header_title") return { ...theme, header_title: value };
  if (edit.key === "theme.header_tagline") return { ...theme, header_tagline: value };
  if (edit.key === "theme.footer.text") return { ...theme, footer: { ...theme.footer, text: value } };
  if (edit.key.startsWith("theme.header_banner.")) {
    const field = edit.key.slice("theme.header_banner.".length);
    return { ...theme, header_banner: { ...theme.header_banner, [field]: value } as ThemeConfig["header_banner"] };
  }
  return theme;
}
