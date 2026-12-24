import { normalizeInstagramHandle } from "./validation";

export interface ComicSuggestion {
  name: string;
  instagram: string;
}

export interface ComicDirectoryResponse {
  comics?: ComicSuggestion[];
  error?: string;
}

export function parseComicDirectory(rows: unknown): ComicSuggestion[] {
  if (!Array.isArray(rows)) return [];

  const seen = new Set<string>();
  const result: ComicSuggestion[] = [];

  for (const item of rows) {
    if (item == null || typeof item !== "object") continue;

    const obj = item as Record<string, unknown>;
    const rawName = obj.name;
    const rawInstagram = obj.instagram;

    if (typeof rawName !== "string") continue;
    if (typeof rawInstagram !== "string") continue;

    const name = rawName.trim();
    if (name === "") continue;

    const handle = normalizeInstagramHandle(rawInstagram);
    if (handle == null) continue;

    const lowerHandle = handle.toLowerCase();
    if (seen.has(lowerHandle)) continue;
    seen.add(lowerHandle);

    result.push({ name, instagram: handle });
  }

  result.sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
  );

  return result;
}

export function filterComics(
  list: ComicSuggestion[],
  query: string,
  limit: number = 6
): ComicSuggestion[] {
  let q = query.trim().toLowerCase();
  while (q.startsWith("@")) {
    q = q.slice(1);
  }
  if (q === "") return [];

  const nameStartsWith: ComicSuggestion[] = [];
  const instagramStartsWith: ComicSuggestion[] = [];
  const rest: ComicSuggestion[] = [];

  for (const comic of list) {
    const nameLower = comic.name.toLowerCase();
    const instagramLower = comic.instagram.toLowerCase();

    if (nameLower.includes(q)) {
      if (nameLower.startsWith(q)) {
        nameStartsWith.push(comic);
      } else {
        rest.push(comic);
      }
    } else if (instagramLower.includes(q)) {
      if (instagramLower.startsWith(q)) {
        instagramStartsWith.push(comic);
      } else {
        rest.push(comic);
      }
    }
  }

  const ordered = [...nameStartsWith, ...instagramStartsWith, ...rest];
  return ordered.slice(0, limit);
}

export function comicDirectoryEnabled(
  appId: string,
  allowList: string | undefined
): boolean {
  if (allowList == null || allowList === "") return false;

  const ids = allowList.split(",").map((s) => s.trim());
  return ids.includes(appId);
}
