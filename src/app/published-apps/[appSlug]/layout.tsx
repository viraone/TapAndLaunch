import type { Metadata, Viewport } from "next";
// Next's own HTTP access fallback boundary: notFound() below would be caught by the parent segment's boundary
// (the published-apps one), outside this app's header and navigation.
import { HTTPAccessFallbackBoundary } from "next/dist/client/components/http-access-fallback/error-boundary";
import { notFound } from "next/navigation";
import { cookies, headers } from "next/headers";
import { getPublishedApp, isTakenDown, resolvePage } from "@/lib/pwa/data";
import { hostRoot } from "@/lib/tenant";
import { ServiceWorkerRegister } from "@/components/pwa-runtime/ServiceWorkerRegister";
import { deployId } from "@/lib/pwa/service-worker";
import { PublishedBottomNav } from "@/components/pwa-runtime/PublishedBottomNav";
import { ReloadToTop } from "@/components/pwa-runtime/ReloadToTop";
import { MemberAccountBar } from "@/components/pwa-runtime/MemberAccountBar";
import { AppHeader } from "@/components/pwa-runtime/AppHeader";
import { PublishedSiteHeader } from "@/components/pwa-runtime/PublishedSiteHeader";
import { SiteFooter } from "@/components/pwa-runtime/SiteFooter";
import { AnnouncementBar, CookieNotice } from "@/components/pwa-runtime/SiteNotices";
import { LookProvider, RevealObserver } from "@/components/pwa-runtime/Look";
import { lookOf } from "@/lib/pwa/look";
import { getCurrentMember } from "@/lib/pwa/get-current-member";
import { orgInGoodStanding } from "@/lib/billing/standing";
import { readableOn } from "@/lib/pwa/color";
import { appleTouchIconHref } from "@/lib/pwa/apple-touch-icon";
import { fontsHref, themeAttributes, themeStyle } from "@/lib/pwa/theme-style";
import { navFlagCookieName } from "@/lib/pwa/nav-flags";
import { APP_PATH_HEADER, pagePathFromPathname } from "./page-path";
import AppPageNotFound from "./not-found";
import { MissingPathGuard } from "./path-guard";

// Same key as HOSTS_NAV_FLAG in lib/openmic/host-chat.ts, which cannot be imported here (it pulls in client-only code).
const HOSTS_NAV_FLAG = "openmic-hosts";

// `params` is typed manually (Promise<{...}>) rather than via the generated
// `LayoutProps<'/published-apps/[appSlug]'>` helper: that helper only exists after
// `next dev`/`next build`/`next typegen` has run once against these route
// files, and the plain Promise form is fully supported either way (see
// app/api-reference/file-conventions/page.md).
type Params = Promise<{ appSlug: string }>;

/** A `color_scheme: "dark"` app's colour tokens: a zinc dark palette, so the
 * shared components (the tab bar, borders, muted text) match a dark page. */
const DARK_TOKENS: Record<string, string> = {
  "--background": "#09090b",
  "--foreground": "#f4f4f5",
  "--muted": "#18181b",
  "--muted-foreground": "#a1a1aa",
  "--border": "#27272a",
};

/** Only a plain hex colour goes into the page-wide <style> below. */
const HEX_COLOR = /^#[0-9a-f]{3,8}$/i;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { appSlug } = await params;
  const published = await getPublishedApp(appSlug);
  if (!published) return {};

  const { manifest } = published.app;
  return {
    title: manifest.name ?? published.app.name,
    description: manifest.description,
  };
}

export async function generateViewport({ params }: { params: Params }): Promise<Viewport> {
  const { appSlug } = await params;
  const published = await getPublishedApp(appSlug);
  if (!published) return {};

  return {
    // The colour the owner picked in App settings > Theme wins; manifest.theme_color is only the creation-time default.
    themeColor: published.app.theme.primary_color ?? published.app.manifest.theme_color,
  };
}

