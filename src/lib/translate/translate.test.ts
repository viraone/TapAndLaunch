import { describe, expect, it } from "vitest";
import {
  otherLang,
  isTranslateLang,
  TranslateBodySchema,
  translateSystemPrompt,
  imageSystemPrompt,
  parseImageAnswer,
} from "./translate";

describe("otherLang", () => {
  it("returns lo for en", () => {
    expect(otherLang("en")).toBe("lo");
  });

  it("returns en for lo", () => {
    expect(otherLang("lo")).toBe("en");
  });
});

describe("isTranslateLang", () => {
  it("returns true for en", () => {
    expect(isTranslateLang("en")).toBe(true);
  });

  it("returns true for lo", () => {
    expect(isTranslateLang("lo")).toBe(true);
  });

  it("returns false for fr", () => {
    expect(isTranslateLang("fr")).toBe(false);
  });

  it("returns false for null", () => {
    expect(isTranslateLang(null)).toBe(false);
  });
});

describe("TranslateBodySchema", () => {
  it("trims text", () => {
    const result = TranslateBodySchema.safeParse({ text: "  hello  ", from: "en" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.text).toBe("hello");
    }
  });

  it("rejects empty string", () => {
    const result = TranslateBodySchema.safeParse({ text: "", from: "en" });
    expect(result.success).toBe(false);
  });

  it("rejects whitespace-only string", () => {
    const result = TranslateBodySchema.safeParse({ text: "   ", from: "en" });
    expect(result.success).toBe(false);
  });

  it("rejects a 2001-char string", () => {
    const longText = "a".repeat(2001);
    const result = TranslateBodySchema.safeParse({ text: longText, from: "en" });
    expect(result.success).toBe(false);
  });

  it("rejects from fr", () => {
    const result = TranslateBodySchema.safeParse({ text: "hello", from: "fr" });
    expect(result.success).toBe(false);
  });
});

describe("translateSystemPrompt", () => {
  it("en prompt contains 'into natural everyday Lao'", () => {
    expect(translateSystemPrompt("en")).toContain("into natural everyday Lao");
  });

  it("lo prompt contains 'into natural everyday English'", () => {
    expect(translateSystemPrompt("lo")).toContain("into natural everyday English");
  });
});

describe("imageSystemPrompt", () => {
  it("lo prompt contains 'Read the Lao text' and 'into English'", () => {
    const prompt = imageSystemPrompt("lo");
    expect(prompt).toContain("Read the Lao text");
    expect(prompt).toContain("into English");
  });
});

describe("parseImageAnswer", () => {
  it("handles plain JSON", () => {
    const result = parseImageAnswer('{"text":"hello","translation":"sabaidee"}');
    expect(result).toEqual({ text: "hello", translation: "sabaidee" });
  });

  it("handles fenced JSON", () => {
    const result = parseImageAnswer('```json\n{"text":"hello","translation":"sabaidee"}\n```');
    expect(result).toEqual({ text: "hello", translation: "sabaidee" });
  });

  it("handles invalid text -> null", () => {
    expect(parseImageAnswer("not json at all")).toBeNull();
  });

  it("handles missing field -> null", () => {
    expect(parseImageAnswer('{"text":"hello"}')).toBeNull();
  });

  it("handles empty strings -> {text:'',translation:''}", () => {
    const result = parseImageAnswer('{"text":"","translation":""}');
    expect(result).toEqual({ text: "", translation: "" });
  });
});
