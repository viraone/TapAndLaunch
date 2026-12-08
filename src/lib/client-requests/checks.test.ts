import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./owner-push", () => ({ notifyOwnerPhones: vi.fn() }));
vi.mock("./reply", () => ({ emailClientReplyOnce: vi.fn() }));

import { checkPlan, checkUrl, doneMessage } from "./checks";
import type { ChangeEdit } from "./changes-types";

const app = { slug: "gym", custom_domain: "gym.example", custom_domain_status: "verified" };

function edit(key: string, short: string, after: string, pagePath: string): ChangeEdit {
  return { key, short, after, pagePath, label: short, before: "" };
}

describe("checkUrl", () => {
  it("uses public subdomain for pagePath", () => {
    process.env.NEXT_PUBLIC_ROOT_DOMAIN = "tapandlaunch.com";
    process.env.PREVIEW_SECRET = "test-secret";
    expect(checkUrl({ ...app, custom_domain: null, custom_domain_status: null }, "/about", false)).toBe("https://gym.tapandlaunch.com/about");
  });

  it("uses verified custom domain when not preview", () => {
    process.env.NEXT_PUBLIC_ROOT_DOMAIN = "tapandlaunch.com";
    process.env.PREVIEW_SECRET = "test-secret";
    expect(checkUrl(app, "about", false)).toBe("https://gym.example/about");
  });

  it("preview ignores custom domain and contains tl_preview=", () => {
    process.env.NEXT_PUBLIC_ROOT_DOMAIN = "tapandlaunch.com";
    process.env.PREVIEW_SECRET = "test-secret";
    const url = checkUrl(app, "about", true);
    expect(url).not.toContain("gym.example");
    expect(url).toContain("tl_preview=");
  });
});

describe("checkPlan", () => {
  it("keeps theme edits plus edits on the first block edit's page only", () => {
    const edits: ChangeEdit[] = [
      edit("theme.color", "color", "red", ""),
      edit("block:1", "title", "Hello", "/home"),
      edit("block:2", "text", "World", "/home"),
      edit("block:3", "other", "Skip", "/other"),
    ];
    expect(checkPlan(edits)).toEqual({ pagePath: "/home", expect: ["red", "Hello", "World"] });
  });
});

describe("doneMessage", () => {
  it("single short edit", () => {
    expect(doneMessage([edit("k", "title", "Hi", "")], false)).toBe('Done! Your title now says "Hi".');
  });

  it("long edit", () => {
    const after = "x".repeat(201);
    expect(doneMessage([edit("k", "title", after, "")], false)).toBe("Done! I updated your title.");
  });

  it("several edits", () => {
    expect(doneMessage([edit("a", "a", "1", ""), edit("b", "b", "2", "")], false)).toBe("Done! I made those changes.");
  });

  it("preview sentence", () => {
    expect(doneMessage([edit("k", "title", "Hi", "")], true)).toBe('Done! Your title now says "Hi". It will show when your site goes live.');
  });
});
