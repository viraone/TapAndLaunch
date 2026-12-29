import { describe, expect, it } from "vitest";
import {
  JOBS_APP_SLUG,
  RICKSHAW_JOB_START,
  FLYER_HASHTAGS,
  normalizeHandle,
  upcomingFriday,
  buildFlyerCaption,
} from "./flyer";

function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

describe("constants", () => {
  it("exports expected values", () => {
    expect(JOBS_APP_SLUG).toBe("stagetimepnw");
    expect(RICKSHAW_JOB_START).toBe("Start the rickshaw-ig-post job.");
    expect(FLYER_HASHTAGS.length).toBe(6);
  });
});

describe("normalizeHandle", () => {
  it("returns the handle with a leading @", () => {
    expect(normalizeHandle("izilium")).toBe("@izilium");
  });

  it("strips one leading @", () => {
    expect(normalizeHandle("@a.b_c")).toBe("@a.b_c");
  });

  it("returns null for a value with a space", () => {
    expect(normalizeHandle("two words")).toBeNull();
  });

  it("returns null for an empty string", () => {
    expect(normalizeHandle("")).toBeNull();
  });

  it("returns null for a number", () => {
    expect(normalizeHandle(5)).toBeNull();
  });

  it("trims surrounding whitespace", () => {
    expect(normalizeHandle("  izilium  ")).toBe("@izilium");
  });

  it("keeps the original case", () => {
    expect(normalizeHandle("IzIlium")).toBe("@IzIlium");
  });

  it("returns null for more than 30 characters", () => {
    expect(normalizeHandle("a".repeat(31))).toBeNull();
  });

  it("returns null for a second leading @", () => {
    expect(normalizeHandle("@@izilium")).toBeNull();
  });
});

describe("upcomingFriday", () => {
  it("rolls over to the next year when the Friday is in January", () => {
    expect(upcomingFriday(new Date("2026-12-28T21:00:00-08:00"))).toEqual({
      folder: "01-01-2027",
      label: "Friday, January 1st",
    });
  });

  it("uses the same Friday when it is already Friday in Los Angeles", () => {
    expect(upcomingFriday(new Date("2027-01-01T23:00:00-08:00"))).toEqual({
      folder: "01-01-2027",
      label: "Friday, January 1st",
    });
  });

  it("moves to the next Friday after a Friday evening", () => {
    expect(upcomingFriday(new Date("2027-01-02T00:30:00-08:00"))).toEqual({
      folder: "01-08-2027",
      label: "Friday, January 8th",
    });
  });

  it("finds the Friday of the same week", () => {
    expect(upcomingFriday(new Date("2026-12-02T12:00:00-08:00"))).toEqual({
      folder: "12-04-2026",
      label: "Friday, December 4th",
    });
  });
});

describe("buildFlyerCaption", () => {
  const input = {
    headliner: "@izilium",
    featuring: "@guestcomic",
    label: "Friday, January 1st",
  };

  it("starts with the first line containing both handles", () => {
    const caption = buildFlyerCaption(input, seededRandom(7));
    const firstLine = caption.split("\n")[0];
    expect(firstLine).toBe(
      "Rickshaw Read the Room Comedy Show is back. @izilium headlines, @guestcomic features."
    );
  });

  it("ends with exactly five distinct hashtags from FLYER_HASHTAGS", () => {
    const caption = buildFlyerCaption(input, seededRandom(11));
    const lines = caption.split("\n");
    const tags = lines[lines.length - 1].split(" ");
    expect(tags.length).toBe(5);
    expect(new Set(tags).size).toBe(5);
    for (const tag of tags) {
      expect((FLYER_HASHTAGS as readonly string[]).includes(tag)).toBe(true);
    }
  });

  it("has no trailing newline", () => {
    const caption = buildFlyerCaption(input, seededRandom(3));
    expect(caption.endsWith("\n")).toBe(false);
  });

  it("is under 2200 characters", () => {
    const caption = buildFlyerCaption(input);
    expect(caption.length).toBeLessThan(2200);
  });
});
