import { describe, it, expect } from "vitest";
import {
  parseDeepSeekAnswer,
  stripSimpleMarkdown,
  buildDeepSeekQuoteText,
  buildDeepSeekQuotePrompt,
  attachQuoteToDeepSeekBody,
  findDraftPlaceholders,
  formatQuotedMessagesText,
  buildTodoFromQuotes,
  QuotedMessageItem,
  getPlaceholderKind,
  fillDraftPlaceholder,
  insertSnippetAtCursor,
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

  it("formats qwen-spec prompt correctly", () => {
    const result = buildDeepSeekQuotePrompt("qwen-spec", "Quote text", "John", 1000);
    expect(result).toContain("Mac Studio");
    expect(result).toContain("Qwen");
    expect(result).toContain("Zod");
    expect(result).toContain("min-h-11");
    expect(result).toContain("Quote text");
  });

  it("clips qwen-spec prompt when it exceeds maxLen", () => {
    const longQuote = "A".repeat(100);
    const result = buildDeepSeekQuotePrompt("qwen-spec", longQuote, "John", 50);
    expect(result.length).toBeLessThanOrEqual(50);
    expect(result).toContain("Mac Studio");
  });

  it("formats clarify prompt correctly", () => {
    const result = buildDeepSeekQuotePrompt("clarify", "Quote text", "John", 1000);
    expect(result).toContain("clarifying questions");
    expect(result).toContain("John");
    expect(result).toContain("Quote text");
  });

  it("formats reply prompt with casual tone", () => {
    const result = buildDeepSeekQuotePrompt("reply", "Quote text", "John", 1000, "casual");
    expect(result).toContain("casual, relaxed, friendly reply");
    expect(result).toContain("John");
    expect(result).toContain("Quote text");
  });

  it("formats reply prompt with short tone", () => {
    const result = buildDeepSeekQuotePrompt("reply", "Quote text", "John", 1000, "short");
    expect(result).toContain("very short (1 sentence max) reply");
    expect(result).toContain("John");
    expect(result).toContain("Quote text");
  });

  it("formats reply prompt with firm tone", () => {
    const result = buildDeepSeekQuotePrompt("reply", "Quote text", "John", 1000, "firm");
    expect(result).toContain("polite, clear, firm reply");
    expect(result).toContain("setting expectations");
    expect(result).toContain("John");
    expect(result).toContain("Quote text");
  });

  it("formats reply prompt with default tone when no tone arg provided", () => {
    const result = buildDeepSeekQuotePrompt("reply", "Quote text", "John", 1000);
    expect(result).toBe('Draft a short, friendly reply to John about this message:\n\n"Quote text"');
  });
});

describe("formatQuotedMessagesText", () => {
  it("returns empty string for empty array", () => {
    expect(formatQuotedMessagesText([])).toBe("");
  });

  it("returns trimmed text for single item without numbering", () => {
    const quotes: QuotedMessageItem[] = [{ id: "1", text: "  Hello  " }];
    expect(formatQuotedMessagesText(quotes)).toBe("Hello");
  });

  it("returns numbered items for multiple items", () => {
    const quotes: QuotedMessageItem[] = [
      { id: "1", text: "First" },
      { id: "2", text: "Second" },
    ];
    expect(formatQuotedMessagesText(quotes)).toBe("1. First\n\n2. Second");
  });
});

