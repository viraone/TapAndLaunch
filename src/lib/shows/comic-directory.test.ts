import { describe, expect, it } from "vitest";
import {
  parseComicDirectory,
  filterComics,
  comicDirectoryEnabled,
} from "./comic-directory";

describe("parseComicDirectory", () => {
  it("returns [] for non-array input", () => {
    expect(parseComicDirectory(null)).toEqual([]);
    expect(parseComicDirectory({})).toEqual([]);
  });

  it("trims name and normalises instagram handle", () => {
    const result = parseComicDirectory([
      { name: " Ana Lee ", instagram: "@AnaLee" },
    ]);
    expect(result).toEqual([{ name: "Ana Lee", instagram: "AnaLee" }]);
  });

  it("reads instagram URL as handle", () => {
    const result = parseComicDirectory([
      { name: "Bob", instagram: "https://instagram.com/bob.b/" },
    ]);
    expect(result).toEqual([{ name: "Bob", instagram: "bob.b" }]);
  });

  it("drops items with empty name", () => {
    const result = parseComicDirectory([
      { name: "  ", instagram: "valid" },
    ]);
    expect(result).toEqual([]);
  });

  it("drops items with invalid instagram handle", () => {
    const result = parseComicDirectory([
      { name: "Test", instagram: "not a handle!" },
    ]);
    expect(result).toEqual([]);
  });

  it("drops items with missing fields", () => {
    const result = parseComicDirectory([
      { name: "NoInsta" },
      { instagram: "somehandle" },
    ]);
    expect(result).toEqual([]);
  });

  it("drops non-object items", () => {
    const result = parseComicDirectory([
      "string",
      42,
      null,
      undefined,
    ]);
    expect(result).toEqual([]);
  });

  it("drops duplicate handles (case-insensitive)", () => {
    const result = parseComicDirectory([
      { name: "First", instagram: "Same" },
      { name: "Second", instagram: "same" },
    ]);
    expect(result).toEqual([{ name: "First", instagram: "Same" }]);
  });

  it("sorts by name", () => {
    const result = parseComicDirectory([
      { name: "zed", instagram: "zed1" },
      { name: "Ana", instagram: "ana1" },
    ]);
    expect(result[0].name).toBe("Ana");
    expect(result[1].name).toBe("zed");
  });
});

describe("filterComics", () => {
  const comics = [
    { name: "Dan", instagram: "dan1" },
    { name: "Ana", instagram: "zzz" },
    { name: "Bob", instagram: "ann.b" },
  ];

  it("returns [] for empty query", () => {
    expect(filterComics(comics, "")).toEqual([]);
  });

  it("filters 'an' and orders by name-starts, instagram-starts, rest", () => {
    const result = filterComics(comics, "an");
    expect(result.map((c) => c.name)).toEqual(["Ana", "Bob", "Dan"]);
  });

  it("filter '@ann' finds Bob", () => {
    const result = filterComics(comics, "@ann");
    expect(result.map((c) => c.name)).toEqual(["Bob"]);
  });

  it("respects limit", () => {
    const result = filterComics(comics, "an", 2);
    expect(result).toHaveLength(2);
  });
});

describe("comicDirectoryEnabled", () => {
  it("returns true when appId is in the allow list", () => {
    expect(comicDirectoryEnabled("a", "a, b")).toBe(true);
  });

  it("returns false when appId is not in the allow list", () => {
    expect(comicDirectoryEnabled("c", "a,b")).toBe(false);
  });

  it("returns false when allowList is undefined", () => {
    expect(comicDirectoryEnabled("a", undefined)).toBe(false);
  });

  it("returns false when allowList is empty", () => {
    expect(comicDirectoryEnabled("a", "")).toBe(false);
  });
});
