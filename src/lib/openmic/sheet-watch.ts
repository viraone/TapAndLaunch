import { parseCsv } from "./votes";

export type SheetRow = {
  row: number;
  name: string;
  set: string;
  email: string;
  instagram: string;
  slotType: string;
  submitted: string;
};

export type SheetSnapshot = {
  start: string;
  rows: SheetRow[];
};

type TextField = "set" | "email" | "instagram" | "slotType";

const FIELD_LABELS: [TextField, string][] = [
  ["set", "set"],
  ["email", "email"],
  ["instagram", "Instagram"],
  ["slotType", "slot type"],
];

function display(value: string): string {
  if (value === "") return "(blank)";
  if (value.length > 60) return value.slice(0, 60) + "...";
  return value;
}

export function parseSheetSnapshot(csv: string): SheetSnapshot | null {
  const rows = parseCsv(csv);
  if (rows.length === 0) return null;

  const header = rows[0]!;
  const colMap: Record<string, number> = {};
  for (let i = 0; i < header.length; i++) {
    const h = (header[i] ?? "").trim().toUpperCase();
    if (h && !(h in colMap)) colMap[h] = i;
  }

  if (!("NAME" in colMap) || !("SET" in colMap)) return null;

  let start = "";
  if ("START" in colMap) {
    const startIdx = colMap["START"]!;
    start = (header[startIdx + 1] ?? "").trim();
  }

  const result: SheetRow[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i]!;
    const name = (r[colMap["NAME"]!] ?? "").trim();
    if (name === "") continue;

    result.push({
      row: i + 1,
      name,
      set: (r[colMap["SET"]!] ?? "").trim(),
      email: ("EMAIL" in colMap ? (r[colMap["EMAIL"]!] ?? "") : "").trim(),
      instagram: ("INSTAGRAM" in colMap ? (r[colMap["INSTAGRAM"]!] ?? "") : "").trim(),
      slotType: ("SLOT TYPE" in colMap ? (r[colMap["SLOT TYPE"]!] ?? "") : "").trim(),
      submitted: ("TIME SUBMITTED" in colMap ? (r[colMap["TIME SUBMITTED"]!] ?? "") : "").trim(),
    });
  }

  return { start, rows: result };
}

type KeyedRow = { key: string; row: SheetRow };

function buildKeyedRows(rows: SheetRow[]): KeyedRow[] {
  const counts = new Map<string, number>();
  return rows.map((r) => {
    const lower = r.name.toLowerCase();
    const n = counts.get(lower) ?? 0;
    counts.set(lower, n + 1);
    return { key: `${lower}#${n}`, row: r };
  });
}

function lisIndices(arr: number[]): Set<number> {
  const n = arr.length;
  if (n === 0) return new Set();
  const dp = new Array(n).fill(1);
  const parent = new Array(n).fill(-1);
  let bestEnd = 0;
  for (let i = 1; i < n; i++) {
    for (let j = 0; j < i; j++) {
      if (arr[j]! < arr[i]! && dp[j]! + 1 > dp[i]!) {
        dp[i] = dp[j]! + 1;
        parent[i] = j;
      }
    }
    if (dp[i]! > dp[bestEnd]!) bestEnd = i;
  }
  const result = new Set<number>();
  let cur = bestEnd;
  while (cur !== -1) {
    result.add(cur);
    cur = parent[cur]!;
  }
  return result;
}

export function describeSheetChanges(before: SheetSnapshot, after: SheetSnapshot): string[] {
  const lines: string[] = [];

  if (before.start !== after.start) {
    lines.push(`Start time changed from ${display(before.start)} to ${display(after.start)}`);
  }

  const beforeKeyed = buildKeyedRows(before.rows);
  const afterKeyed = buildKeyedRows(after.rows);

  const beforeMap = new Map<string, KeyedRow>();
  for (const kr of beforeKeyed) beforeMap.set(kr.key, kr);
  const afterMap = new Map<string, KeyedRow>();
  for (const kr of afterKeyed) afterMap.set(kr.key, kr);

  const matched = new Map<string, { before: KeyedRow; after: KeyedRow }>();
  const unmatchedBefore = new Map<string, KeyedRow>();
  const unmatchedAfter = new Map<string, KeyedRow>();

  for (const [key, kr] of afterMap) {
    const bkr = beforeMap.get(key);
    if (bkr) {
      matched.set(key, { before: bkr, after: kr });
    } else {
      unmatchedAfter.set(key, kr);
    }
  }
  for (const [key, kr] of beforeMap) {
    if (!afterMap.has(key)) {
      unmatchedBefore.set(key, kr);
    }
  }

  const stillUnmatchedBefore = new Map(unmatchedBefore);
  const stillUnmatchedAfter = new Map(unmatchedAfter);

  for (const [aKey, akr] of stillUnmatchedAfter) {
    for (const [bKey, bkr] of stillUnmatchedBefore) {
      if (bkr.row.row === akr.row.row) {
        matched.set(akr.key, { before: bkr, after: akr });
        stillUnmatchedBefore.delete(bKey);
        stillUnmatchedAfter.delete(aKey);
        lines.push(`Row ${bkr.row.row}: name changed from ${display(bkr.row.name)} to ${display(akr.row.name)}`);
        break;
      }
    }
  }

  for (const [, bkr] of stillUnmatchedBefore) {
    lines.push(`Removed ${display(bkr.row.name)} (was row ${bkr.row.row})`);
  }

  for (const [, akr] of stillUnmatchedAfter) {
    lines.push(`Added ${display(akr.row.name)} (row ${akr.row.row})`);
  }

  for (const akr of afterKeyed) {
    const pair = matched.get(akr.key);
    if (!pair) continue;
    const b = pair.before.row;
    const a = pair.after.row;
    for (const [field, label] of FIELD_LABELS) {
      if (b[field] !== a[field]) {
        lines.push(`${display(a.name)} (row ${a.row}): ${label} changed from ${display(b[field])} to ${display(a[field])}`);
      }
    }
    if (b.submitted !== a.submitted) {
      lines.push(`${display(a.name)} (row ${a.row}): time submitted changed`);
    }
  }

  const matchedAfterOrdered = afterKeyed.filter((kr) => matched.has(kr.key));
  const beforeRowNums = matchedAfterOrdered.map((kr) => matched.get(kr.key)!.before.row.row);
  const inLis = lisIndices(beforeRowNums);

  for (let i = 0; i < matchedAfterOrdered.length; i++) {
    if (inLis.has(i)) continue;
    const akr = matchedAfterOrdered[i]!;
    const pair = matched.get(akr.key)!;
    if (pair.before.row.name.toLowerCase() !== pair.after.row.name.toLowerCase()) continue;
    lines.push(`${display(akr.row.name)} moved from row ${pair.before.row.row} to row ${akr.row.row}`);
  }

  if (lines.length > 40) {
    const remaining = lines.length - 40;
    return [...lines.slice(0, 40), `and ${remaining} more changes`];
  }

  return lines;
}
