import { describe, expect, it } from "vitest";
import { sheetEmbedUrl } from "./sheet-link";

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
