import { describe, expect, it } from "vitest";
import { sheetEmbedUrl, parseSheetZoom, stepSheetZoom } from "./sheet-link";

const ID = "abcdefghij1234567890ABCD";

describe("sheetEmbedUrl", () => {
  it("extracts gid from hash", () => {
    const result = sheetEmbedUrl(
      `https://docs.google.com/spreadsheets/d/${ID}/edit?gid=0#gid=0`,
    );
    expect(result).toBe(
      `https://docs.google.com/spreadsheets/d/${ID}/edit?rm=minimal&gid=0#gid=0`,
    );
  });

  it("handles whitespace and returns without gid", () => {
    const result = sheetEmbedUrl(
      `  https://docs.google.com/spreadsheets/d/${ID}  `,
    );
    expect(result).toBe(
      `https://docs.google.com/spreadsheets/d/${ID}/edit?rm=minimal`,
    );
  });

  it("extracts gid from searchParams", () => {
    const result = sheetEmbedUrl(
      `https://docs.google.com/spreadsheets/d/${ID}/edit?gid=123`,
    );
    expect(result).toBe(
      `https://docs.google.com/spreadsheets/d/${ID}/edit?rm=minimal&gid=123#gid=123`,
    );
  });

  it("returns null for empty string", () => {
    expect(sheetEmbedUrl("")).toBeNull();
  });

  it("returns null for plain text", () => {
    expect(sheetEmbedUrl("hello")).toBeNull();
  });

  it("returns null for http protocol", () => {
    expect(
      sheetEmbedUrl(`http://docs.google.com/spreadsheets/d/${ID}/edit`),
    ).toBeNull();
  });

  it("returns null for wrong hostname", () => {
    expect(
      sheetEmbedUrl(`https://evil.com/spreadsheets/d/${ID}/edit`),
    ).toBeNull();
  });

  it("returns null for non-spreadsheet path", () => {
    expect(
      sheetEmbedUrl(`https://docs.google.com/document/d/${ID}/edit`),
    ).toBeNull();
  });

  it("returns null for published /e/ links", () => {
    expect(
      sheetEmbedUrl(
        "https://docs.google.com/spreadsheets/d/e/2PACX-1vSomethingLongEnoughHere/pubhtml",
      ),
    ).toBeNull();
  });
});

describe("parseSheetZoom", () => {
  it("returns default for null", () => {
    expect(parseSheetZoom(null)).toBe(60);
  });

  it("returns default for empty string", () => {
    expect(parseSheetZoom("")).toBe(60);
  });

  it("returns 80 for valid zoom '80'", () => {
    expect(parseSheetZoom("80")).toBe(80);
  });

  it("returns default for zoom not in list", () => {
    expect(parseSheetZoom("65")).toBe(60);
  });

  it("returns default for non-numeric string", () => {
    expect(parseSheetZoom("abc")).toBe(60);
  });
});

describe("stepSheetZoom", () => {
  it("steps up from 60 to 70", () => {
    expect(stepSheetZoom(60, 1)).toBe(70);
  });

  it("steps down from 60 to 50", () => {
    expect(stepSheetZoom(60, -1)).toBe(50);
  });

  it("stays at 100 when stepping up", () => {
    expect(stepSheetZoom(100, 1)).toBe(100);
  });

  it("stays at 40 when stepping down", () => {
    expect(stepSheetZoom(40, -1)).toBe(40);
  });

  it("returns default when current is not in SHEET_ZOOMS", () => {
    expect(stepSheetZoom(65, 1)).toBe(60);
  });
});
