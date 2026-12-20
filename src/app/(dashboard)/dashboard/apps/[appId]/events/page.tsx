import { notFound } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAppEditor } from "@/lib/org";
import { listShowsForApp } from "@/lib/shows/auth";
import type { EventManagerView } from "@/lib/shows/types";
import { siteOrigin } from "@/lib/site";
import { ShowsManager } from "@/components/shows/ShowsManager";
import EventManagersCard from "./EventManagersCard";

type Params = Promise<{ appId: string }>;

export default async function EventsPage({ params }: { params: Params }) {
  const { appId } = await params;
  const supabase = await createClient();

  const { data: app } = await supabase.from("apps").select("id, name").eq("id", appId).maybeSingle();
  if (!app) notFound();

  const shows = await listShowsForApp(appId).catch(() => []);
  const editor = await isAppEditor(supabase, appId);

  let managers: EventManagerView[] = [];
  if (editor) {
    try {
      const { data } = await createAdminClient()
        .from("event_managers")
        .select("id, email, user_id, created_at")
        .eq("app_id", appId)
        .order("created_at", { ascending: true });
      managers = (data ?? []).map((row) => ({
        id: row.id,
        email: row.email,
        userId: row.user_id,
        createdAt: row.created_at,
      }));
    } catch {
      managers = [];
    }
  }

  const signInUrl = `${siteOrigin()}/shows/${appId}`;

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 p-6">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-xl font-semibold">{app.name} — events</h1>
        <div className="flex items-center gap-3 text-sm">
          <Link href={`/dashboard/apps/${appId}/bookings`} className="underline">
            Bookings
          </Link>
          <Link href={`/dashboard/apps/${appId}/builder`} className="underline">
            Back to builder
          </Link>
        </div>
      </div>
      <div className="space-y-6">
        {editor && <EventManagersCard appId={appId} initialManagers={managers} signInUrl={signInUrl} />}
        <ShowsManager appId={appId} initialShows={shows} />
      </div>
    </main>
  );
}
