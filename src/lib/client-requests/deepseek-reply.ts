export interface ParsedDeepSeekAnswer {
  notes: string;
  reply: string | null;
}

export type DeepSeekQuoteAction = "scope" | "estimate" | "reply" | "qwen-spec" | "clarify";

export type DeepSeekReplyTone = "default" | "casual" | "short" | "firm";

export interface QuotedMessageItem {
  id: string;
  text: string;
  thumbUrl?: string | null;
}

export interface QuoteMessageInput {
  body: string;
  fileCount: number;
  aiSummary?: string | null;
}

export function buildDeepSeekQuoteText(input: QuoteMessageInput): string {
  const trimmedBody = input.body.trim();

  if (trimmedBody) {
    if (input.fileCount > 0) {
      const label = input.fileCount === 1 ? "attachment" : "attachments";
      return `${trimmedBody} (${input.fileCount} ${label})`;
    }
    return trimmedBody;
  }

  const trimmedSummary = (input.aiSummary ?? "").trim();
  if (trimmedSummary) {
    return trimmedSummary;
  }

  if (input.fileCount > 0) {
    const label = input.fileCount === 1 ? "attachment" : "attachments";
    return `[Sent ${input.fileCount} ${label}]`;
  }

  return "[Empty message]";
}

export function buildDeepSeekQuotePrompt(
  action: DeepSeekQuoteAction,
  quotedText: string,
  clientFirstName: string,
  maxLen: number,
  tone: DeepSeekReplyTone = "default"
): string {
  let lead: string;

  if (action === "scope") {
    lead = `Scope this request from ${clientFirstName} as a feature (requirements, edge cases, UI/DB notes):`;
  } else if (action === "estimate") {
    lead = `Estimate effort and complexity for this request from ${clientFirstName} (small/medium/large, steps, risks):`;
  } else if (action === "qwen-spec") {
    lead = `Write a tight, copyable coding spec for Mac Studio Qwen3.8-Flash-Next-oQ4e-mtp to build this request from ${clientFirstName}. Split into small tasks (1-2 editable files per task, ~100-150 lines max per new React component), share Zod z.input request types, list real reference files to pass, flag nullable return types, check res.ok + body.error in UI, use min-h-11 controls, and specify vitest unit tests:`;
  } else if (action === "clarify") {
    lead = `Draft 1–2 short, friendly clarifying questions for ${clientFirstName} to remove ambiguity before building this request:`;
  } else if (action === "reply") {
    if (tone === "casual") {
      lead = `Draft a casual, relaxed, friendly reply to ${clientFirstName} about this message:`;
    } else if (tone === "short") {
      lead = `Draft a very short (1 sentence max) reply to ${clientFirstName} about this message:`;
    } else if (tone === "firm") {
      lead = `Draft a polite, clear, firm reply to ${clientFirstName} setting expectations about this message:`;
    } else {
      lead = `Draft a short, friendly reply to ${clientFirstName} about this message:`;
    }
  } else {
    lead = `Draft a short, friendly reply to ${clientFirstName} about this message:`;
  }

  const available = Math.max(0, maxLen - lead.length - 8);
  const clippedQuote = quotedText.trim().slice(0, available);

  const result = `${lead}\n\n"${clippedQuote}"`;
  return result.slice(0, maxLen);
}

export function attachQuoteToDeepSeekBody(
  quoteText: string,
  userQuestion: string,
  clientFirstName: string,
  maxLen: number
): string {
  const question = userQuestion.trim();
  const prefix = `About this message from ${clientFirstName}:\n"`;
  const suffix = `"\n\n${question}`;

  const available = Math.max(0, maxLen - prefix.length - suffix.length);
  const clippedQuote = quoteText.trim().slice(0, available);

  const result = `${prefix}${clippedQuote}${suffix}`;
  return result.slice(0, maxLen);
}

export function stripSimpleMarkdown(text: string): string {
  let result = text;

  // Remove leading markdown heading hashes
  result = result.replace(/^#{1,6}\s+/gm, "");

  // Unwrap bold **text** -> text
  result = result.replace(/\*\*(.*?)\*\*/g, "$1");

  // Unwrap bold __text__ -> text
  result = result.replace(/__(.*?)__/g, "$1");

  // Unwrap inline code `text` -> text
  result = result.replace(/`(.*?)`/g, "$1");

  // Replace leading - or * bullets with •
  result = result.replace(/^(\s*)[-*]\s+/gm, "$1• ");

  // Collapse 3+ consecutive newlines to \n\n
  result = result.replace(/\n{3,}/g, "\n\n");

  // Trim
  return result.trim();
}

/**
 * Finds bracketed fill-in-the-blank placeholders like `[number or email]`, `[price]`, or `[date]`.
 * Ignores empty brackets and pure numeric citations like `[1]`, deduplicating case-insensitively.
 */
export function findDraftPlaceholders(text: string): string[] {
  const found: string[] = [];
  const seen = new Set<string>();
  const regex = /\[([^\]\n]{1,60})\]/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const inner = match[1].trim();
    if (!inner || /^\d+$/.test(inner)) continue;
    const key = inner.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(`[${inner}]`);
  }
  return found;
}

