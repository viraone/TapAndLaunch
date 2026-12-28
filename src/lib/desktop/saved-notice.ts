export type SavedFile = { name: string; folder: string };

export function parseSavedNotice(body: string): SavedFile[] | null {
  const lines = body
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length === 0) {
    return null;
  }

  const prefix = "Saved to ";
  const results: SavedFile[] = [];

  for (const line of lines) {
    if (!line.startsWith("Saved to Desktop/")) {
      return null;
    }

    const path = line.slice(prefix.length);
    const lastSlash = path.lastIndexOf("/");

    if (lastSlash === -1) {
      return null;
    }

    const name = path.slice(lastSlash + 1);
    const folder = path.slice(0, lastSlash);

    if (name.length === 0) {
      return null;
    }

    results.push({ name, folder });
  }

  return results;
}
