import { describe, expect, it } from "vitest";
import {
  spotlightClips,
  clipOffset,
  stepIndex,
  swipeStep,
  countLabel,
  offsetClass,
  wrapsAround,
} from "./reel-carousel";

describe("spotlightClips", () => {
  it("returns empty array for undefined", () => {
    expect(spotlightClips(undefined)).toEqual([]);
  });

  it("drops clips with missing or empty url", () => {
    const result = spotlightClips([
      { url: "a.mp4" },
      {},
      { url: "" },
      { url: "b.mp4" },
    ]);
    expect(result).toEqual([
      { url: "a.mp4", poster: undefined },
      { url: "b.mp4", poster: undefined },
    ]);
  });

  it("keeps poster when present", () => {
    const result = spotlightClips([
      { url: "a.mp4", poster: "thumb.jpg" },
    ]);
    expect(result).toEqual([
      { url: "a.mp4", poster: "thumb.jpg" },
    ]);
  });

  it("caps at 12 clips, keeping the first 12 in order", () => {
    const clips = Array.from({ length: 15 }, (_, i) => ({
      url: `clip${i}.mp4`,
    }));
    const result = spotlightClips(clips);
    expect(result).toHaveLength(12);
    expect(result[0].url).toBe("clip0.mp4");
    expect(result[11].url).toBe("clip11.mp4");
  });
});

describe("clipOffset", () => {
  it("count 6, active 0: indexes 0..5 map to 0,1,2,3,-2,-1", () => {
    expect(clipOffset(0, 0, 6)).toBe(0);
    expect(clipOffset(1, 0, 6)).toBe(1);
    expect(clipOffset(2, 0, 6)).toBe(2);
    expect(clipOffset(3, 0, 6)).toBe(3);
    expect(clipOffset(4, 0, 6)).toBe(-2);
    expect(clipOffset(5, 0, 6)).toBe(-1);
  });

  it("count 3, active 0: 0,1,-1", () => {
    expect(clipOffset(0, 0, 3)).toBe(0);
    expect(clipOffset(1, 0, 3)).toBe(1);
    expect(clipOffset(2, 0, 3)).toBe(-1);
  });

  it("count 2: 0,1", () => {
    expect(clipOffset(0, 0, 2)).toBe(0);
    expect(clipOffset(1, 0, 2)).toBe(1);
  });

  it("count 1: 0", () => {
    expect(clipOffset(0, 0, 1)).toBe(0);
  });

  it("count 0 returns 0", () => {
    expect(clipOffset(0, 0, 0)).toBe(0);
  });

  it("active 5, index 0, count 6 -> 1", () => {
    expect(clipOffset(0, 5, 6)).toBe(1);
  });
});

describe("stepIndex", () => {
  it("stepIndex(0,-1,6) -> 5", () => {
    expect(stepIndex(0, -1, 6)).toBe(5);
  });

  it("stepIndex(5,1,6) -> 0", () => {
    expect(stepIndex(5, 1, 6)).toBe(0);
  });

  it("stepIndex(2,1,6) -> 3", () => {
    expect(stepIndex(2, 1, 6)).toBe(3);
  });

  it("stepIndex(0,1,0) -> 0", () => {
    expect(stepIndex(0, 1, 0)).toBe(0);
  });
});

describe("swipeStep", () => {
  it("swipeStep(-40) -> 1", () => {
    expect(swipeStep(-40)).toBe(1);
  });

  it("swipeStep(40) -> -1", () => {
    expect(swipeStep(40)).toBe(-1);
  });

  it("swipeStep(-39) -> 0", () => {
    expect(swipeStep(-39)).toBe(0);
  });

  it("swipeStep(39) -> 0", () => {
    expect(swipeStep(39)).toBe(0);
  });
});

describe("countLabel", () => {
  it('countLabel(2,6) -> "03 / 06"', () => {
    expect(countLabel(2, 6)).toBe("03 / 06");
  });

  it('countLabel(11,12) -> "12 / 12"', () => {
    expect(countLabel(11, 12)).toBe("12 / 12");
  });
});

describe("offsetClass", () => {
  it("offsetClass(0) contains scale(1)", () => {
    expect(offsetClass(0)).toContain("scale(1)");
  });

  it("offsetClass(3) contains opacity-0", () => {
    expect(offsetClass(3)).toContain("opacity-0");
  });

  it("offsetClass(-3) contains opacity-0", () => {
    expect(offsetClass(-3)).toContain("opacity-0");
  });

  it("offsetClass(1) contains translateX(99%)", () => {
    expect(offsetClass(1)).toContain("translateX(99%)");
  });
});

describe("wrapsAround", () => {
  it("wrapsAround(3, 1, 1, 5) -> true", () => {
    expect(wrapsAround(3, 1, 1, 5)).toBe(true);
  });

  it("wrapsAround(0, 1, 1, 5) -> false", () => {
    expect(wrapsAround(0, 1, 1, 5)).toBe(false);
  });

  it("wrapsAround(2, 4, -1, 5) -> true", () => {
    expect(wrapsAround(2, 4, -1, 5)).toBe(true);
  });

  it("wrapsAround(0, 4, -1, 5) -> false", () => {
    expect(wrapsAround(0, 4, -1, 5)).toBe(false);
  });

  it("wrapsAround(0, 0, 0, 5) -> false", () => {
    expect(wrapsAround(0, 0, 0, 5)).toBe(false);
  });

  it("wrapsAround(0, 0, 1, 0) -> false", () => {
    expect(wrapsAround(0, 0, 1, 0)).toBe(false);
  });
});