export default async function PublishedAppLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Params;
}) {
  const { appSlug } = await params;
  const published = await getPublishedApp(appSlug);
  if (!published) {
    // Taken down by TapAndLaunch: say so plainly instead of a bare "not found".
    if (await isTakenDown(appSlug)) {
      return (
        <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-2 p-8 text-center">
          <h1 className="text-xl font-semibold">This app is unavailable</h1>
          <p className="text-sm text-muted-foreground">It was taken down for breaking TapAndLaunch&apos;s rules.</p>
        </div>
      );
    }
    notFound();
  }

  // Rendered by the layout rather than generateMetadata: Next streams metadata
  // tags into <body> after the first HTML flush, and Safari can miss the
  // apple-touch-icon there when it saves a Home Screen icon. Root-relative so
  // both resolve the same from any page in the app, not just its home page.
  const installLinks = (
    <>
      <link rel="apple-touch-icon" href={appleTouchIconHref(published.app.manifest.icon_url)} />
      <link rel="manifest" href="/manifest.webmanifest" />
    </>
  );

  // Only when billing is enforced: an organization with an expired trial or canceled plan has its apps paused.
  if (!(await orgInGoodStanding(published.app.organization_id))) {
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-2 p-8 text-center">
        {installLinks}
        <h1 className="text-xl font-semibold">{published.app.name} is taking a break</h1>
        <p className="text-sm text-muted-foreground">Please check back soon.</p>
      </div>
    );
  }

  // The AI-apps domain serves AI-written apps only.
  if (published.app.kind !== "code" && hostRoot((await headers()).get("host")) === "code") notFound();

  // An AI-written app is a full-screen page of its own (shown in a sandboxed frame by the page): no phone column, bars or member sign-in.
  if (published.app.kind === "code") {
    return (
      <>
        {installLinks}
        <ServiceWorkerRegister deploy={deployId()} />
        {children}
      </>
    );
  }

  // Check above the loading boundary: its fallback starts the stream (and fixes the status at 200). The proxy
  // passes the requested pathname because the layout does not receive the page's catch-all `path` params. This
  // layout already loaded the app (with its pages), so resolving the path adds no database query. notFound() is
  // thrown from a client component inside Next's fallback boundary so the app's own not-found renders inside its
  // header and navigation; the guard lets the boundary reset after a tab switch to a valid page.
  const requestPathname = (await headers()).get(APP_PATH_HEADER) ?? "";
  const pageMissing = !resolvePage(published, pagePathFromPathname(requestPathname));
  const content = pageMissing ? (
    <HTTPAccessFallbackBoundary notFound={<AppPageNotFound />}>
      <MissingPathGuard missingPath={requestPathname}>{children}</MissingPathGuard>
    </HTTPAccessFallbackBoundary>
  ) : children;

  const member = await getCurrentMember(published.app.id);
  const { theme } = published.app;
  const dark = theme.color_scheme === "dark";
  const tabs = theme.bottom_nav_style === "tabs" || theme.bottom_nav_style === "capsule";
  // A website is full width with a top menu on a laptop; on a phone it keeps the tab bar. An app is a phone-shaped
  // column everywhere. Blocks size themselves to the column (`@container`), so the same blocks serve both.
  const website = theme.layout === "website";
  const pageBackground = dark ? theme.background_color ?? DARK_TOKENS["--background"] : undefined;
  const homePagePath = published.pages.find((page) => page.is_home)?.path;
  // Overriding `--primary` here re-themes every `bg-primary`/`text-primary`
  // usage in the subtree (Tailwind v4's `@theme inline` keeps those
  // utilities as `var(--primary)` references rather than baking the value
  // at build time — see globals.css) — this is the one CSS variable this
  // phase re-themes, along with `--primary-foreground`, which is white or
  // near-black depending on which reads better on `primary_color`.
  const style: React.CSSProperties & Record<string, string | undefined> = {
    ...(dark ? { ...DARK_TOKENS, ...(theme.background_color ? { "--background": theme.background_color } : {}) } : {}),
    ...(theme.primary_color ? { "--primary": theme.primary_color, "--primary-foreground": readableOn(theme.primary_color) } : {}),
    ...(theme.background_color ? { backgroundColor: theme.background_color } : {}),
    ...themeStyle(theme),
  };
  const fonts = fontsHref(theme);
  const hideBannerForHost = (await cookies()).get(navFlagCookieName(HOSTS_NAV_FLAG))?.value === "1";

  return (
    <div
      className={`mx-auto flex min-h-svh w-full flex-col bg-background ${website ? "" : "max-w-md"} ${dark ? "dark text-foreground" : ""} ${tabs ? (website ? "pb-[calc(env(safe-area-inset-bottom)+7.5rem)] min-[512px]:pb-0" : "pb-[calc(env(safe-area-inset-bottom)+7.5rem)]") : ""}`}
      style={style}
      {...themeAttributes(theme)}
    >
      {installLinks}
      {fonts && <link rel="stylesheet" href={fonts} />}
      {/* A dark app is dark edge to edge, including what shows past the
          column and when the page is pulled past its end on a phone. */}
      {pageBackground && HEX_COLOR.test(pageBackground) && (
        <style>{`html,body{background:${pageBackground};color-scheme:dark}`}</style>
      )}
      <ServiceWorkerRegister deploy={deployId()} />
      <RevealObserver />
      <ReloadToTop />
      <AnnouncementBar theme={theme} />
      {theme.show_member_bar !== false && <MemberAccountBar member={member} />}
      {website ? <PublishedSiteHeader theme={theme} homePagePath={homePagePath} /> : <AppHeader theme={theme} hideBanner={hideBannerForHost} />}
      <div className={`@container flex flex-1 flex-col overflow-y-auto ${website ? "mx-auto w-full max-w-6xl" : ""}`}>
        <LookProvider look={lookOf(theme)}>
          {content}
          <SiteFooter theme={theme} />
        </LookProvider>
      </div>
      <div className={website ? "min-[512px]:hidden" : undefined}>
        <PublishedBottomNav
          items={theme.bottom_nav ?? []}
          variant={theme.bottom_nav_style === "capsule" ? "capsule" : tabs ? "tabs" : "compact"}
          homePagePath={homePagePath}
        />
      </div>
      <CookieNotice theme={theme} />
    </div>
  );
}
