import { describe, it, expect } from "vitest";
import {
  parseDeepSeekAnswer,
  stripSimpleMarkdown,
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
