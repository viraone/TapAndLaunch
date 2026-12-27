import { describe, expect, it } from "vitest";
import { pagePathFromPathname } from "./page-path";

describe("pagePathFromPathname", () => {
  it("has no path for the app root", () => {
    expect(pagePathFromPathname("/")).toBeUndefined();
  });

  it("has no path without a leading slash", () => {
    expect(pagePathFromPathname(null)).toBeUndefined();
    expect(pagePathFromPathname(undefined)).toBeUndefined();
    expect(pagePathFromPathname("")).toBeUndefined();
    expect(pagePathFromPathname("signup")).toBeUndefined();
  });

  it("splits the pathname into its decoded catch-all segments", () => {
    expect(pagePathFromPathname("/signup")).toEqual(["signup"]);
    expect(pagePathFromPathname("/lineup/comics")).toEqual(["lineup", "comics"]);
    expect(pagePathFromPathname("/caf%C3%A9/menu")).toEqual(["café", "menu"]);
    expect(pagePathFromPathname("/a%2Fb")).toEqual(["a/b"]);
    expect(pagePathFromPathname("/a%20b/c%25d")).toEqual(["a b", "c%d"]);
  });

  it("ignores a trailing slash", () => {
    expect(pagePathFromPathname("/signup/")).toEqual(["signup"]);
  });

  it("leaves a malformed encoding alone rather than throwing", () => {
    expect(pagePathFromPathname("/bad%ZZ")).toEqual(["bad%ZZ"]);
  });
});
