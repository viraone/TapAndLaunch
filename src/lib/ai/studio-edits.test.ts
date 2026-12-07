import { describe, expect, it } from "vitest";
import { isStudioChatApp, applyEdits, buildStudioContext, fingerprint, type StudioEdit } from "./studio-edits";
import type { Draft } from "@/lib/ai/builder-ops";
import type { BlockConfig, ThemeConfig } from "@/types/database";

function makeDraft(): Draft {
  return {
    pages: [
      {
        id: "p1",
        name: "Home",
        path: "home",
        isHome: true,
        blocks: [
          { type: "hero", config: { image_url: "https://example.com/hero.jpg", headline: "Hello" } as BlockConfig, min_tier: null },
          { type: "image", config: { src: "https://example.com/img.jpg", alt: "An image" } as BlockConfig, min_tier: null },
          { type: "button", config: { label: "Click", url: "https://example.com/link" } as BlockConfig, min_tier: null },
        ],
      },
    ],
    theme: {
      announcement: { enabled: true, text: "Hi", url: "https://example.com" },
    } as ThemeConfig,
  };
}

describe("isStudioChatApp", () => {
  it("matches exact id", () => {
    expect(isStudioChatApp("app1", "app1,app2")).toBe(true);
  });
  it("trims spaces", () => {
    expect(isStudioChatApp("app2", "app1, app2")).toBe(true);
  });
  it("no match", () => {
    expect(isStudioChatApp("app3", "app1,app2")).toBe(false);
  });
  it("undefined list", () => {
    expect(isStudioChatApp("app1", undefined)).toBe(false);
  });
  it("empty id", () => {
    expect(isStudioChatApp("", "app1")).toBe(false);
  });
});

describe("applyEdits", () => {
  it("set headline keeps image_url and does not mutate input", () => {
    const start = makeDraft();
    const edits: StudioEdit[] = [{ op: "set", page: "home", index: 0, fields: { headline: "New Headline" } }];
    const { draft, changes, skipped } = applyEdits(start, edits);
    expect(skipped).toHaveLength(0);
    expect(changes).toHaveLength(1);
    expect(changes[0].after).toBe("New Headline");
    const cfg = draft.pages[0].blocks[0].config as Record<string, unknown>;
    expect(cfg.image_url).toBe("https://example.com/hero.jpg");
    expect(cfg.headline).toBe("New Headline");
    // Input not mutated
    const startCfg = start.pages[0].blocks[0].config as Record<string, unknown>;
    expect(startCfg.headline).toBe("Hello");
  });

  it("set of key url on button is skipped and url unchanged", () => {
    const start = makeDraft();
    const edits: StudioEdit[] = [{ op: "set", page: "home", index: 2, fields: { url: "https://evil.com" } }];
    const { draft, skipped } = applyEdits(start, edits);
    expect(skipped.length).toBeGreaterThan(0);
    const cfg = draft.pages[0].blocks[2].config as Record<string, unknown>;
    expect(cfg.url).toBe("https://example.com/link");
  });

  it("use_photo on image block sets src", () => {
    const start = makeDraft();
    const edits: StudioEdit[] = [{ op: "use_photo", page: "home", index: 1 }];
    const { draft, changes } = applyEdits(start, edits, "https://new.com/photo.jpg");
    expect(changes).toHaveLength(1);
    const cfg = draft.pages[0].blocks[1].config as Record<string, unknown>;
    expect(cfg.src).toBe("https://new.com/photo.jpg");
  });

  it("use_photo without photoUrl is skipped", () => {
    const start = makeDraft();
    const edits: StudioEdit[] = [{ op: "use_photo", page: "home", index: 1 }];
    const { skipped } = applyEdits(start, edits, undefined);
    expect(skipped.length).toBeGreaterThan(0);
  });

  it("announcement keeps its url", () => {
    const start = makeDraft();
    const edits: StudioEdit[] = [{ op: "announcement", text: "New Text" }];
    const { draft } = applyEdits(start, edits);
    expect(draft.theme.announcement?.text).toBe("New Text");
    expect(draft.theme.announcement?.url).toBe("https://example.com");
  });

  it("unknown page is skipped", () => {
    const start = makeDraft();
    const edits: StudioEdit[] = [{ op: "set", page: "missing", index: 0, fields: { headline: "X" } }];
    const { skipped } = applyEdits(start, edits);
    expect(skipped.length).toBeGreaterThan(0);
  });
});

describe("buildStudioContext", () => {
  it("does not contain https://", () => {
    const draft = makeDraft();
    const ctx = buildStudioContext(draft);
    expect(ctx).not.toContain("https://");
  });
});

describe("fingerprint", () => {
  it("changes after an edit and is equal for a structuredClone", () => {
    const start = makeDraft();
    const clone = structuredClone(start);
    expect(fingerprint(start)).toBe(fingerprint(clone));

    const edits: StudioEdit[] = [{ op: "set", page: "home", index: 0, fields: { headline: "Changed" } }];
    const { draft } = applyEdits(start, edits);
    expect(fingerprint(draft)).not.toBe(fingerprint(start));
  });
});
