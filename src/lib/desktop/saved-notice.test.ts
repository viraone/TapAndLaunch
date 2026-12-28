import { describe, expect, it } from "vitest";
import { parseSavedNotice } from "./saved-notice";

describe("parseSavedNotice", () => {
  it("parses a single file in a subfolder", () => {
    expect(
      parseSavedNotice("Saved to Desktop/RickShawHAHA/clip.mov"),
    ).toEqual([{ name: "clip.mov", folder: "Desktop/RickShawHAHA" }]);
  });

  it("parses a single file directly on Desktop", () => {
    expect(parseSavedNotice("Saved to Desktop/a.txt")).toEqual([
      { name: "a.txt", folder: "Desktop" },
    ]);
  });

  it("parses multiple files across lines", () => {
    expect(
      parseSavedNotice(
        "Saved to Desktop/my file (2).png\nSaved to Desktop/docs/b.pdf",
      ),
    ).toEqual([
      { name: "my file (2).png", folder: "Desktop" },
      { name: "b.pdf", folder: "Desktop/docs" },
    ]);
  });

  it("returns null when any line does not start with the prefix", () => {
    expect(
      parseSavedNotice("Saved to Desktop/a.txt\nCouldn't save b.txt: too big"),
    ).toBeNull();
  });

  it("returns null when name is empty (line ends with /)", () => {
    expect(parseSavedNotice("Saved to Desktop/")).toBeNull();
  });

  it("returns null when the line does not start with the prefix", () => {
    expect(parseSavedNotice("Sure, I saved to Desktop/a.txt")).toBeNull();
  });

  it("returns null for an empty string", () => {
    expect(parseSavedNotice("")).toBeNull();
  });
});
