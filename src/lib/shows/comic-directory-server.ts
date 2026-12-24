import { parseComicDirectory, type ComicSuggestion } from "./comic-directory";

export interface ComicDirectoryEnv {
  COMIC_DIRECTORY_URL?: string;
  COMIC_DIRECTORY_ANON_KEY?: string;
  COMIC_DIRECTORY_SECRET?: string;
}

export async function fetchComicDirectory(
  env: ComicDirectoryEnv,
  fetchImpl: typeof fetch = fetch
): Promise<ComicSuggestion[]> {
  const url = env.COMIC_DIRECTORY_URL;
  const anonKey = env.COMIC_DIRECTORY_ANON_KEY;
  const secret = env.COMIC_DIRECTORY_SECRET;

  if (!url || !anonKey || !secret) {
    throw new Error("Comic directory is not set up");
  }

  const res = await fetchImpl(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
    },
    body: JSON.stringify({ p_key: secret }),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    throw new Error(`Comic directory answered ${res.status}`);
  }

  return parseComicDirectory(await res.json());
}
