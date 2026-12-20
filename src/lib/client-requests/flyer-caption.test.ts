import { describe, expect, it } from "vitest";
import {
  addNamesToCaption,
  cleanCaptionForAndroid,
  findEarlierGoodFlyerJob,
  formatBlankLineCaption,
  formatNameList,
  isFlyerImageFile,
  isReplacementFlyerFollowUp,
  isValidShowDate,
  looksLikeCaption,
  selectNearbyClientCaption,
  type CaptionCandidateMessage,
} from "./flyer-caption";

// --- Restored verbatim from HEAD (27 tests) ---

describe("cleanCaptionForAndroid", () => {
  it("strips emojis and counts removedCount", () => {
    const result = cleanCaptionForAndroid("Hello \u{1F600} World");
    expect(result.text).toBe("Hello World");
    expect(result.removedCount).toBe(1);
  });

  it("trims leading spaces left by removed emojis on every line", () => {
    const result = cleanCaptionForAndroid("\u{1F3A4} Christmas Day\n \u{1F525} Free show");
    expect(result.text).toBe("Christmas Day\nFree show");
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

describe("looksLikeCaption", () => {
  it("returns false for empty text", () => {
    expect(looksLikeCaption("")).toBe(false);
  });

  it("returns false for short chat lines", () => {
    expect(looksLikeCaption("Nevermind found it")).toBe(false);
    expect(looksLikeCaption("Here's the flyer!")).toBe(false);
  });

  it("returns true for hashtags", () => {
    expect(looksLikeCaption("Join us tonight #live")).toBe(true);
  });

  it("returns true for dates", () => {
    expect(looksLikeCaption("December 25 show")).toBe(true);
  });

  it("returns true for times", () => {
    expect(looksLikeCaption("7-9 PM")).toBe(true);
    expect(looksLikeCaption("7pm")).toBe(true);
  });

  it("returns true for long text (>= 120 chars)", () => {
    const long = "a".repeat(120);
    expect(looksLikeCaption(long)).toBe(true);
  });

  it("returns true for 3+ non-empty lines", () => {
    expect(looksLikeCaption("Line one\nLine two\nLine three")).toBe(true);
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

  it("prefers direct caption-like message body", () => {
    const messages = [makeMsg("1", "client", 0, "Direct caption #live")];
    expect(selectNearbyClientCaption(messages, "1")).toBe("Direct caption #live");
  });

  it("skips short direct note and picks caption sent right after", () => {
    const messages = [
      makeMsg("1", "client", 0, "Here's the flyer!"),
      makeMsg("2", "client", 1, "Real caption #live"),
    ];
    expect(selectNearbyClientCaption(messages, "1")).toBe("Real caption #live");
  });

  it("never joins short chat line before with real caption after", () => {
    const messages = [
      makeMsg("1", "client", -1, "Nevermind found it"),
      makeMsg("2", "client", 0, ""),
      makeMsg("3", "client", 1, "Real caption #live"),
    ];
    expect(selectNearbyClientCaption(messages, "2")).toBe("Real caption #live");
  });

  it("prefers caption after the flyer over caption before when both within window", () => {
    const messages = [
      makeMsg("1", "client", -5, "Before caption #live"),
      makeMsg("2", "client", 0, ""),
      makeMsg("3", "client", 5, "After caption #live"),
    ];
    expect(selectNearbyClientCaption(messages, "2")).toBe("After caption #live");
  });

  it("falls back to nearest caption before when none after qualifies", () => {
    const messages = [
      makeMsg("1", "client", -5, "Before caption #live"),
      makeMsg("2", "client", 0, ""),
      makeMsg("3", "client", 5, "Short after"),
    ];
    expect(selectNearbyClientCaption(messages, "2")).toBe("Before caption #live");
  });

  it("stops at owner reply", () => {
    const messages = [
      makeMsg("1", "client", -5, "Before caption #live"),
      makeMsg("2", "owner", -2, "Owner reply"),
      makeMsg("3", "client", 0, ""),
    ];
    expect(selectNearbyClientCaption(messages, "3")).toBe(null);
  });

  it("stops at another image message", () => {
    const messages = [
      makeMsg("1", "client", -5, "Before caption #live"),
      makeMsg("2", "client", -2, "", [{ type: "image/png" }]),
      makeMsg("3", "client", 0, ""),
    ];
    expect(selectNearbyClientCaption(messages, "3")).toBe(null);
  });

  it("ignores messages outside windowMinutes", () => {
    const messages = [
      makeMsg("1", "client", -20, "Too far caption #live"),
      makeMsg("2", "client", 0, ""),
    ];
    expect(selectNearbyClientCaption(messages, "2")).toBe(null);
  });

  it("returns null when only short chat lines are nearby", () => {
    const messages = [
      makeMsg("1", "client", -1, "Nevermind found it"),
      makeMsg("2", "client", 0, ""),
      makeMsg("3", "client", 1, "Here's the flyer!"),
    ];
    expect(selectNearbyClientCaption(messages, "2")).toBe(null);
  });
});

// --- Replacement flyer & C1-C3 tests ---

describe("isReplacementFlyerFollowUp", () => {
  it("matches short follow-ups right after a flyer image without website mentions", () => {
    const messages = [
      { id: "m1", from: "client" as const, at: "2026-12-19T12:35:00Z", body: "", files: [{ type: "image/png", name: "new-flyer.png" }] },
      { id: "m2", from: "client" as const, at: "2026-12-19T12:36:00Z", body: "Just use this image instead when you post", files: [] },
    ];
    expect(isReplacementFlyerFollowUp(messages, "m2")).toBe(true);
  });

  it("returns false when mentioning website, owner replied in between, outside window, or with no preceding image", () => {
    const siteMessages = [
      { id: "m1", from: "client" as const, at: "2026-12-19T12:35:00Z", body: "", files: [{ type: "image/png", name: "hero.png" }] },
      { id: "m2", from: "client" as const, at: "2026-12-19T12:36:00Z", body: "Use this image on the website instead", files: [] },
    ];
    expect(isReplacementFlyerFollowUp(siteMessages, "m2")).toBe(false);

    const ownerBetween = [
      { id: "m1", from: "client" as const, at: "2026-12-19T12:35:00Z", body: "", files: [{ type: "image/png", name: "flyer.png" }] },
      { id: "m2", from: "owner" as const, at: "2026-12-19T12:35:30Z", body: "Got it", files: [] },
      { id: "m3", from: "client" as const, at: "2026-12-19T12:36:00Z", body: "Just use this image instead when you post", files: [] },
    ];
    expect(isReplacementFlyerFollowUp(ownerBetween, "m3")).toBe(false);

    expect(
      isReplacementFlyerFollowUp(
        [{ id: "m2", from: "client", at: "2026-12-19T12:36:00Z", body: "Just use this image instead when you post", files: [] }],
        "m2"
      )
    ).toBe(false);
  });
});

describe("formatNameList and addNamesToCaption", () => {
  it("formats 1, 2, and 3+ names cleanly", () => {
    expect(formatNameList([])).toBe("");
    expect(formatNameList(["Ahmed Guyo"])).toBe("Ahmed Guyo");
    expect(formatNameList(["Ahmed Guyo", "Masih Ahmad"])).toBe("Ahmed Guyo and Masih Ahmad");
    expect(formatNameList(["A", "B", "C"])).toBe("A, B and C");
  });

  it("inserts new headliner and feature names without duplicating existing ones", () => {
    const earlier =
      "Christmas Day Comedy Open Mic & Food Drive\n\n" +
      "Sign up to perform at stagetimepnw.tapandlaunch.com\n\n" +
      "Friday, December 25 | 7-9 PM";
    const merged = addNamesToCaption(earlier, ["Ahmed Guyo"], ["Masih Ahmad"]);
    expect(merged.addedNames).toEqual(["Ahmed Guyo", "Masih Ahmad"]);
    expect(merged.caption).toBe(
      "Christmas Day Comedy Open Mic & Food Drive\n\n" +
        "Sign up to perform at stagetimepnw.tapandlaunch.com\n\n" +
        "Ahmed Guyo headlines, Masih Ahmad features.\n\n" +
        "Friday, December 25 | 7-9 PM"
    );
    const second = addNamesToCaption(merged.caption, ["Ahmed Guyo"], ["Masih Ahmad"]);
    expect(second.addedNames).toEqual([]);
    expect(second.caption).toBe(merged.caption);
  });
});

describe("findEarlierGoodFlyerJob", () => {
  const jobs = [
    {
      id: "failed-dec25",
      status: "failed",
      showDate: "12-25-2026",
      captionFile: "caption.txt",
      captionText: "Christmas Day Comedy Open Mic & Food Drive",
      updatedAt: "2026-12-19T16:47:00Z",
    },
    {
      id: "caption2-dec25",
      status: "ready_for_audio",
      showDate: "12-25-2026",
      captionFile: "caption-2.txt",
      captionText: "Updated Dec 25 caption",
      updatedAt: "2026-12-20T01:00:00Z",
    },
    {
      id: "other-date",
      status: "ready_for_audio",
      showDate: "01-01-2027",
      captionFile: "caption.txt",
      captionText: "New Year Show",
      updatedAt: "2026-12-25T00:00:00Z",
    },
    {
      id: "queued-dec25",
      status: "queued",
      showDate: "12-25-2026",
      captionFile: "caption.txt",
      captionText: "In flight",
      updatedAt: "2026-12-22T00:00:00Z",
    },
    {
      id: "scanned-dec25",
      status: "scanned",
      showDate: "12-25-2026",
      captionFile: null,
      captionText: "Should never match",
      updatedAt: "2026-12-22T01:00:00Z",
    },
  ];

  it("returns null when showDate is missing, invalid, or matches no earlier job (C2)", () => {
    expect(findEarlierGoodFlyerJob(jobs, null)).toBeNull();
    expect(findEarlierGoodFlyerJob(jobs, undefined)).toBeNull();
    expect(findEarlierGoodFlyerJob(jobs, "13-40-2026")).toBeNull();
    expect(findEarlierGoodFlyerJob(jobs, "01-08-2027")).toBeNull();
  });

  it("accepts caption-2.txt when stored for the same show date (C3)", () => {
    expect(findEarlierGoodFlyerJob(jobs, "12-25-2026")?.id).toBe("caption2-dec25");
  });

  it("accepts failed jobs with saved captionText for the same show date (C1)", () => {
    expect(findEarlierGoodFlyerJob([jobs[0]], "12-25-2026")?.id).toBe("failed-dec25");
  });

  it("ignores queued, running, and scanned jobs and respects excludeJobId", () => {
    expect(findEarlierGoodFlyerJob(jobs, "12-25-2026", "caption2-dec25")?.id).toBe("failed-dec25");
    expect(findEarlierGoodFlyerJob([jobs[3], jobs[4]], "12-25-2026")).toBeNull();
  });
});
