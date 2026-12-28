import { describe, it, expect } from "vitest";
import {
  AI_FILES_MAX,
  AI_FILE_ACCEPT,
  aiFilePrefix,
  isOwnAiFilePath,
  isSeeableImage,
  AiUploadSchema,
  AiFileRefSchema,
  aiMessageBody,
} from "./ai-files";
import { CLIENT_REQUEST_MAX_FILES, CLIENT_REQUEST_MAX_FILE_BYTES } from "./config";

describe("AI_FILES_MAX", () => {
  it("equals CLIENT_REQUEST_MAX_FILES", () => {
    expect(AI_FILES_MAX).toBe(CLIENT_REQUEST_MAX_FILES);
  });
});

describe("AI_FILE_ACCEPT", () => {
  it("excludes image/heic and image/heif", () => {
    expect(AI_FILE_ACCEPT).not.toContain("image/heic");
    expect(AI_FILE_ACCEPT).not.toContain("image/heif");
  });

  it("includes other allowed types", () => {
    expect(AI_FILE_ACCEPT).toContain("image/jpeg");
    expect(AI_FILE_ACCEPT).toContain("image/png");
    expect(AI_FILE_ACCEPT).toContain("video/mp4");
  });
});

describe("aiFilePrefix", () => {
  it("returns the expected prefix", () => {
    expect(aiFilePrefix("app1", "user1")).toBe("ai/app1/user1/");
  });
});

describe("isOwnAiFilePath", () => {
  it("returns true for a valid path", () => {
    expect(isOwnAiFilePath("ai/app1/user1/file.jpg", "app1", "user1")).toBe(true);
  });

  it("returns false when path does not start with prefix", () => {
    expect(isOwnAiFilePath("ai/app2/user1/file.jpg", "app1", "user1")).toBe(false);
  });

  it("returns false when path is exactly the prefix", () => {
    expect(isOwnAiFilePath("ai/app1/user1/", "app1", "user1")).toBe(false);
  });

  it("returns false when path contains '..'", () => {
    expect(isOwnAiFilePath("ai/app1/user1/../other/file.jpg", "app1", "user1")).toBe(false);
  });

  it("returns false when path contains backslash", () => {
    expect(isOwnAiFilePath("ai/app1/user1\\file.jpg", "app1", "user1")).toBe(false);
  });
});

describe("isSeeableImage", () => {
  it("returns true for valid image types within size limit", () => {
    expect(isSeeableImage("image/jpeg", 1024)).toBe(true);
    expect(isSeeableImage("image/png", 1024)).toBe(true);
    expect(isSeeableImage("image/gif", 1024)).toBe(true);
    expect(isSeeableImage("image/webp", 1024)).toBe(true);
  });

  it("returns true at exactly 20MB", () => {
    expect(isSeeableImage("image/jpeg", 20 * 1024 * 1024)).toBe(true);
  });

  it("returns false for types not in the list", () => {
    expect(isSeeableImage("image/heic", 1024)).toBe(false);
    expect(isSeeableImage("video/mp4", 1024)).toBe(false);
  });

  it("returns false when size exceeds 20MB", () => {
    expect(isSeeableImage("image/jpeg", 20 * 1024 * 1024 + 1)).toBe(false);
  });
});

describe("AiUploadSchema", () => {
  const validFile = { name: "test.jpg", type: "image/jpeg", size: 1024 };

  it("accepts valid input", () => {
    const result = AiUploadSchema.safeParse({ files: [validFile] });
    expect(result.success).toBe(true);
  });

  it("rejects empty files array", () => {
    const result = AiUploadSchema.safeParse({ files: [] });
    expect(result.success).toBe(false);
  });

  it("rejects more than AI_FILES_MAX files", () => {
    const files = Array(AI_FILES_MAX + 1).fill(validFile);
    const result = AiUploadSchema.safeParse({ files });
    expect(result.success).toBe(false);
  });

  it("rejects invalid type", () => {
    const result = AiUploadSchema.safeParse({ files: [{ ...validFile, type: "invalid/type" }] });
    expect(result.success).toBe(false);
  });

  it("rejects size exceeding max", () => {
    const result = AiUploadSchema.safeParse({ files: [{ ...validFile, size: CLIENT_REQUEST_MAX_FILE_BYTES + 1 }] });
    expect(result.success).toBe(false);
  });

  it("rejects name longer than 200 chars", () => {
    const result = AiUploadSchema.safeParse({ files: [{ ...validFile, name: "a".repeat(201) }] });
    expect(result.success).toBe(false);
  });
});

describe("AiFileRefSchema", () => {
  const validFile = { name: "test.jpg", type: "image/jpeg", size: 1024 };

  it("accepts valid input with path", () => {
    const result = AiFileRefSchema.safeParse({ ...validFile, path: "ai/app1/user1/file.jpg" });
    expect(result.success).toBe(true);
  });

  it("rejects missing path", () => {
    const result = AiFileRefSchema.safeParse(validFile);
    expect(result.success).toBe(false);
  });

  it("rejects path longer than 600 chars", () => {
    const result = AiFileRefSchema.safeParse({ ...validFile, path: "a".repeat(601) });
    expect(result.success).toBe(false);
  });
});

describe("aiMessageBody", () => {
  it("returns trimmed text when non-empty", () => {
    expect(aiMessageBody("  hello  ", [])).toBe("hello");
  });

  it("returns 'Attached: ...' when text is empty and files exist", () => {
    expect(aiMessageBody("", [{ name: "a.jpg" }, { name: "b.png" }])).toBe("Attached: a.jpg, b.png");
  });

  it("returns empty string when both text and files are empty", () => {
    expect(aiMessageBody("", [])).toBe("");
    expect(aiMessageBody("   ", [])).toBe("");
  });

  it("truncates to 8000 characters", () => {
    const longName = "a".repeat(100);
    const files = Array(100).fill(null).map((_, i) => ({ name: `${longName}${i}` }));
    const result = aiMessageBody("", files);
    expect(result.length).toBeLessThanOrEqual(8000);
  });
});
