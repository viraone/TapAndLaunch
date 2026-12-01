export type ContactValues = { name: string; set: string; email: string; instagram: string; slotType: string };
export type ContactRow = ContactValues & { row: number; time: string; submitted: string };
export type ContactExpect = ContactValues & { submitted: string };
export type ContactsRequest =
  | { action: "list" }
  | { action: "update"; row: number; expect: ContactExpect; values: ContactValues }
  | { action: "add"; values: ContactValues }
  | { action: "delete"; row: number; expect: ContactExpect }
  | { action: "move"; row: number; expect: ContactExpect; to: number };
export type ContactsResult = { ok: true; start: string; rows: ContactRow[] } | { ok: false; status: number; error: string };

export function contactsUrlFor(lineupUrl: string): string | null {
  try {
    const url = new URL(lineupUrl);
    const parts = url.pathname.split("/");
    if (parts[parts.length - 1] !== "lineup-feed") return null;
    parts[parts.length - 1] = "contacts-sheet";
    url.pathname = parts.join("/");
    return url.toString();
  } catch {
    return null;
  }
}

export function valuesFor(row?: ContactRow): ContactValues {
  if (!row) return { name: "", set: "", email: "", instagram: "", slotType: "" };
  return { name: row.name, set: row.set, email: row.email, instagram: row.instagram, slotType: row.slotType };
}

export function expectFor(row: ContactRow): ContactExpect {
  return { name: row.name, set: row.set, email: row.email, instagram: row.instagram, slotType: row.slotType, submitted: row.submitted };
}

export function submittedLabel(submitted: string): string {
  if (!submitted) return "";
  const d = new Date(submitted);
  if (Number.isNaN(d.getTime())) return submitted;
  return d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export function stepSet(set: string, delta: 1 | -1): string | null {
  const current = set === "" ? 0 : Number(set);
  if (!Number.isFinite(current)) return null;
  const next = current + delta;
  if (next < 1 || next > 60) return null;
  return String(next);
}

export async function callContacts(args: {
  url: string;
  token: string;
  body: ContactsRequest;
  fetchImpl?: typeof fetch;
}): Promise<ContactsResult> {
  try {
    const response = await (args.fetchImpl ?? fetch)(args.url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${args.token}`,
      },
      body: JSON.stringify(args.body),
      signal: AbortSignal.timeout(20000),
    });
    let json: unknown = null;
    try {
      json = await response.json();
    } catch {
      json = null;
    }
    const record = json && typeof json === "object" ? (json as Record<string, unknown>) : null;
    if (response.ok && record && record.ok === true && Array.isArray(record.rows)) {
      return { ok: true, start: String(record.start ?? ""), rows: record.rows as ContactRow[] };
    }
    return {
      ok: false,
      status: response.status,
      error: typeof record?.error === "string" ? record.error : "Could not reach the sheet",
    };
  } catch {
    return { ok: false, status: 0, error: "Could not reach the sheet" };
  }
}

export function moveFor(rows: ContactRow[], from: number, over: number, pinned: number): ContactsRequest | null {
  const oldIndex = rows.findIndex((r) => r.row === from);
  const newIndex = rows.findIndex((r) => r.row === over);
  if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return null;
  if (oldIndex < pinned || newIndex < pinned) return null;
  return { action: "move", row: rows[oldIndex].row, expect: expectFor(rows[oldIndex]), to: rows[newIndex].row };
}
