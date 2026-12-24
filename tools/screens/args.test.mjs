import { describe, expect, it } from "vitest";
import {
  DEFAULT_BASE,
  DEFAULT_PATHS,
  DEFAULT_WIDTHS,
  parseArgs,
  fileNameFor,
} from "./args.mjs";

describe("parseArgs", () => {
  it("returns defaults when no arguments are given", () => {
    const result = parseArgs([]);
    expect(result.base).toBe(DEFAULT_BASE);
    expect(result.paths).toEqual(DEFAULT_PATHS);
    expect(result.widths).toEqual(DEFAULT_WIDTHS);
  });

  it("strips trailing slash from base URL", () => {
    const result = parseArgs(["http://example.com/"]);
    expect(result.base).toBe("http://example.com");
  });

  it("replaces default paths when paths are given", () => {
    const result = parseArgs(["/about", "/team"]);
    expect(result.paths).toEqual(["/about", "/team"]);
  });

  it("filters out non-positive-integer widths", () => {
    const result = parseArgs(["--widths=360,x,440"]);
    expect(result.widths).toEqual([360, 440]);
  });

  it("uses DEFAULT_WIDTHS when no valid widths remain", () => {
    const result = parseArgs(["--widths=x"]);
    expect(result.widths).toEqual(DEFAULT_WIDTHS);
  });

  it("throws on unknown argument", () => {
    expect(() => parseArgs(["--unknown"])).toThrow("Unknown argument: --unknown");
  });

  it("returns default sizes when no arguments are given", () => {
    expect(parseArgs([]).sizes).toEqual([{ width: 375, height: 900 }, { width: 1200, height: 900 }]);
  });

  it("returns sizes with default height when widths are given", () => {
    expect(parseArgs(["--widths=360,440"]).sizes).toEqual([{ width: 360, height: 900 }, { width: 440, height: 900 }]);
  });

  it("parses --sizes argument", () => {
    expect(parseArgs(["--sizes=1920x1080,1366x650"]).sizes).toEqual([{ width: 1920, height: 1080 }, { width: 1366, height: 650 }]);
  });

  it("filters out invalid entries from --sizes", () => {
    expect(parseArgs(["--sizes=1920x1080,bad,0x5"]).sizes).toEqual([{ width: 1920, height: 1080 }]);
  });

  it("falls back to default sizes when all --sizes entries are invalid", () => {
    expect(parseArgs(["--sizes=bad"]).sizes).toEqual([{ width: 375, height: 900 }, { width: 1200, height: 900 }]);
  });
});

describe("fileNameFor", () => {
  it("converts root path to home", () => {
    expect(fileNameFor("/", 375)).toBe("home-375.png");
  });

  it("converts simple path", () => {
    expect(fileNameFor("/friday-night-comedy", 375)).toBe("friday-night-comedy-375.png");
  });

  it("converts nested path with hyphens", () => {
    expect(fileNameFor("/a/b", 375)).toBe("a-b-375.png");
  });

  it("includes height in filename when height differs from default", () => {
    expect(fileNameFor("/dev-preview/tv/host", 1920, 1080)).toBe("dev-preview-tv-host-1920x1080.png");
  });

  it("omits height from filename when height equals default", () => {
    expect(fileNameFor("/a", 375, 900)).toBe("a-375.png");
  });
});
