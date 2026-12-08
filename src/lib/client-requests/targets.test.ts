import { describe, expect, it } from "vitest";
import type { ThemeConfig } from "@/types/database";
import { applyThemeEdit, listEditTargets, parseBlockKey, parseSuggestion } from "./targets";
import type { ChangeEdit, EditTarget } from "./changes-types";

const home = { id: "p1", path: "/", name: "Home", is_home: true };
const about = { id: "p2", path: "/about", name: "About", is_home: false };
const hero = (id: string, pageId: string, pos: number) => ({
  id, page_id: pageId, type: "hero", position: pos,
  config: { eyebrow: "e", headline: "h", subtext: "s" },
});

describe("listEditTargets", () => {
  it("one hero block with three fields has no suffix", () => {
    const t = listEditTargets({} as ThemeConfig, [home], [hero("b1", "p1", 0)]);
    expect(t.filter((x) => x.key.startsWith("block:b1")).every((x) => !x.label.includes("#"))).toBe(true);
  });
  it("second hero block on same page gets #2 on all labels", () => {
    const t = listEditTargets({} as ThemeConfig, [home], [hero("b1", "p1", 0), hero("b2", "p1", 1)]);
    const b2 = t.filter((x) => x.key.startsWith("block:b2"));
    expect(b2.length).toBe(3);
    expect(b2.every((x) => x.label.endsWith(" #2"))).toBe(true);
  });
  it("home page targets come first with empty pagePath", () => {
    const t = listEditTargets({} as ThemeConfig, [about, home], [hero("b1", "p1", 0), hero("b2", "p2", 0)]);
    expect(t[0].pagePath).toBe("");
    expect(t.find((x) => x.key.startsWith("block:b2"))!.pagePath).toBe("/about");
  });
  it("empty strings are skipped", () => {
    const t = listEditTargets({} as ThemeConfig, [home], [{ id: "b1", page_id: "p1", type: "hero", position: 0, config: { headline: "  " } }]);
    expect(t.filter((x) => x.key.startsWith("block:b1")).length).toBe(0);
  });
  it("announcement disabled gives current empty, enabled gives text", () => {
    const off = listEditTargets({ announcement: { enabled: false, text: "x" } } as ThemeConfig, [], []);
    const on = listEditTargets({ announcement: { enabled: true, text: "hi" } } as ThemeConfig, [], []);
    expect(off.find((x) => x.key === "theme.announcement.text")!.current).toBe("");
    expect(on.find((x) => x.key === "theme.announcement.text")!.current).toBe("hi");
  });
});

describe("parseSuggestion", () => {
  const targets: EditTarget[] = [{ key: "block:b1:headline", label: "L", short: "s", pagePath: "", current: "old", max: 10 }];
  it("rejects unknown key", () => expect(parseSuggestion(targets, { edits: [{ key: "nope", value: "x" }] }).edits).toHaveLength(0));
  it("rejects too-long value", () => expect(parseSuggestion(targets, { edits: [{ key: "block:b1:headline", value: "aaaaaaaaaaaa" }] }).edits).toHaveLength(0));
  it("rejects unchanged value", () => expect(parseSuggestion(targets, { edits: [{ key: "block:b1:headline", value: "old" }] }).edits).toHaveLength(0));
  it("rejects newline in headline", () => expect(parseSuggestion(targets, { edits: [{ key: "block:b1:headline", value: "a\nb" }] }).edits).toHaveLength(0));
  it("accepts valid edit with before/after", () => {
    const r = parseSuggestion(targets, { edits: [{ key: "block:b1:headline", value: "new" }] });
    expect(r.edits[0].before).toBe("old");
    expect(r.edits[0].after).toBe("new");
  });
  it("needs_code true gives needsCode and no edits", () => {
    const r = parseSuggestion(targets, { needs_code: true });
    expect(r.needsCode).toBe(true);
    expect(r.edits).toHaveLength(0);
  });
});

describe("applyThemeEdit", () => {
  const edit: ChangeEdit = { key: "theme.announcement.text", label: "L", short: "s", pagePath: "", before: "", after: "new", wasEnabled: false };
  it("apply then undo round-trips when was off", () => {
    const theme = { announcement: { enabled: false, text: "" } } as ThemeConfig;
    const applied = applyThemeEdit(theme, edit, "apply");
    const undone = applyThemeEdit(applied, edit, "undo");
    expect(undone.announcement?.enabled).toBe(false);
    expect(theme.announcement?.enabled).toBe(false);
  });
  it("apply then undo round-trips when was on", () => {
    const edit2: ChangeEdit = { ...edit, before: "old", wasEnabled: true };
    const theme = { announcement: { enabled: true, text: "old" } } as ThemeConfig;
    const undone = applyThemeEdit(applyThemeEdit(theme, edit2, "apply"), edit2, "undo");
    expect(undone.announcement?.text).toBe("old");
    expect(theme.announcement?.text).toBe("old");
  });
});

describe("parseBlockKey", () => {
  it("rejects block:abc", () => expect(parseBlockKey("block:abc")).toBeNull());
});
