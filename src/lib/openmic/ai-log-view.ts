export type AiLogKind = "change" | "not-changed" | "failed" | "question" | "sheet";
export type AiLogRecord = { id: number; created_at: string; host_email: string; message: string; reply: string; command: unknown; outcome: string };
export type SheetLogRecord = { id: number; created_at: string; changes: unknown };
export type AiLogEntry = { id: number; at: string; who: string; asked: string; answer: string; kind: AiLogKind };
export type AiLogRequestBody = { token: string; check?: boolean };
export type AiLogCheckBody = { allowed: boolean };
export type AiLogResponseBody = { entries: AiLogEntry[] };

export function isLogViewer(hostEmail: string | null | undefined, ownerEmail: string | null | undefined): boolean {
  if (hostEmail == null || ownerEmail == null) {
    return false;
  }
  const host = hostEmail.trim();
  const owner = ownerEmail.trim();
  if (host === "" || owner === "") {
    return false;
  }
  return host.toLowerCase() === owner.toLowerCase();
}

export function aiLogKind(outcome: string, command: unknown): AiLogKind {
  if (outcome === "command") {
    if (
      command !== null &&
      typeof command === "object" &&
      (command as Record<string, unknown>).type === "undo"
    ) {
      return "not-changed";
    }
    return "change";
  }
  if (outcome === "refused") {
    return "not-changed";
  }
  if (outcome === "error") {
    return "failed";
  }
  return "question";
}

export function toAiLogEntries(rows: AiLogRecord[], names: Record<string, string>): AiLogEntry[] {
  return rows.map((row) => ({
    id: row.id,
    at: row.created_at,
    who: names[row.host_email.toLowerCase()] ?? row.host_email,
    asked: row.message,
    answer: row.reply,
    kind: aiLogKind(row.outcome, row.command),
  }));
}

export function toSheetLogEntries(rows: SheetLogRecord[]): AiLogEntry[] {
  const entries: AiLogEntry[] = [];
  for (const row of rows) {
    if (!Array.isArray(row.changes)) continue;
    const strings = row.changes.filter((c): c is string => typeof c === "string");
    if (strings.length === 0) continue;
    entries.push({
      id: -row.id,
      at: row.created_at,
      who: "Google Sheet",
      asked: strings.join("\n"),
      answer: "",
      kind: "sheet",
    });
  }
  return entries;
}

export function mergeLogEntries(a: AiLogEntry[], b: AiLogEntry[], limit: number): AiLogEntry[] {
  return [...a, ...b]
    .sort((x, y) => Date.parse(y.at) - Date.parse(x.at))
    .slice(0, limit);
}

export function formatLogTime(iso: string): string {
  if (isNaN(new Date(iso).getTime())) {
    return "";
  }
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}