export function formatQuotedMessagesText(quotes: QuotedMessageItem[]): string {
  if (quotes.length === 0) {
    return "";
  }
  if (quotes.length === 1) {
    return quotes[0].text.trim();
  }
  return quotes
    .map((q, i) => `${i + 1}. ${q.text.trim()}`)
    .join("\n\n");
}

export function buildTodoFromQuotes(
  quotes: QuotedMessageItem[],
  clientFirstName: string
): { title: string; note: string | null } {
  const combined = formatQuotedMessagesText(quotes);

  if (!combined) {
    return {
      title: `Follow up with ${clientFirstName}`,
      note: null,
    };
  }

  const lines = combined.split("\n");
  let firstLine = "";
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed) {
      firstLine = trimmed;
      break;
    }
  }

  firstLine = firstLine.replace(/\s+/g, " ");
  firstLine = firstLine.replace(/^\d+\.\s+/, "");

  let title: string;
  if (firstLine.length <= 76) {
    title = firstLine;
  } else {
    const slice = firstLine.slice(0, 76);
    const lastSpace = slice.lastIndexOf(" ");
    if (lastSpace > 35) {
      title = slice.slice(0, lastSpace) + "…";
    } else {
      title = slice + "…";
    }
  }

  let note: string | null = null;
  if (quotes.length > 1 || combined.length > title.length) {
    note = combined.slice(0, 500);
  }

  return { title, note };
}

export type PlaceholderKind = "email" | "phone" | "other";

export function getPlaceholderKind(placeholder: string): PlaceholderKind {
  const lower = placeholder.toLowerCase();
  if (lower.includes("email") || lower.includes("e-mail")) {
    return "email";
  }
  if (/\b(phone|number|cell|mobile|tel|call|text)\b/.test(lower)) {
    return "phone";
  }
  return "other";
}

export function fillDraftPlaceholder(text: string, placeholder: string, value: string): string {
  if (!placeholder || !value.trim()) {
    return text;
  }
  const escaped = placeholder.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(escaped, "gi");
  return text.replace(regex, () => value);
}

export function insertSnippetAtCursor(
  text: string,
  snippet: string,
  selectionStart: number | null,
  selectionEnd: number | null
): { next: string; cursor: number } {
  if (selectionStart === null || selectionEnd === null) {
    let next = text;
    if (text && !/\s$/.test(text)) {
      next += " ";
    }
    next += snippet;
    return { next, cursor: next.length };
  }

  const start = selectionStart;
  const end = selectionEnd;
  const before = text.slice(0, start);
  const after = text.slice(end);

  let prefix = "";
  if (before && !/[\s(\n]$/.test(before)) {
    prefix = " ";
  }

  let suffix = "";
  if (after && !/^[\s.,!?)\n]/.test(after)) {
    suffix = " ";
  }

  const inserted = prefix + snippet + suffix;
  const next = before + inserted + after;
  const cursor = before.length + inserted.length;

  return { next, cursor };
}

export function parseDeepSeekAnswer(raw: string): ParsedDeepSeekAnswer {
  const match = raw.match(/<<<REPLY>>>([\s\S]*?)<<<END>>>/i);

  if (match) {
    let replyRaw = match[1].trim();

    // Strip accidental bold/inline-code markdown from replyRaw
    replyRaw = replyRaw.replace(/\*\*(.*?)\*\*/g, "$1");
    replyRaw = replyRaw.replace(/__(.*?)__/g, "$1");
    replyRaw = replyRaw.replace(/`(.*?)`/g, "$1");
    replyRaw = replyRaw.trim();

    // Trim wrapping straight/curly quotes ONLY if the entire string starts and ends with matching quotes
    if (
      (replyRaw.startsWith('"') && replyRaw.endsWith('"')) ||
      (replyRaw.startsWith('“') && replyRaw.endsWith('”'))
    ) {
      replyRaw = replyRaw.slice(1, -1).trim();
    }

    const reply = replyRaw ? replyRaw : null;

    const matchIndex = match.index ?? 0;
    const notes = (
      raw.slice(0, matchIndex) +
      raw.slice(matchIndex + match[0].length)
    )
      .replace(/\n{3,}/g, "\n\n")
      .trim();

    return { notes, reply };
  }

  return { notes: raw.trim(), reply: null };
}
