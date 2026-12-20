import { createAdminClient } from "@/lib/supabase/admin";
import { listShowsForApp, requireShowManagerAccess } from "@/lib/shows/auth";
import { ShowsManager } from "@/components/shows/ShowsManager";
import ShowsSignIn, { ShowsSignOutButton } from "./ShowsSignIn";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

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

  const shows = await listShowsForApp(appId);

  return (
    <div className="min-h-screen bg-neutral-100">
      <header className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between px-4 py-4">
          <div>
            <h1 className="text-lg font-semibold text-neutral-900">
              {app.name}
            </h1>
            <p className="text-sm text-neutral-500">Shows</p>
          </div>
          <div className="flex items-center gap-3">
            {app.custom_domain ? (
              <a
                href={`https://${app.custom_domain}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center rounded-full border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
              >
                Live site
              </a>
            ) : null}
            <ShowsSignOutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-2xl px-4 py-6">
        <ShowsManager appId={appId} initialShows={shows} />
      </main>
    </div>
  );
}
