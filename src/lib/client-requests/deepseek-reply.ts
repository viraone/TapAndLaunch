export interface ParsedDeepSeekAnswer {
  notes: string;
  reply: string | null;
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
