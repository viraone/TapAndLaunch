import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { ArrowUpRight, BarChart3, Bell, CalendarDays, Download, Fuel, Inbox, MessageSquare, Pencil, ShoppingBag, Smartphone, Ticket, Users, Zap, type LucideIcon } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isClientRequestsApp } from "@/lib/client-requests/config";
import { isAppEditor } from "@/lib/org";
import { getRootDomain } from "@/lib/tenant";
import { appLiveUrl } from "@/lib/apps/share";
import { getChecklists } from "@/lib/apps/signals";
import { appsWithGasDirectory } from "@/lib/apps/gas-directory";
import { BUSINESS_TOOLS } from "@/lib/apps/business-tools";
import { tileGradient, tileInitial } from "@/lib/apps/tile";
import { localDayBounds } from "@/lib/schedule/day";
import { localDateOf } from "@/lib/schedule/recurrence";
import { todayHeaderLine } from "@/lib/schedule/portal";
import { CopyButton } from "@/components/dashboard/CopyButton";
import { SchedulingPortal } from "./SchedulingPortal";
import { SchedulingShell } from "./SchedulingShell";
import { cookies } from "next/headers";
import { parseSeen, seenCookieName } from "@/lib/client-requests/seen";

type Params = Promise<{ appId: string }>;

interface ManageEntry {
  path: string;
  label: string;
  hint: string;
  icon: LucideIcon;
  /** Only shown once the app has a schedule_settings row. */
  scheduling?: boolean;
}

const MANAGE: ManageEntry[] = [
  { path: "analytics", label: "Analytics", hint: "Views, installs and where people go", icon: BarChart3 },
  { path: "members", label: "Members", hint: "Who has signed up", icon: Users },
  { path: "notifications", label: "Notifications", hint: "Send a push, email or text", icon: Bell },
  { path: "submissions", label: "Submissions", hint: "Messages from your forms", icon: Inbox },
  { path: "products", label: "Products", hint: "What you sell", icon: ShoppingBag },
  { path: "orders", label: "Orders", hint: "Who bought what", icon: ShoppingBag },
  { path: "events", label: "Events", hint: "Dates people can book", icon: CalendarDays },
  { path: "bookings", label: "Bookings", hint: "Who booked", icon: Ticket },
  // The four Scheduling sections come from the list the builder's "Business tools" menu also links to.
  ...BUSINESS_TOOLS.map((tool) => ({ ...tool, scheduling: true })),
  { path: "gas-stations", label: "Gas stations", hint: "Prices and reports", icon: Fuel },
];

