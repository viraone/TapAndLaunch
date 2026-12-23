import { describe, expect, it } from "vitest";
import { clipOrderClass, spotlightClips } from "./ReelSpotlight";

describe("spotlightClips", () => {
  it("returns [] when clips is undefined", () => {
    expect(spotlightClips(undefined)).toEqual([]);
  });

  it("drops clips with missing url", () => {
    const result = spotlightClips([{ poster: "p.jpg" }, { url: "a.mp4" }]);
    expect(result).toEqual([{ url: "a.mp4", poster: undefined }]);
  });

  it("drops clips with empty url", () => {
    const result = spotlightClips([{ url: "" }, { url: "b.mp4" }]);
    expect(result).toEqual([{ url: "b.mp4", poster: undefined }]);
  });

  it("keeps order and caps at 3", () => {
    const result = spotlightClips([
      { url: "a.mp4" },
      { url: "b.mp4" },
      { url: "c.mp4" },
      { url: "d.mp4" },
      { url: "e.mp4" },
    ]);
    expect(result).toHaveLength(3);
    expect(result.map((c) => c.url)).toEqual(["a.mp4", "b.mp4", "c.mp4"]);
  });

  it("keeps poster when present", () => {
    const result = spotlightClips([{ url: "a.mp4", poster: "thumb.jpg" }]);
    expect(result).toEqual([{ url: "a.mp4", poster: "thumb.jpg" }]);
  });
});

describe("clipOrderClass", () => {
  it("returns @lg:order-2 for index 0 count 3", () => {
    expect(clipOrderClass(0, 3)).toBe("@lg:order-2");
  });

  it("returns @lg:order-1 for index 1 count 3", () => {
    expect(clipOrderClass(1, 3)).toBe("@lg:order-1");
  });

  it("returns @lg:order-3 for index 2 count 3", () => {
    expect(clipOrderClass(2, 3)).toBe("@lg:order-3");
  });

  it("returns empty string for count 2", () => {
    expect(clipOrderClass(0, 2)).toBe("");
  });
});
