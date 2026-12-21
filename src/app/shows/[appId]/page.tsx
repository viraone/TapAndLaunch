import { createAdminClient } from "@/lib/supabase/admin";
import { listShowsForApp, requireShowManagerAccess } from "@/lib/shows/auth";
import { getCalendarPreviewUrl } from "@/lib/shows/preview-url";
import { ShowsManager } from "@/components/shows/ShowsManager";
import ShowsSignIn, { ShowsSignOutButton } from "./ShowsSignIn";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CalendarDays, ExternalLink } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Manage shows",
  robots: { index: false, follow: false },
};

export default async function ShowsPage({
  params,
  searchParams,
}: {
  params: Promise<{ appId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { appId } = await params;
  const { error } = await searchParams;
  const supabase = createAdminClient();

  const { data: app } = await supabase
    .from("apps")
    .select("id, name, slug, custom_domain, status")
    .eq("id", appId)
    .single();

  if (!app) {
    notFound();
  }

  const access = await requireShowManagerAccess(appId);

  if (!access.ok && access.status === 401) {
    return (
      <ShowsSignIn
        appId={appId}
        appName={app.name}
        mode="signin"
        linkExpired={error === "link"}
      />
    );
  }

  if (!access.ok) {
    return (
      <ShowsSignIn appId={appId} appName={app.name} mode="no-access" />
    );
  }

  const [shows, previewUrl] = await Promise.all([
    listShowsForApp(appId),
    getCalendarPreviewUrl(app),
  ]);

  const containerWidth = previewUrl ? "max-w-[1400px]" : "max-w-3xl";

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-slate-50">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,_rgba(139,92,246,0.12),_rgba(232,121,249,0.06)_45%,_transparent_75%)]"
      />
      <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl">
        <div className={`mx-auto flex w-full ${containerWidth} items-center justify-between gap-3 px-4 py-3.5 sm:px-6`}>
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white shadow-sm shadow-violet-500/25">
              <CalendarDays className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                {app.name}
              </h1>
              <p className="text-xs font-medium text-slate-500">
                Shows manager
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {app.custom_domain ? (
              <a
                href={`https://${app.custom_domain}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 transition hover:border-violet-300 hover:text-violet-700 sm:px-4"
              >
                Live site <ExternalLink className="h-3.5 w-3.5" />
              </a>
            ) : null}
            <ShowsSignOutButton />
          </div>
        </div>
      </header>
      <main className={`relative mx-auto w-full ${containerWidth} px-4 py-6 sm:px-6 sm:py-8`}>
        <div className="mb-6">
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Your shows &amp; lineup
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Add upcoming shows, upload flyers, and manage booked comedians —
            updates go live on your site automatically.
          </p>
        </div>
        <ShowsManager appId={appId} initialShows={shows} previewUrl={previewUrl} />
      </main>
    </div>
  );
}
