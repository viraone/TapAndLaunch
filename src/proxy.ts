import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { APP_PATH_HEADER } from "@/app/published-apps/[appSlug]/page-path";
import { extractAppSlug, getRootDomain, hostRoot, resolveAppSlugForHost, twinRedirectTarget, wwwRedirectTarget } from "@/lib/tenant";
import { updateSession } from "@/lib/supabase/middleware";

/**
 * Two responsibilities, in order (after sending www to the bare domain):
 *  1. Refresh the Supabase session cookie (`lib/supabase/middleware.ts`) —
 *     irrelevant on tenant subdomains today (no dashboard auth there) but
 *     harmless, and keeps this correct if that ever changes.
 *  2. Host-based routing: requests to `{slug}.NEXT_PUBLIC_ROOT_DOMAIN`, or
 *     to a verified custom domain (Phase 6 — `resolveAppSlugForHost`), are
 *     rewritten to the published-PWA route tree at `/published-apps/{slug}/...`;
 *     requests to the root domain itself fall through to the dashboard /
 *     marketing routes.
 *
 * This is the file Next.js 16 calls "Proxy" (the renamed `middleware.ts`
 * convention — see node_modules/next/dist/docs/.../proxy.md). Route-level
 * authorization (who can see which org's data) is never delegated to this
 * file — it stays in RLS and each route's own checks — so a matcher change
 * here can't silently remove an auth check the way it could if this were
 * doing the authorization itself.
 */
export async function proxy(request: NextRequest) {
  const host = request.headers.get("host");
  // www.tapandlaunch.com goes to tapandlaunch.com (same path), so the site has one address. 308 keeps a POST a POST.
  const bare = wwwRedirectTarget(host, request.nextUrl.pathname, request.nextUrl.search);
  if (bare) return new Response(null, { status: 308, headers: { Location: bare } });
  // The AI-apps domain only ever serves apps: its bare address (and anything that isn't one app) goes to the main site,
  // so the website, sign-in and dashboard live on one domain only.
  if (hostRoot(host) === "code" && !extractAppSlug(host)) {
    const main = getRootDomain();
    const local = /(^|\.)localhost(:\d+)?$/.test(main);
    // A plain Response: NextResponse.redirect rewrites a `localhost` target to the incoming host.
    const target = `${local ? "http" : "https"}://${main}${request.nextUrl.pathname}${request.nextUrl.search}`;
    return new Response(null, { status: 308, headers: { Location: target } });
  }

  // Always overwrite it: the path is this request's, never whatever a client tried to send. The published-app layout
  // reads this because it sits above the loading boundary and cannot receive the page's catch-all `path` params.
  request.headers.set(APP_PATH_HEADER, request.nextUrl.pathname);
  const sessionResponse = await updateSession(request);

  // The Gmail connection routes belong to TapAndLaunch, not to any published app: they must answer on whatever host
  // the owner started from, so they are never rewritten into the published-app tree (whose routes do not include them).
  if (request.nextUrl.pathname.startsWith("/api/integrations/google")) return sessionResponse;

  // Vercel's cron calls are TapAndLaunch routes too. They carry no session and must answer on the deployment's own
  // address, so a tenant host must not send them into the published-app tree either.
  if (request.nextUrl.pathname.startsWith("/api/cron/")) return sessionResponse;

  // The client chat's private-link API is signed out (the token is the authorization) and belongs to TapAndLaunch,
  // not to a published app. A tenant host must not rewrite it into the published-app route tree.
  if (request.nextUrl.pathname.startsWith("/api/client-requests/")) return sessionResponse;

  // A DB hiccup on the custom-domain lookup degrades to "no tenant" (falls
  // through to the marketing/dashboard routes) rather than a 500 — every
  // ordinary `{slug}.$ROOT_DOMAIN` request never reaches this catch at all
  // (`resolveAppSlugForHost` returns from the DB-free fast path first).
  let appSlug: string | null;
  try {
    appSlug = await resolveAppSlugForHost(host);
  } catch (error) {
    console.error("Custom domain lookup failed:", error);
    appSlug = null;
  }
  if (!appSlug) {
    // Self-hosted: the www/root twin of a customer domain goes to the domain itself (on Vercel, Vercel did this hop).
    const twin = await twinRedirectTarget(host, request.nextUrl.pathname, request.nextUrl.search);
    if (twin) return new Response(null, { status: 308, headers: { Location: twin } });
    // Client request links live on TapAndLaunch's own address only, so published apps route exactly as before.
    // A private link must not leak onward or be indexed, even on its 404 page.
    if (request.nextUrl.pathname.startsWith("/request/")) {
      sessionResponse.headers.set("Referrer-Policy", "no-referrer");
      sessionResponse.headers.set("X-Robots-Tag", "noindex, nofollow");
    }
    return sessionResponse;
  }

  const url = request.nextUrl.clone();
  url.pathname = `/published-apps/${appSlug}${request.nextUrl.pathname}`;

  // The builder's "Try it" mode opens a draft at its real address with a signed preview key (lib/pwa/preview.ts):
  // first on the address, then from a cookie so the app's own requests (places, bookings…) carry it too. The key
  // travels on to the app's routes as one request header; `getPublishedApp` is what checks it.
  const fromQuery = request.nextUrl.searchParams.get("tl_preview");
  const previewKey = fromQuery ?? request.cookies.get("tl_preview")?.value ?? null;
  const requestHeaders = new Headers(request.headers);
  if (previewKey) requestHeaders.set("x-tl-preview", previewKey);
  else requestHeaders.delete("x-tl-preview");

  const rewritten = NextResponse.rewrite(url, { request: { headers: requestHeaders } });
  for (const cookie of sessionResponse.cookies.getAll()) {
    rewritten.cookies.set(cookie);
  }
  if (fromQuery) {
    // The app sits in an iframe on the dashboard. SameSite=None + Secure is what a browser needs to keep a cookie
    // set inside an embedded frame; Chrome allows Secure cookies on plain-http localhost, so this works there too.
    rewritten.cookies.set("tl_preview", fromQuery, {
      path: "/",
      maxAge: 60 * 60,
      httpOnly: true,
      sameSite: "none",
      secure: true,
    });
  }
  return rewritten;
}

export const config = {
  matcher: [
    /*
     * Run on every request except static assets and Next.js internals —
     * those never depend on which tenant subdomain served them.
     */
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
