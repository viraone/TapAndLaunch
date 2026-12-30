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
