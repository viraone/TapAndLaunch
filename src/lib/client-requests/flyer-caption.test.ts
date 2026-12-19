import { describe, it, expect } from "vitest";
import {
  cleanCaptionForAndroid,
  formatBlankLineCaption,
  isValidShowDate,
  isFlyerImageFile,
  selectNearbyClientCaption,
  type CaptionCandidateMessage,
} from "./flyer-caption";

describe("cleanCaptionForAndroid", () => {
  it("strips emojis and counts removedCount", () => {
    const result = cleanCaptionForAndroid("Hello \u{1F600} World");
    expect(result.text).toBe("Hello World");
    expect(result.removedCount).toBe(1);
  });

  it("converts curly quotes, en/em dashes, ellipsis, nbsp, bullet to ASCII", () => {
    const input = "\u201CHello\u201D \u2013 \u2014 \u2026 \u00A0 \u2022";
    const result = cleanCaptionForAndroid(input);
    expect(result.text).toBe('"Hello" - - ... |');
    expect(result.removedCount).toBe(0);
  });

  it("replaces literal % with percent and sets hadPercent=true", () => {
    const result = cleanCaptionForAndroid("50% off");
    expect(result.hadPercent).toBe(true);
    expect(result.text).toContain("percent");
    expect(result.text).not.toContain("%");
  });

  it("preserves blank-line paragraph layout and collapses 3+ blank lines to 2", () => {
    const input = "Para 1\n\n\n\nPara 2";
    const result = cleanCaptionForAndroid(input);
    expect(result.text).toBe("Para 1\n\nPara 2");
  });

  it("keeps ASCII hashtags and @mentions", () => {
    const input = "#hashtag @mention";
    const result = cleanCaptionForAndroid(input);
    expect(result.text).toBe("#hashtag @mention");
  });
});

describe("formatBlankLineCaption", () => {
  it("joins non-empty trimmed paragraphs with double newline", () => {
    const result = formatBlankLineCaption(["  A  ", "", "  B  "]);
    expect(result).toBe("A\n\nB");
  });
});

describe("isValidShowDate", () => {
  it("accepts valid dates", () => {
    expect(isValidShowDate("12-25-2026")).toBe(true);
    expect(isValidShowDate("02-29-2024")).toBe(true);
  });

  it("rejects invalid dates", () => {
    expect(isValidShowDate("02-29-2026")).toBe(false);
    expect(isValidShowDate("02-30-2026")).toBe(false);
    expect(isValidShowDate("13-01-2026")).toBe(false);
    expect(isValidShowDate("12-25-26")).toBe(false);
    expect(isValidShowDate("2026-12-25")).toBe(false);
    expect(isValidShowDate("")).toBe(false);
  });
});

describe("isFlyerImageFile", () => {
  it("returns true for image mime types and extensions", () => {
    expect(isFlyerImageFile({ type: "image/png" })).toBe(true);
    expect(isFlyerImageFile({ type: "image/jpeg" })).toBe(true);
    expect(isFlyerImageFile({ name: "file.png" })).toBe(true);
    expect(isFlyerImageFile({ name: "file.heic" })).toBe(true);
  });

  it("returns false for video mime types, extensions, and missing info", () => {
    expect(isFlyerImageFile({ type: "video/mp4" })).toBe(false);
    expect(isFlyerImageFile({ name: "file.mov" })).toBe(false);
    expect(isFlyerImageFile({})).toBe(false);
  });
});

describe("selectNearbyClientCaption", () => {
  const baseTime = Date.parse("2024-01-01T12:00:00Z");
  const makeMsg = (
    id: string,
    from: "client" | "owner",
    offsetMin: number,
    body: string,
    files: ReadonlyArray<{ type?: string | null; name?: string | null }> = []
  ): CaptionCandidateMessage => ({
    id,
    from,
    at: new Date(baseTime + offsetMin * 60 * 1000).toISOString(),
    body,
    files,
  });

  it("prefers direct message body", () => {
    const messages = [makeMsg("1", "client", 0, "Direct caption")];
    expect(selectNearbyClientCaption(messages, "1")).toBe("Direct caption");
  });

  it("picks client text sent right before/after within 15 min joined by blank line", () => {
    const messages = [
      makeMsg("1", "client", -5, "Before"),
      makeMsg("2", "client", 0, ""),
      makeMsg("3", "client", 5, "After"),
    ];
    expect(selectNearbyClientCaption(messages, "2")).toBe("Before\n\nAfter");
  });

  it("stops at owner reply", () => {
    const messages = [
      makeMsg("1", "client", -5, "Before"),
      makeMsg("2", "owner", -2, "Owner reply"),
      makeMsg("3", "client", 0, ""),
    ];
    expect(selectNearbyClientCaption(messages, "3")).toBe(null);
  });

  it("stops at another image message", () => {
    const messages = [
      makeMsg("1", "client", -5, "Before"),
      makeMsg("2", "client", -2, "", [{ type: "image/png" }]),
      makeMsg("3", "client", 0, ""),
    ];
    expect(selectNearbyClientCaption(messages, "3")).toBe(null);
  });

  it("ignores messages outside windowMinutes", () => {
    const messages = [
      makeMsg("1", "client", -20, "Too far"),
      makeMsg("2", "client", 0, ""),
    ];
    expect(selectNearbyClientCaption(messages, "2")).toBe(null);
  });

  it("returns null when none", () => {
    const messages = [makeMsg("1", "client", 0, "")];
    expect(selectNearbyClientCaption(messages, "1")).toBe(null);
  });
});
