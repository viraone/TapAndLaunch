import { describe, it, expect } from "vitest";
import {
  normalizeInstagramHandle,
  instagramProfileUrl,
  isSafeHttpUrl,
  CreateShowSchema,
  EventMediaUploadSchema,
  AddManagerSchema,
} from "./validation";

describe("normalizeInstagramHandle", () => {
  it("handles @handle", () => {
    expect(normalizeInstagramHandle("@therickshawhaha")).toBe("therickshawhaha");
  });

  it("handles plain handle", () => {
    expect(normalizeInstagramHandle("therickshawhaha")).toBe("therickshawhaha");
  });

  it("handles URL with query", () => {
    expect(normalizeInstagramHandle("https://instagram.com/therickshawhaha?igsh=123")).toBe("therickshawhaha");
  });

  it("handles www URL with trailing slash", () => {
    expect(normalizeInstagramHandle("https://www.instagram.com/rickshaw.seattle/")).toBe("rickshaw.seattle");
  });

  it("returns null for empty string", () => {
    expect(normalizeInstagramHandle("")).toBeNull();
  });

  it("returns null for bad chars", () => {
    expect(normalizeInstagramHandle("bad handle!")).toBeNull();
  });

  it("returns null for >30 chars", () => {
    expect(normalizeInstagramHandle("a".repeat(31))).toBeNull();
  });
});

describe("instagramProfileUrl", () => {
  it("returns clean URL", () => {
    expect(instagramProfileUrl("@therickshawhaha")).toBe("https://www.instagram.com/therickshawhaha/");
  });

  it("returns null for invalid", () => {
    expect(instagramProfileUrl("bad handle!")).toBeNull();
  });
});

describe("isSafeHttpUrl", () => {
  it("accepts https", () => {
    expect(isSafeHttpUrl("https://example.com")).toBe(true);
  });

  it("accepts http", () => {
    expect(isSafeHttpUrl("http://example.com")).toBe(true);
  });

  it("rejects javascript", () => {
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
  });

  it("rejects empty", () => {
    expect(isSafeHttpUrl("")).toBe(false);
  });
});

describe("CreateShowSchema", () => {
  it("accepts placeholder show", () => {
    const result = CreateShowSchema.safeParse({
      title: "January show",
      starts_at: "2027-01-15T19:00",
    });
    expect(result.success).toBe(true);
  });

  it("rejects empty title", () => {
    const result = CreateShowSchema.safeParse({
      title: "",
      starts_at: "2027-01-15T19:00",
    });
    expect(result.success).toBe(false);
  });

  it("rejects javascript ticket_url", () => {
    const result = CreateShowSchema.safeParse({
      title: "Show",
      starts_at: "2027-01-15T19:00",
      ticket_url: "javascript:alert(1)",
    });
    expect(result.success).toBe(false);
  });

  it("rejects javascript image_url", () => {
    const result = CreateShowSchema.safeParse({
      title: "Show",
      starts_at: "2027-01-15T19:00",
      image_url: "javascript:alert(1)",
    });
    expect(result.success).toBe(false);
  });
});

describe("EventMediaUploadSchema", () => {
  it("accepts valid PNG <= 8MB", () => {
    const result = EventMediaUploadSchema.safeParse({
      kind: "flyer",
      name: "flyer.png",
      type: "image/png",
      size: 1024 * 1024,
    });
    expect(result.success).toBe(true);
  });

  it("rejects SVG", () => {
    const result = EventMediaUploadSchema.safeParse({
      kind: "flyer",
      name: "flyer.svg",
      type: "image/svg+xml",
      size: 1024,
    });
    expect(result.success).toBe(false);
  });

  it("rejects > 8MB", () => {
    const result = EventMediaUploadSchema.safeParse({
      kind: "flyer",
      name: "big.png",
      type: "image/png",
      size: 9 * 1024 * 1024,
    });
    expect(result.success).toBe(false);
  });
});

describe("AddManagerSchema", () => {
  it("lowercases and trims email", () => {
    const result = AddManagerSchema.safeParse({ email: "  USER@Example.COM  " });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe("user@example.com");
    }
  });

  it("rejects invalid email", () => {
    const result = AddManagerSchema.safeParse({ email: "not-an-email" });
    expect(result.success).toBe(false);
  });
});
