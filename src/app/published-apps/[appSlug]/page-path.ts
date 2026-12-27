/** Request header the proxy always sets with the path the visitor asked for on the app host. */
export const APP_PATH_HEADER = "x-tl-app-path";

/**
 * The optional catch-all `path` parameter for a page, rebuilt from the request's pathname.
 *
 * `[appSlug]/layout.tsx` is above the loading boundary, so it cannot receive the page's `path` params.
 * The proxy passes the original pathname in a request header instead. Like Next's route matcher, split
 * on "/" and decode each segment; return undefined for the app root (the optional catch-all has no value).
 */
export function pagePathFromPathname(pathname: string | null | undefined): string[] | undefined {
  if (!pathname || !pathname.startsWith("/")) return undefined;
  const withoutSlashes = pathname.replace(/^\/+|\/+$/g, "");
  if (!withoutSlashes) return undefined;

  return withoutSlashes.split("/").map((segment) => {
    try {
      return decodeURIComponent(segment);
    } catch {
      return segment;
    }
  });
}