/** The app's home: where it stands, the link and QR code to open it on a phone, and the way into everything else. */
export default async function AppHomePage({ params }: { params: Params }) {
  const { appId } = await params;
  const supabase = await createClient();

  const { data: app } = await supabase.from("apps").select("*").eq("id", appId).maybeSingle();
  if (!app) notFound();
  const clientRequestsOn = isClientRequestsApp(appId);

  const sinceDate = new Date();
  sinceDate.setDate(sinceDate.getDate() - 7);
  const since = sinceDate.toISOString();
  const [checklists, views, installs, members, subscribers, scheduleSettings] = await Promise.all([
    getChecklists(supabase, [app]),
    supabase.from("analytics_events").select("id", { count: "exact", head: true }).eq("app_id", appId).eq("event_type", "view").gte("created_at", since),
    supabase.from("analytics_events").select("id", { count: "exact", head: true }).eq("app_id", appId).eq("event_type", "install").gte("created_at", since),
    supabase.from("app_members").select("id", { count: "exact", head: true }).eq("app_id", appId),
    supabase.from("push_subscriptions").select("id", { count: "exact", head: true }).eq("app_id", appId),
    supabase.from("schedule_settings").select("app_id, time_zone").eq("app_id", appId).maybeSingle(),
  ]);
  const checklist = checklists.get(app.id);
  const schedulingOn = app.kind !== "code" && Boolean(scheduleSettings.data);
  // Gas stations are only worth offering to an app that has a gas_directory block to manage.
  const gasStationsOn = (await appsWithGasDirectory(supabase, [app.id])).has(app.id);

  // Only an editor may open the chat (the Chat page checks the same thing), so only an editor sees the entry.
  // The count is the live conversation's new messages only: a replaced link's old messages are not shown in Chat.
  const clientRequestsVisible = clientRequestsOn && (await isAppEditor(supabase, appId));
  let newRequestCount = 0;
  if (clientRequestsVisible) {
    const admin = createAdminClient();
    const { data: liveLink } = await admin
      .from("client_request_links")
      .select("id")
      .eq("app_id", appId)
      .is("revoked_at", null)
      .maybeSingle();
    if (liveLink) {
      const seen = parseSeen((await cookies()).get(seenCookieName(appId))?.value);
      let newQuery = admin
        .from("client_requests")
        .select("id", { count: "exact", head: true })
        .eq("app_id", appId)
        .eq("link_id", liveLink.id)
        .eq("status", "new");
      if (seen) newQuery = newQuery.gt("submitted_at", seen);
      newRequestCount = (await newQuery).count ?? 0;
    }
  }
  const manage: ManageEntry[] = [
    ...MANAGE,
    ...(clientRequestsVisible
      ? [
          {
            path: "requests",
            label: "Chat",
            hint: newRequestCount > 0 ? `${newRequestCount} new` : "Messages, photos and videos",
            icon: MessageSquare,
          },
        ]
      : []),
  ];

  // The Scheduling header's one muted line: the app's local date and how many visits are on today.
  let todayLine = "";
  if (schedulingOn && scheduleSettings.data) {
    const timeZone = scheduleSettings.data.time_zone;
    const today = localDateOf(new Date(), timeZone);
    const bounds = localDayBounds(today, timeZone);
    const { count } = await supabase
      .from("schedule_visits")
      .select("id", { count: "exact", head: true })
      .eq("app_id", appId)
      .gte("starts_at", bounds.start.toISOString())
      .lt("starts_at", bounds.end.toISOString());
    todayLine = todayHeaderLine(today, count ?? 0);
  }

  const published = app.status === "published";
  const liveUrl = appLiveUrl(app, getRootDomain());
  const shown = liveUrl.replace(/^https?:\/\//, "");
  const tile = tileGradient(app.id);
  const brand = app.theme.primary_color;
  const iconUrl = app.manifest.icon_url;

  // Both pictures are made here from the address, nothing leaves the server. A Scheduling app's home shows its admin
  // portal instead of the QR hero, so it does not need them.
  const qrSvg = published && !schedulingOn ? await QRCode.toString(liveUrl, { type: "svg", margin: 1, color: { dark: "#0a0a0a", light: "#ffffff" } }) : null;
  const qrPng = published && !schedulingOn ? await QRCode.toDataURL(liveUrl, { width: 1024, margin: 2 }) : null;

  const content = (
      <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        <header className={`flex flex-wrap items-center gap-4 ${schedulingOn ? "border-b border-neutral-200 pb-6" : ""}`}>
          {iconUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- tenant-provided storage URL
            <img src={iconUrl} alt="" className="h-16 w-16 rounded-2xl object-cover shadow ring-1 ring-black/5" />
          ) : (
            <span
              className={`grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br text-2xl font-bold text-white shadow ${brand ? "" : tile.classes}`}
              style={brand ? { background: brand } : undefined}
            >
              {tileInitial(app.name)}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="min-w-0 truncate text-2xl font-semibold tracking-tight text-neutral-950">{app.name}</h1>
              {schedulingOn && (
                <span className="shrink-0 rounded-full bg-neutral-950 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-white">
                  Admin
                </span>
              )}
            </div>
            {schedulingOn ? (
              <p className="mt-1 text-sm text-neutral-500">{todayLine}</p>
            ) : (
              <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-neutral-500">
                <span className={`h-2 w-2 rounded-full ${published ? "bg-emerald-500" : "bg-neutral-400"}`} />
                {published ? "Live" : "Draft, not published yet"}
              </p>
            )}
          </div>
          {/* On a phone the admin portal's quiet link drops under the name, so the name is never cut short. */}
          <div className={`flex flex-wrap gap-2 ${schedulingOn ? "-mt-2 w-full sm:mt-0 sm:w-auto" : ""}`}>
            {!schedulingOn && app.kind !== "code" && (
              <Link
                href={`/dashboard/apps/${appId}/updates`}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-neutral-950 px-5 text-sm font-semibold text-white transition hover:bg-neutral-800"
              >
                <Zap className="h-4 w-4" /> Quick updates
              </Link>
            )}
            {schedulingOn && clientRequestsVisible && (
              <Link
                href={`/dashboard/apps/${appId}/requests`}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-neutral-900 ring-1 ring-black/10 transition hover:bg-neutral-50"
              >
                <MessageSquare className="h-4 w-4" /> Chat{newRequestCount > 0 ? ` (${newRequestCount})` : ""}
              </Link>
            )}
            {schedulingOn ? (
              <Link
                href={`/dashboard/apps/${appId}/builder`}
                className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-medium text-neutral-500 underline-offset-4 transition hover:text-neutral-950 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950"
              >
                Edit public page
              </Link>
            ) : (
              <Link
                href={`/dashboard/apps/${appId}/builder`}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-neutral-900 ring-1 ring-black/10 transition hover:bg-neutral-50"
              >
                <Pencil className="h-4 w-4" /> Open builder
              </Link>
            )}
          </div>
        </header>

        {schedulingOn && scheduleSettings.data ? (
          <SchedulingPortal appId={app.id} timeZone={scheduleSettings.data.time_zone} />
        ) : (
          <>
        <section className="grid gap-6 rounded-3xl bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(0,0,0,0.18)] ring-1 ring-black/5 sm:grid-cols-[1fr_auto]">
          {published && qrSvg && qrPng ? (
            <>
              <div className="min-w-0 space-y-4">
                <div>
                  <h2 className="flex items-center gap-2 text-lg font-semibold text-neutral-950">
                    <Smartphone className="h-5 w-5 text-neutral-500" /> Open it on your phone
                  </h2>
                  <p className="mt-1 text-sm text-neutral-500">Point your phone&apos;s camera at the code, or send yourself the link. Then try it the way your customers will.</p>
                </div>
                <p className="truncate rounded-2xl bg-neutral-50 px-4 py-3 text-sm font-medium text-neutral-800 ring-1 ring-black/5">{shown}</p>
                <div className="flex flex-wrap gap-2">
                  <CopyButton value={liveUrl} />
                  <a
                    href={liveUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-neutral-100 px-4 text-sm font-semibold text-neutral-900 transition hover:bg-neutral-200"
                  >
                    Open <ArrowUpRight className="h-4 w-4" />
                  </a>
                  <a
                    href={qrPng}
                    download={`${app.slug}-qr.png`}
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-neutral-100 px-4 text-sm font-semibold text-neutral-900 transition hover:bg-neutral-200"
                  >
                    <Download className="h-4 w-4" /> Download QR
                  </a>
                </div>
              </div>
              <div
                role="img"
                aria-label={`QR code that opens ${shown}`}
                className="mx-auto h-44 w-44 shrink-0 overflow-hidden rounded-2xl bg-white p-1 ring-1 ring-black/10 [&>svg]:h-full [&>svg]:w-full"
                dangerouslySetInnerHTML={{ __html: qrSvg }}
              />
            </>
          ) : (
            <div className="space-y-3 sm:col-span-2">
              <h2 className="flex items-center gap-2 text-lg font-semibold text-neutral-950">
                <Smartphone className="h-5 w-5 text-neutral-500" /> Open it on your phone
              </h2>
              <p className="text-sm text-neutral-500">
                Publish the app and its link and QR code appear here. You can unpublish again any time, so it&apos;s safe to try.
              </p>
              <Link
                href={`/dashboard/apps/${appId}/builder`}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-neutral-950 px-5 text-sm font-semibold text-white transition hover:bg-neutral-800"
              >
                Go to the builder to publish
              </Link>
            </div>
          )}
        </section>

        {checklist && !checklist.complete && (
          <section className="rounded-3xl bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-black/5">
            <div className="flex items-baseline justify-between">
              <h2 className="text-lg font-semibold text-neutral-950">Get live</h2>
              <p className="text-sm tabular-nums text-neutral-500">
                {checklist.doneCount} of {checklist.total}
              </p>
            </div>
            <ul className="mt-3 space-y-2">
              {checklist.steps.map((step) => (
                <li key={step.id} className="flex items-start gap-3 text-sm">
                  <span
                    aria-hidden
                    className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold ${step.done ? "bg-emerald-500 text-white" : "bg-neutral-200 text-neutral-500"}`}
                  >
                    {step.done ? "✓" : ""}
                  </span>
                  <span className={step.done ? "text-neutral-400 line-through" : "text-neutral-800"}>
                    {step.title}
                    {!step.done && step.id === checklist.next?.id && step.hint && <span className="mt-0.5 block text-xs text-neutral-500">{step.hint}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <dl className={`grid grid-cols-2 gap-3 ${app.kind === "code" ? "" : "sm:grid-cols-4"}`}>
          <Stat label="Views" value={views.count ?? 0} sub="last 7 days" />
          <Stat label="Installs" value={installs.count ?? 0} sub="last 7 days" />
          {app.kind !== "code" && <Stat label="Members" value={members.count ?? 0} />}
          {app.kind !== "code" && <Stat label="Notification subscribers" value={subscribers.count ?? 0} />}
        </dl>

        <section>
          <h2 className="mb-3 text-lg font-semibold text-neutral-950">Manage</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {/* An AI-written app has no blocks, so no members, forms, products, events or stations to manage: just its numbers. */}
            {manage.filter((entry) => {
              // Requests belong to any kind of app; the rest of the code-app exceptions stay as they were.
              if (entry.path === "requests") return true;
              if (entry.path === "gas-stations") return gasStationsOn;
              return app.kind === "code" ? entry.path === "analytics" : !entry.scheduling || schedulingOn;
            }).map(({ path, label, hint, icon: Icon }) => (
              <li key={path}>
                <Link
                  href={`/dashboard/apps/${appId}/${path}`}
                  className="flex min-h-14 items-center gap-3 rounded-2xl bg-white p-4 ring-1 ring-black/5 transition hover:ring-black/20"
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-neutral-100 text-neutral-700">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-neutral-950">{label}</span>
                    <span className="block truncate text-xs text-neutral-500">{hint}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
          </>
        )}
      </div>
  );

  return (
    <main className={`flex-1 ${schedulingOn ? "flex flex-col bg-white" : "bg-neutral-100/70"}`}>
      {schedulingOn ? (
        <SchedulingShell appId={app.id} active="home">
          {content}
        </SchedulingShell>
      ) : (
        content
      )}
    </main>
  );
}

function Stat({ label, value, sub }: { label: string; value: number; sub?: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-black/5">
      <dt className="text-xs font-medium text-neutral-500">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold tabular-nums text-neutral-950">{value.toLocaleString()}</dd>
      {sub && <p className="text-xs text-neutral-400">{sub}</p>}
    </div>
  );
}
