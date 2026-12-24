/**
 * The hosts' lineup helper: a whole lineup pasted in one go (one comic per line, minutes optional).
 * `parseLineupPaste` reads the text; `planLineupPaste` works out what would change so the host can
 * confirm before anything is saved. Pure: no network, no clock.
 */

import { z } from "zod";
import { matchComic } from "./ai-commands";

export const PastedEntrySchema = z.object({
  name: z.string().min(1).max(80),
  /** null keeps the comic's current set length (a new comic gets the usual one). */
  minutes: z.number().int().min(1).max(60).nullable(),
});
export const PastedLineupSchema = z.array(PastedEntrySchema).min(1).max(60);
export type PastedEntry = z.infer<typeof PastedEntrySchema>;

const NAME_OK = /^\p{L}[\p{L}\p{M}\d'’.\- ]*$/u;
const MINUTES = /^(\d{1,2})\s*(?:minutes|mins|min|m)?\.?$/i;

/** A minutes cell: 1 to 60 gives the number, a number outside that gives "bad", anything else null. */
function readMinutes(raw: string): number | "bad" | null {
  const found = MINUTES.exec(raw.trim());
  if (!found) return null;
  const n = Number(found[1]);
  return n >= 1 && n <= 60 ? n : "bad";
}

/** Three or more lines, each a comic's name with optional minutes; null when the text is not a list. */
export function parseLineupPaste(text: string): PastedEntry[] | null {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "");
  if (lines.length < 3 || lines.length > 60) return null;
  const entries: PastedEntry[] = [];
  for (const line of lines) {
    let name = "";
    let minutes: number | null = null;
    if (line.includes("\t")) {
      const cols = line.split("\t").map((col) => col.trim());
      if (cols.length > 1 && /^\d{1,2}[.)]?$/.test(cols[0] ?? "")) cols.shift();
      name = cols[0] ?? "";
      const read = readMinutes(cols[1] ?? "");
      if (read === "bad") return null;
      minutes = read;
    } else {
      const rest = line.replace(/^\d{1,2}[.)]\s+/, "");
      const tail = /^(.*?)[\s,:–—-]+(\d{1,2}\s*(?:minutes|mins|min|m)?\.?)$/i.exec(rest);
      if (tail) {
        const read = readMinutes(tail[2] ?? "");
        if (read === "bad") return null;
        name = tail[1] ?? "";
        minutes = read;
      } else {
        name = rest;
      }
    }
    name = name.trim().replace(/\s+/g, " ");
    if (name.length < 2 || name.length > 60 || !NAME_OK.test(name)) return null;
    entries.push({ name, minutes });
  }
  return entries;
}

export interface PasteRow {
  name: string;
  /** null: a new comic with no minutes given, so the sheet's usual set length. */
  minutes: number | null;
  isNew: boolean;
  /** The comic's old spot (1 is first) when they move; null when they keep their place. */
  movedFrom: number | null;
  /** The old minutes when the set length changes; null when it stays. */
  minutesFrom: number | null;
  /** The hosts' row: always first. */
  fixed: boolean;
}

export interface PastePlan {
  /** The lineup as it will be, in order. */
  rows: PasteRow[];
  /** What to send to the server: the pasted comics with their real names, in the pasted order. */
  entries: PastedEntry[];
  /** Comics on the lineup that the list leaves out: they stay, after the listed ones. */
  notInList: string[];
  /** Sentences for the host; any problem means the list cannot be saved yet. */
  problems: string[];
  /** How many rows are new, moved, or get a new set length. */
  changes: number;
}

const key = (s: string): string => s.trim().replace(/\s+/g, " ").toLowerCase();

const minutesOf = (setLength: string): number | null => {
  const found = /\d+/.exec(setLength);
  return found ? Number(found[0]) : null;
};

/** Indexes into `seq` of one longest strictly increasing run: the comics who keep their order. */
function keepers(seq: number[]): Set<number> {
  const len = seq.map(() => 1);
  const prev = seq.map(() => -1);
  let best = -1;
  for (let i = 0; i < seq.length; i++) {
    for (let j = 0; j < i; j++) {
      if (seq[j]! < seq[i]! && len[j]! + 1 > len[i]!) {
        len[i] = len[j]! + 1;
        prev[i] = j;
      }
    }
    if (best === -1 || len[i]! > len[best]!) best = i;
  }
  const keep = new Set<number>();
  for (let i = best; i !== -1; i = prev[i]!) keep.add(i);
  return keep;
}

export function planLineupPaste(
  pasted: PastedEntry[],
  lineup: { name: string; set_length: string }[],
  hostRow: boolean,
): PastePlan {
  const problems: string[] = [];
  const entries: PastedEntry[] = [];
  const seen = new Set<string>();
  for (const entry of pasted) {
    const match = matchComic(entry.name, lineup);
    if (match.kind === "many") {
      problems.push(`${entry.name} matches more than one comic: ${match.names.join(", ")}. Use the full name.`);
      continue;
    }
    const name = match.kind === "one" ? match.name : entry.name;
    if (seen.has(key(name))) {
      problems.push(`${name} is in your list twice.`);
      continue;
    }
    seen.add(key(name));
    entries.push({ name, minutes: entry.minutes });
  }

  const oldIndex = new Map<string, number>();
  lineup.forEach((row, i) => oldIndex.set(key(row.name), i));
  const fixedKey = hostRow && lineup[0] ? key(lineup[0].name) : null;

  const drafts: { name: string; old: number | null; given: number | null }[] = [];
  if (fixedKey !== null) {
    const hosts = entries.find((entry) => key(entry.name) === fixedKey);
    drafts.push({ name: lineup[0]!.name, old: 0, given: hosts ? hosts.minutes : null });
  }
  for (const entry of entries) {
    if (key(entry.name) === fixedKey) continue;
    drafts.push({ name: entry.name, old: oldIndex.get(key(entry.name)) ?? null, given: entry.minutes });
  }
  const notInList: string[] = [];
  lineup.forEach((row, i) => {
    const k = key(row.name);
    if (k === fixedKey || seen.has(k)) return;
    notInList.push(row.name);
    drafts.push({ name: row.name, old: i, given: null });
  });

  const olds: { at: number; old: number }[] = [];
  drafts.forEach((draft, at) => {
    if (draft.old !== null) olds.push({ at, old: draft.old });
  });
  const kept = keepers(olds.map((x) => x.old));
  const stays = new Set<number>(olds.filter((_, n) => kept.has(n)).map((x) => x.at));

  const rows: PasteRow[] = drafts.map((draft, at) => {
    const current = draft.old === null ? null : minutesOf(lineup[draft.old]!.set_length);
    const fixed = fixedKey !== null && at === 0;
    return {
      name: draft.name,
      minutes: draft.given ?? current,
      isNew: draft.old === null,
      movedFrom: draft.old === null || fixed || stays.has(at) ? null : draft.old + 1,
      minutesFrom: draft.old !== null && draft.given !== null && current !== draft.given ? current : null,
      fixed,
    };
  });
  const changes = rows.filter((row) => row.isNew || row.movedFrom !== null || row.minutesFrom !== null).length;
  return { rows, entries, notInList, problems, changes };
}
