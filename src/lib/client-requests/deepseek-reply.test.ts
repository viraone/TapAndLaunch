import { describe, it, expect } from "vitest";
import {
  parseDeepSeekAnswer,
  stripSimpleMarkdown,
  buildDeepSeekQuoteText,
  buildDeepSeekQuotePrompt,
  attachQuoteToDeepSeekBody,
  findDraftPlaceholders,
} from "./deepseek-reply";

describe("parseDeepSeekAnswer", () => {
  it("splits notes and <<<REPLY>>> ... <<<END>>> cleanly (case-insensitive tags)", () => {
    const raw = "Some notes here\n<<<reply>>>\nHello world\n<<<end>>>\nMore notes";
    const result = parseDeepSeekAnswer(raw);
    expect(result.notes).toBe("Some notes here\n\nMore notes");
    expect(result.reply).toBe("Hello world");
  });

  it("strips accidental **, backticks, and wrapping quotes from extracted reply", () => {
    const raw = "Notes\n<<<REPLY>>>\n\"**Hello** `world`\"\n<<<END>>>";
    const result = parseDeepSeekAnswer(raw);
    expect(result.reply).toBe("Hello world");
  });

  it("returns { notes: raw.trim(), reply: null } when no <<<REPLY>>> block is present", () => {
    const raw = "  Just some old message with notes  ";
    const result = parseDeepSeekAnswer(raw);
    expect(result.notes).toBe("Just some old message with notes");
    expect(result.reply).toBeNull();
  });

  it("returns reply: null when <<<REPLY>>>   <<<END>>> is empty", () => {
    const raw = "Notes\n<<<REPLY>>>   <<<END>>>";
    const result = parseDeepSeekAnswer(raw);
    expect(result.reply).toBeNull();
  });
});

describe("stripSimpleMarkdown", () => {
  it("cleans ## Heading, **bold**, `code`, and - bullet lines cleanly while keeping normal punctuation and apostrophes", () => {
    const input = "## Heading\n**bold** text\n`code` snippet\n- bullet point\nIt's fine.";
    const result = stripSimpleMarkdown(input);
    expect(result).toBe("Heading\nbold text\ncode snippet\n• bullet point\nIt's fine.");
  });
});

describe("buildDeepSeekQuoteText", () => {
  it("returns trimmed body when no files and no summary", () => {
    const result = buildDeepSeekQuoteText({ body: "  Hello  ", fileCount: 0 });
    expect(result).toBe("Hello");
  });

  it("returns body with singular attachment label when fileCount is 1", () => {
    const result = buildDeepSeekQuoteText({ body: "Hello", fileCount: 1 });
    expect(result).toBe("Hello (1 attachment)");
  });

  it("returns body with plural attachment label when fileCount is 2", () => {
    const result = buildDeepSeekQuoteText({ body: "Hello", fileCount: 2 });
    expect(result).toBe("Hello (2 attachments)");
  });

  it("falls back to aiSummary when body is empty", () => {
    const result = buildDeepSeekQuoteText({ body: "  ", fileCount: 0, aiSummary: "  Summary  " });
    expect(result).toBe("Summary");
  });

  it("falls back to singular attachment label when body is empty and fileCount is 1", () => {
    const result = buildDeepSeekQuoteText({ body: "", fileCount: 1 });
    expect(result).toBe("[Sent 1 attachment]");
  });

  it("falls back to plural attachment label when body is empty and fileCount is 2", () => {
    const result = buildDeepSeekQuoteText({ body: "", fileCount: 2 });
    expect(result).toBe("[Sent 2 attachments]");
  });

  it("returns [Empty message] when body, summary, and files are all empty", () => {
    const result = buildDeepSeekQuoteText({ body: "", fileCount: 0 });
    expect(result).toBe("[Empty message]");
  });
});

describe("buildDeepSeekQuotePrompt", () => {
  it("formats scope prompt correctly", () => {
    const result = buildDeepSeekQuotePrompt("scope", "Quote text", "John", 1000);
    expect(result).toBe('Scope this request from John as a feature (requirements, edge cases, UI/DB notes):\n\n"Quote text"');
  });

  it("formats estimate prompt correctly", () => {
    const result = buildDeepSeekQuotePrompt("estimate", "Quote text", "John", 1000);
    expect(result).toBe('Estimate effort and complexity for this request from John (small/medium/large, steps, risks):\n\n"Quote text"');
  });

  it("formats reply prompt correctly", () => {
    const result = buildDeepSeekQuotePrompt("reply", "Quote text", "John", 1000);
    expect(result).toBe('Draft a short, friendly reply to John about this message:\n\n"Quote text"');
  });

  it("clips quote when it exceeds maxLen", () => {
    const longQuote = "A".repeat(100);
    const result = buildDeepSeekQuotePrompt("reply", longQuote, "John", 50);
    expect(result.length).toBeLessThanOrEqual(50);
    expect(result).toContain("Draft a short, friendly reply to John");
  });
});

describe("attachQuoteToDeepSeekBody", () => {
  it("combines quote and question cleanly", () => {
    const result = attachQuoteToDeepSeekBody("Quote", "Question", "John", 1000);
    expect(result).toBe('About this message from John:\n"Quote"\n\nQuestion');
  });

  it("clips quote to respect maxLen", () => {
    const longQuote = "A".repeat(100);
    const result = attachQuoteToDeepSeekBody(longQuote, "Q", "John", 50);
    expect(result.length).toBeLessThanOrEqual(50);
    expect(result).toContain("About this message from John:");
    expect(result).toContain('"AAAA');
    expect(result).toContain("\n\nQ");
  });
});

describe("findDraftPlaceholders", () => {
  it("returns [] when no brackets exist", () => {
    expect(findDraftPlaceholders("Hello world")).toEqual([]);
  });

  it("detects [number or email], [price], [date]", () => {
    const text = "Please provide [number or email], [price], and [date].";
    expect(findDraftPlaceholders(text)).toEqual(["[number or email]", "[price]", "[date]"]);
  });

  it("ignores empty [] and pure numbers like [1]", () => {
    const text = "Empty [] and number [1] should be ignored.";
    expect(findDraftPlaceholders(text)).toEqual([]);
  });

  it("deduplicates case-insensitively", () => {
    const text = "Check [Date] and [date] again.";
    expect(findDraftPlaceholders(text)).toEqual(["[Date]"]);
  });

  it("ignores multi-line brackets or very long (>60 char) bracket spans", () => {
    const multiLine = "Start [line1\nline2] end";
    expect(findDraftPlaceholders(multiLine)).toEqual([]);

    const longSpan = "[" + "a".repeat(61) + "]";
    expect(findDraftPlaceholders(longSpan)).toEqual([]);
  });
});