describe("buildTodoFromQuotes", () => {
  it("returns fallback title and null note for empty quotes", () => {
    const result = buildTodoFromQuotes([], "John");
    expect(result.title).toBe("Follow up with John");
    expect(result.note).toBeNull();
  });

  it("returns short single message title and null note", () => {
    const quotes: QuotedMessageItem[] = [{ id: "1", text: "Short message" }];
    const result = buildTodoFromQuotes(quotes, "John");
    expect(result.title).toBe("Short message");
    expect(result.note).toBeNull();
  });

  it("clips long single message title on word boundary and populates note", () => {
    const longText = "This is a very long message that definitely exceeds seventy six characters in length and should be clipped properly.";
    const quotes: QuotedMessageItem[] = [{ id: "1", text: longText }];
    const result = buildTodoFromQuotes(quotes, "John");
    expect(result.title.endsWith("…")).toBe(true);
    expect(result.title.length).toBeLessThanOrEqual(77);
    expect(result.note).not.toBeNull();
    expect(result.note!.length).toBeLessThanOrEqual(500);
  });

  it("strips leading numbering from multi-message and caps note at 500 chars", () => {
    const quotes: QuotedMessageItem[] = [
      { id: "1", text: "First message" },
      { id: "2", text: "Second message" },
    ];
    const result = buildTodoFromQuotes(quotes, "John");
    expect(result.title).toBe("First message");
    expect(result.note).not.toBeNull();
    expect(result.note!.length).toBeLessThanOrEqual(500);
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

describe("getPlaceholderKind", () => {
  it("returns email for [your email]", () => {
    expect(getPlaceholderKind("[your email]")).toBe("email");
  });

  it("returns email for [e-mail]", () => {
    expect(getPlaceholderKind("[e-mail]")).toBe("email");
  });

  it("returns phone for [phone number]", () => {
    expect(getPlaceholderKind("[phone number]")).toBe("phone");
  });

  it("returns phone for [your number]", () => {
    expect(getPlaceholderKind("[your number]")).toBe("phone");
  });

  it("returns other for [price]", () => {
    expect(getPlaceholderKind("[price]")).toBe("other");
  });

  it("returns other for [date]", () => {
    expect(getPlaceholderKind("[date]")).toBe("other");
  });
});

describe("fillDraftPlaceholder", () => {
  it("replaces case-insensitively", () => {
    const text = "Hello [Name], welcome [name]!";
    const result = fillDraftPlaceholder(text, "[Name]", "John");
    expect(result).toBe("Hello John, welcome John!");
  });

  it("handles special chars like $100 in replacement", () => {
    const text = "Price: [price]";
    const result = fillDraftPlaceholder(text, "[price]", "$100");
    expect(result).toBe("Price: $100");
  });

  it("replaces multiple occurrences", () => {
    const text = "[x] and [X] and [x]";
    const result = fillDraftPlaceholder(text, "[x]", "y");
    expect(result).toBe("y and y and y");
  });

  it("leaves text unchanged on empty value", () => {
    const text = "Hello [Name]";
    const result = fillDraftPlaceholder(text, "[Name]", "   ");
    expect(result).toBe("Hello [Name]");
  });
});

describe("insertSnippetAtCursor", () => {
  it("appends with smart space when selection is null", () => {
    const result = insertSnippetAtCursor("Hello", "world", null, null);
    expect(result.next).toBe("Hello world");
    expect(result.cursor).toBe(11);
  });

  it("appends without space when text ends in whitespace", () => {
    const result = insertSnippetAtCursor("Hello ", "world", null, null);
    expect(result.next).toBe("Hello world");
    expect(result.cursor).toBe(11);
  });

  it("inserts mid-sentence with smart spacing", () => {
    const result = insertSnippetAtCursor("Hello world", "beautiful", 6, 6);
    expect(result.next).toBe("Hello beautiful world");
    expect(result.cursor).toBe(16);
  });

  it("avoids double spaces when before ends with space", () => {
    const result = insertSnippetAtCursor("Hello ", "world", 6, 6);
    expect(result.next).toBe("Hello world");
    expect(result.cursor).toBe(11);
  });

  it("avoids double spaces when after starts with space", () => {
    const result = insertSnippetAtCursor("Hello world", "beautiful", 6, 6);
    // before is "Hello ", after is " world"
    // prefix is "" (before ends with space)
    // suffix is "" (after starts with space)
    // inserted is "beautiful"
    // next is "Hello beautiful world"
    expect(result.next).toBe("Hello beautiful world");
    expect(result.cursor).toBe(16);
  });
});
