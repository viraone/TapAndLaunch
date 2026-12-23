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
});
