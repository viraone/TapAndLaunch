export function sheetEmbedUrl(input: string): string | null {
  const trimmed = input.trim();
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }

  if (url.protocol !== "https:" || url.hostname !== "docs.google.com") {
    return null;
  }

  const match = url.pathname.match(/^\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})(\/|$)/);
  if (!match) {
    return null;
  }

  const id = match[1];

  let gid: string | null = null;
  const hashMatch = url.hash.match(/gid=(\d+)/);
  if (hashMatch) {
    gid = hashMatch[1];
  } else {
    const paramGid = url.searchParams.get("gid");
    if (paramGid && /^\d+$/.test(paramGid)) {
      gid = paramGid;
    }
  }

  if (gid) {
    return `https://docs.google.com/spreadsheets/d/${id}/edit?rm=minimal&gid=${gid}#gid=${gid}`;
  }

  return `https://docs.google.com/spreadsheets/d/${id}/edit?rm=minimal`;
}

export const SHEET_ZOOMS = [40, 50, 60, 70, 80, 90, 100] as const;
export const DEFAULT_SHEET_ZOOM = 60;

// Reads the saved percent; anything not in SHEET_ZOOMS gives the default.
export function parseSheetZoom(saved: string | null): number {
  if (saved === null) return DEFAULT_SHEET_ZOOM;
  const n = Number(saved);
  if ((SHEET_ZOOMS as readonly number[]).includes(n)) return n;
  return DEFAULT_SHEET_ZOOM;
}

// The next size in SHEET_ZOOMS; stays put at either end.
export function stepSheetZoom(current: number, direction: 1 | -1): number {
  const idx = (SHEET_ZOOMS as readonly number[]).indexOf(current);
  if (idx === -1) return DEFAULT_SHEET_ZOOM;
  const next = idx + direction;
  if (next < 0 || next >= SHEET_ZOOMS.length) return current;
  return SHEET_ZOOMS[next];
}
