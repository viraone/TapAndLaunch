import { parseCsv } from "./votes";

export const INSTAGRAM_SHEET_CSV_URL = "https://docs.google.com/spreadsheets/d/1CiqV18PMOPVienqn4HrqMVuMkxXX4bDJd08HATQk8gU/export?format=csv&gid=0";

export function instagramNameKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

export function parseInstagramHandles(csv: string): Record<string, string> {
  const rows = parseCsv(csv);
  const header = (rows[0] ?? []).map((cell) => cell.trim().toUpperCase());
  const nameAt = header.indexOf("NAME");
  const instagramAt = header.indexOf("INSTAGRAM");
  if (nameAt < 0 || instagramAt < 0) return {};
  const handles: Record<string, string> = {};
  for (const row of rows.slice(1)) {
    const name = (row[nameAt] ?? "").trim();
    const instagram = (row[instagramAt] ?? "").trim();
    if (!name || !instagram || /^@*\s*(n\/?a|n\.a\.?|none|no|-+)$/i.test(instagram)) continue;
    handles[instagramNameKey(name)] = instagram;
  }
  return handles;
}

export async function fetchInstagramHandles(): Promise<Record<string, string>> {
  try {
    const response = await fetch(INSTAGRAM_SHEET_CSV_URL, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return {};
    return parseInstagramHandles(await response.text());
  } catch {
    return {};
  }
}
