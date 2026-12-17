/**
 * One row per message the hosts' DeepSeek tab answers is written to public.openmic_ai_log. A failed write must
 * never break the host's answer, so every error here is swallowed after a console.error.
 */

/** How the tab handled one message. */
export type AiLogOutcome = "answered" | "command" | "refused" | "error";

/** One row of public.openmic_ai_log, already trimmed to the column limits. */
export type AiLogRow = {
  app_id: string;
  host_email: string;
  message: string;
  reply: string;
  command: unknown | null;
  outcome: AiLogOutcome;
  skipped: string[];
  status: string;
};

/** The slice of a Supabase-style client this file needs. */
export type AiLogClient = {
  from: (table: string) => { insert: (row: AiLogRow) => PromiseLike<{ error: unknown }> };
};

/** Cut to at most `max` characters. */
function cut(value: string, max: number): string {
  return value.length > max ? value.slice(0, max) : value;
}

/**
 * The row to insert, trimmed to the column limits: message 1000, reply 2000, status 300, host_email 320.
 * skipped keeps only string items, each cut to 80 characters, at most 30; command defaults to null; skipped
 * defaults to []; status defaults to "".
 */
export function buildAiLogRow(input: {
  appId: string;
  hostEmail: string;
  message: string;
  reply: string;
  command?: unknown | null;
  outcome: AiLogOutcome;
  skipped?: string[];
  status?: string;
}): AiLogRow {
  const skipped = Array.isArray(input.skipped)
    ? input.skipped
        .filter((item): item is string => typeof item === "string")
        .map((item) => cut(item, 80))
        .slice(0, 30)
    : [];
  return {
    app_id: input.appId,
    host_email: cut(input.hostEmail, 320),
    message: cut(input.message, 1000),
    reply: cut(input.reply, 2000),
    command: input.command === undefined ? null : input.command,
    outcome: input.outcome,
    skipped,
    status: cut(input.status ?? "", 300),
  };
}

/**
 * Write one row. A returned error or a thrown/rejected error is logged and swallowed: this never throws and
 * never breaks the host's answer.
 */
export async function logAiExchange(client: AiLogClient, row: AiLogRow): Promise<void> {
  try {
    const result = await client.from("openmic_ai_log").insert(row);
    if (result.error) {
      const message =
        result.error && typeof result.error === "object" && "message" in result.error
          ? String((result.error as { message?: unknown }).message)
          : String(result.error);
      console.error("openmic/ai-log: " + message);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("openmic/ai-log: " + message);
  }
}
