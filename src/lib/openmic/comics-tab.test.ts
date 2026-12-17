import { describe, expect, it } from "vitest";
import { COMICS_TAB_FLAG, showsComicsTab } from "./comics-tab";

describe("comics-tab", () => {
  it("COMICS_TAB_FLAG is openmic-comics-tab", () => {
    expect(COMICS_TAB_FLAG).toBe("openmic-comics-tab");
  });

  it("is true for each of the three admin addresses", () => {
    expect(showsComicsTab("vxayananh@gmail.com")).toBe(true);
    expect(showsComicsTab("dinodadcomedy@gmail.com")).toBe(true);
    expect(showsComicsTab("nickrcody@gmail.com")).toBe(true);
  });

  it("is true for a mixed-case, padded address", () => {
    expect(showsComicsTab("  NickRCody@Gmail.com ")).toBe(true);
  });

  it("is false for other addresses", () => {
    expect(showsComicsTab("someone@example.com")).toBe(false);
    expect(showsComicsTab("therickshawhaha@gmail.com")).toBe(false);
  });

  it("is false for null, undefined and empty", () => {
    expect(showsComicsTab(null)).toBe(false);
    expect(showsComicsTab(undefined)).toBe(false);
    expect(showsComicsTab("")).toBe(false);
  });
});
