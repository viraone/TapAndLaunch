import { NextRequest } from "next/server";
import { requireShowManagerAccess } from "@/lib/shows/auth";
import {
  comicDirectoryEnabled,
  type ComicDirectoryResponse,
} from "@/lib/shows/comic-directory";
import { fetchComicDirectory } from "@/lib/shows/comic-directory-server";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ appId: string }> }
) {
  const { appId } = await params;
  const access = await requireShowManagerAccess(appId);
  if (!access.ok) {
    return Response.json({ error: access.error }, { status: access.status });
  }

  if (!comicDirectoryEnabled(appId, process.env.COMIC_DIRECTORY_APP_IDS)) {
    return Response.json({ comics: [] } satisfies ComicDirectoryResponse);
  }

  try {
    const comics = await fetchComicDirectory({
      COMIC_DIRECTORY_URL: process.env.COMIC_DIRECTORY_URL,
      COMIC_DIRECTORY_ANON_KEY: process.env.COMIC_DIRECTORY_ANON_KEY,
      COMIC_DIRECTORY_SECRET: process.env.COMIC_DIRECTORY_SECRET,
    });
    return Response.json({ comics } satisfies ComicDirectoryResponse);
  } catch (err) {
    console.error(
      "comic directory failed:",
      err instanceof Error ? err.message : err
    );
    return Response.json(
      { error: "Couldn't load saved comics." } satisfies ComicDirectoryResponse,
      { status: 502 }
    );
  }
}
