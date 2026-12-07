import { describe, expect, it } from "vitest";
import { CLIENT_REQUEST_MAX_FILE_BYTES, CLIENT_REQUEST_MAX_FILES, CLIENT_REQUEST_MAX_MESSAGE } from "./config";
import { resolveClientRequestType, validateClientRequest } from "./validation";

function file(overrides: Partial<{ name: string; type: string; size: number }> = {}) {
  return { name: "photo.jpg", type: "image/jpeg", size: 1024, ...overrides };
}

describe("validateClientRequest", () => {
  it("accepts a message with no files", () => {
    const result = validateClientRequest({ message: "Please change the times.", files: [] });
    expect(result).toEqual({ ok: true, message: "Please change the times.", files: [] });
  });

  it("accepts files with no message", () => {
    const result = validateClientRequest({ message: "", files: [file()] });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.files).toEqual([file()]);
  });

  it("requires a message or at least one file", () => {
    expect(validateClientRequest({ message: "   ", files: [] })).toEqual({
      ok: false,
      error: "Add a message or at least one file.",
    });
    expect(validateClientRequest({ files: [] })).toEqual({ ok: false, error: "Add a message or at least one file." });
  });

  it("trims the message and keeps its line breaks", () => {
    const result = validateClientRequest({ message: "  First line\nSecond line  " });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.message).toBe("First line\nSecond line");
  });

  it("allows exactly the message limit and rejects one character more", () => {
    const atLimit = "a".repeat(CLIENT_REQUEST_MAX_MESSAGE);
    expect(validateClientRequest({ message: atLimit }).ok).toBe(true);

    const over = validateClientRequest({ message: `${atLimit}b` });
    expect(over.ok).toBe(false);
  });

  it("allows five files and rejects six", () => {
    const five = Array.from({ length: CLIENT_REQUEST_MAX_FILES }, (_, index) => file({ name: `photo-${index}.jpg` }));
    expect(validateClientRequest({ files: five }).ok).toBe(true);

    const six = [...five, file({ name: "photo-5.jpg" })];
    expect(validateClientRequest({ files: six })).toEqual({
      ok: false,
      error: `Send up to ${CLIENT_REQUEST_MAX_FILES} files at a time.`,
    });
  });

  it("allows exactly 50 MB and rejects one byte more", () => {
    expect(validateClientRequest({ files: [file({ size: CLIENT_REQUEST_MAX_FILE_BYTES })] }).ok).toBe(true);

    expect(validateClientRequest({ files: [file({ size: CLIENT_REQUEST_MAX_FILE_BYTES + 1 })] })).toEqual({
      ok: false,
      error: "Each file needs to be 50 MB or smaller.",
    });
  });

  it("rejects an empty or malformed size", () => {
    for (const size of [0, -1, 1.5, Number.NaN]) {
      expect(validateClientRequest({ files: [file({ size })] }).ok).toBe(false);
    }
  });

  it("rejects a file type that is not an allowed image or video", () => {
    expect(validateClientRequest({ files: [file({ name: "notes.pdf", type: "application/pdf" })] })).toEqual({
      ok: false,
      error: "Each file needs to be a JPEG, PNG, WebP, GIF, HEIC or an MP4, QuickTime or WebM video.",
    });
  });

  it("works out the type from the extension when the browser sends none", () => {
    const result = validateClientRequest({ files: [file({ name: "IMG_0042.HEIC", type: "" })] });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.files[0].type).toBe("image/heic");
  });

  it("translates a common MIME alias to the type the bucket accepts", () => {
    const result = validateClientRequest({ files: [file({ name: "old-photo.jpg", type: "image/jpg" })] });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.files[0].type).toBe("image/jpeg");
  });

  it("rejects malformed input", () => {
    expect(validateClientRequest(null).ok).toBe(false);
    expect(validateClientRequest("hello").ok).toBe(false);
    expect(validateClientRequest({ message: 42 }).ok).toBe(false);
    expect(validateClientRequest({ files: "photo.jpg" }).ok).toBe(false);
    expect(validateClientRequest({ files: [null] }).ok).toBe(false);
    expect(validateClientRequest({ files: [file({ name: "" })] }).ok).toBe(false);
    expect(validateClientRequest({ files: [file({ name: "a\u0000b.jpg" })] }).ok).toBe(false);
  });
});

describe("resolveClientRequestType", () => {
  it("keeps an allowed type, ignoring its case and parameters", () => {
    expect(resolveClientRequestType("clip.MOV", "video/quicktime")).toBe("video/quicktime");
    expect(resolveClientRequestType("photo.jpg", "IMAGE/JPEG; charset=binary")).toBe("image/jpeg");
  });

  it("returns null when neither the type nor the extension is allowed", () => {
    expect(resolveClientRequestType("clip.mkv", "video/x-matroska")).toBeNull();
    expect(resolveClientRequestType("no-extension", "")).toBeNull();
    expect(resolveClientRequestType(".jpg", "")).toBeNull();
  });
});
