import { describe, expect, it } from "vitest";
import { seenCookieName, seenCookie, parseSeen } from "./seen";

describe("seenCookieName", () => {
  it("returns chat_seen_ prefixed with appId", () => {
    expect(seenCookieName("a1")).toBe("chat_seen_a1");
  });
});

describe("seenCookie", () => {
  it("builds the full cookie string", () => {
    expect(seenCookie("a1", "2026-12-22T16:17:00.000Z")).toBe(
      "chat_seen_a1=2026-12-22T16%3A17%3A00.000Z; path=/dashboard; max-age=31536000; samesite=lax"
    );
  });
});

describe("parseSeen", () => {
  it("decodes a valid encoded ISO string", () => {
    expect(parseSeen("2026-12-22T16%3A17%3A00.000Z")).toBe(
      "2026-12-22T16:17:00.000Z"
    );
  });

  it("returns null for undefined", () => {
    expect(parseSeen(undefined)).toBeNull();
  });

  it("returns null for empty string", () => {
    expect(parseSeen("")).toBeNull();
  });

  it("returns null for non-date string", () => {
    expect(parseSeen("nope")).toBeNull();
  });

  it("returns null for malformed percent encoding", () => {
    expect(parseSeen("%")).toBeNull();
  });
});
