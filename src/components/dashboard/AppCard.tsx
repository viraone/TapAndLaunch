import Link from "next/link";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ArrowRight,
  ArrowUpRight,
  Eye,
  MoreHorizontal,
  Pencil,
} from "lucide-react";
import type { Database } from "@/types/database";
import { tileGradient, tileInitial } from "@/lib/apps/tile";
import type { Checklist } from "@/lib/apps/checklist";
import { BUSINESS_TOOLS, schedulingCardSummary } from "@/lib/apps/business-tools";
import {
  DeleteAppDialog,
  DeleteAppMenuItem,
} from "@/components/dashboard/DeleteAppDialog";

type AppRow = Database["public"]["Tables"]["apps"]["Row"];

const MANAGE_LINKS = [
  { path: "updates", label: "Quick updates" },
  { path: "builder", label: "Edit the design" },
  { path: "analytics", label: "Analytics" },
  { path: "submissions", label: "Submissions" },
  { path: "members", label: "Members" },
  { path: "notifications", label: "Notifications" },
  { path: "products", label: "Products" },
  { path: "orders", label: "Orders" },
  { path: "events", label: "Events" },
  { path: "bookings", label: "Bookings" },
  { path: "gas-stations", label: "Gas stations" },
];

/** Views per day, oldest first (7 entries). */
export type DailyViews = number[];

/** What a Scheduling app's card says under its name. */
export interface SchedulingCardStats {
  /** Visits scheduled or confirmed for the app's local today; null when there were too many apps to summarise. */
  visitsToday: number | null;
  /** The people the business visits; null when there were too many apps to summarise. */
  customers: number | null;
}

/**
 * One app on the dashboard: a cover in the app's own brand colour with its
 * last-7-days views drawn across it, then name, address and actions.
 *
 * A Scheduling app (a house-cleaning business's admin portal, not a website)
 * gets its own card below: same cover, no views, no "Get live", no "Visit".
 */
export function AppCard({
  app,
  rootDomain,
  views,
  checklist,
  canDelete = false,
  scheduling,
  hasGasDirectory = false,
}: {
  app: AppRow;
  rootDomain: string;
  views: DailyViews;
  checklist?: Checklist;
  canDelete?: boolean;
  scheduling?: SchedulingCardStats;
  /** Internal: only an app with a gas_directory block gets the "Gas stations" entry. */
  hasGasDirectory?: boolean;
}) {
  if (scheduling) {
    return <SchedulingAppCard app={app} scheduling={scheduling} canDelete={canDelete} />;
  }

  // AI-written apps live on their own domain once it's set up (see getCodeAppsDomain).
  const appRoot =
    app.kind === "code"
      ? process.env.NEXT_PUBLIC_CODE_APPS_DOMAIN?.trim().toLowerCase() ||
        rootDomain
      : rootDomain;
  const previewUrl = `//${app.slug}.${appRoot}`;
  // Taken down by TapAndLaunch: not live, whatever its status says.
  const takenDown = app.suspended_at !== null && app.suspended_at !== undefined;
  const published = app.status === "published" && !takenDown;
  const iconUrl = app.manifest.icon_url;
  const tile = tileGradient(app.id);
  const brand = app.theme.primary_color ?? tile.from;
  const cover = app.theme.primary_color
    ? `linear-gradient(135deg, ${brand} 0%, color-mix(in oklab, ${brand} 45%, #0a0a0a) 100%)`
    : `linear-gradient(135deg, ${tile.from} 0%, ${tile.to} 100%)`;
  const total = views.reduce((a, b) => a + b, 0);
  const next = checklist && !checklist.complete ? checklist.next : null;

  const coverHref = `/dashboard/apps/${app.id}`;

  return (
    <article className="group relative flex flex-col" style={{ ["--brand" as string]: brand }}>
      {/* The cover is the whole point of the card, like a template preview: the app's own colour with its icon and the
       * week's views drawn across it, no frame around it. */}
      <Link
        href={coverHref}
        aria-label={`Open ${app.name}`}
        className="relative block aspect-[16/9] overflow-hidden rounded-lg ring-1 ring-black/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-neutral-950"
        style={{ background: cover }}
      >
        <div className="absolute inset-0 transition duration-500 ease-out group-hover:scale-[1.03]">
          <div aria-hidden className="absolute -right-10 -top-16 h-44 w-44 rounded-full bg-white/15 blur-2xl" />
          <div
            aria-hidden
            className="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.18)_1px,transparent_0)] [background-size:14px_14px] opacity-40"
          />
          <Sparkline values={views} />
          <div className="absolute inset-0 grid place-items-center pb-6">
            {iconUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- tenant-provided storage URL
              <img src={iconUrl} alt="" className="h-20 w-20 rounded-2xl object-cover shadow-xl ring-4 ring-white/90" />
            ) : (
              <span className="grid h-20 w-20 place-items-center rounded-2xl bg-white/15 text-3xl font-bold text-white shadow-xl ring-4 ring-white/80 backdrop-blur">
                {tileInitial(app.name)}
              </span>
            )}
          </div>
        </div>
        <span className="absolute left-3.5 top-3 text-[11px] font-semibold tabular-nums text-white/90">
          {total.toLocaleString()} {total === 1 ? "view" : "views"} this week
        </span>
        <span
          className={`absolute right-3 top-2.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold backdrop-blur-md ${
            published ? "bg-black/25 text-white ring-1 ring-white/25" : "bg-white/85 text-neutral-700"
          }`}
        >
          <span className="relative flex h-1.5 w-1.5">
            {published && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-75" />}
            <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${published ? "bg-emerald-300" : "bg-neutral-400"}`} />
          </span>
          {takenDown ? "Taken down" : published ? "Live" : "Draft"}
        </span>
      </Link>

      <div className="flex flex-1 flex-col">
        <h2 className="mt-3.5 truncate text-[17px] font-medium tracking-tight text-neutral-950">
          <Link href={coverHref} className="hover:underline">
            {app.name}
          </Link>
        </h2>
        {/* A draft's address goes nowhere yet (an unpublished app never answers), so it is named, not linked. */}
        {published ? (
          <a
            href={previewUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-1 inline-flex max-w-full items-center gap-1 truncate text-sm text-neutral-500 transition hover:text-neutral-950"
          >
            <span className="truncate">
              {app.slug}.{appRoot}
            </span>
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
          </a>
        ) : (
          <p className="mt-1 truncate text-sm text-neutral-500">
            When live: {app.slug}.{appRoot}
          </p>
        )}

        {checklist && !checklist.complete && checklist.next && (
          <Link href={`/dashboard/apps/${app.id}/builder`} className="mt-4 block">
            <span className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-neutral-950">Get live</span>
              <span className="tabular-nums text-neutral-500">
                {checklist.doneCount} of {checklist.total}
              </span>
            </span>
            <span className="mt-2 block h-1 overflow-hidden rounded-full bg-neutral-200">
              <span className="block h-full rounded-full bg-neutral-950" style={{ width: `${(checklist.doneCount / checklist.total) * 100}%` }} />
            </span>
            <span className="mt-2 block truncate text-xs text-neutral-500">
              Next: <span className="font-medium text-neutral-800">{checklist.next.title}</span>
            </span>
          </Link>
        )}

        {/* The big button is the next step on the way to live, in the checklist's own words ("Add your content"), and only
         * says "Edit app" once there is nothing left to do. "Visit" (live apps only; a draft has nowhere to go) and "More"
         * have words, not just icons, on their own row under it. */}
        <div className="mt-5 flex flex-col gap-2">
          <Link
            href={
              next?.id === "visit"
                ? `/dashboard/apps/${app.id}`
                : next
                  ? `/dashboard/apps/${app.id}/builder`
                  : `/dashboard/apps/${app.id}/updates`
            }
            className="inline-flex h-10 min-w-0 items-center justify-center gap-2 rounded-full bg-neutral-950 px-4 text-sm font-semibold text-white transition hover:bg-neutral-800"
          >
            {next ? (
              <ArrowRight className="h-4 w-4 shrink-0" />
            ) : (
              <Pencil className="h-4 w-4 shrink-0" />
            )}
            <span className="truncate">{next ? next.title : "Quick updates"}</span>
          </Link>
          <div className="flex items-center gap-2">
            {published && (
              <a
                href={previewUrl}
                target="_blank"
                rel="noreferrer"
                aria-label={`Visit ${app.name}`}
                className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-neutral-100 px-3.5 text-sm font-semibold text-neutral-700 transition hover:bg-neutral-200 hover:text-neutral-950"
              >
                <Eye className="h-4 w-4" /> Visit
              </a>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={`More for ${app.name}`}
                className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-neutral-100 px-3.5 text-sm font-semibold text-neutral-700 transition hover:bg-neutral-200 hover:text-neutral-950 ${published ? "flex-1" : ""}`}
              >
                <MoreHorizontal className="h-4 w-4" /> More
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  render={<Link href={`/dashboard/apps/${app.id}`} />}
                >
                  Overview and QR code
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {MANAGE_LINKS.filter((item) => item.path !== "gas-stations" || hasGasDirectory).map((item) => (
                  <DropdownMenuItem
                    key={item.path}
                    render={
                      <Link href={`/dashboard/apps/${app.id}/${item.path}`} />
                    }
                  >
                    {item.label}
                  </DropdownMenuItem>
                ))}
                {published && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      render={
                        <a href={previewUrl} target="_blank" rel="noreferrer" />
                      }
                    >
                      Visit app
                    </DropdownMenuItem>
                  </>
                )}
                {canDelete && (
                  <>
                    <DropdownMenuSeparator />
                    <DeleteAppMenuItem appId={app.id} />
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>
      {canDelete && <DeleteAppDialog appId={app.id} appName={app.name} />}
    </article>
  );
}

/**
 * A Scheduling app on the dashboard. It keeps the cover and name, but it is an admin portal rather than a website:
 * no views, no address, no "Get live" list and no "Visit". The card opens the admin home, and the More menu is just
 * the four business tools plus Delete.
 */
function SchedulingAppCard({
  app,
  scheduling,
  canDelete,
}: {
  app: AppRow;
  scheduling: SchedulingCardStats;
  canDelete: boolean;
}) {
  // Taken down by TapAndLaunch: not live, whatever its status says.
  const takenDown = app.suspended_at !== null && app.suspended_at !== undefined;
  const iconUrl = app.manifest.icon_url;
  const tile = tileGradient(app.id);
  const brand = app.theme.primary_color ?? tile.from;
  const cover = app.theme.primary_color
    ? `linear-gradient(135deg, ${brand} 0%, color-mix(in oklab, ${brand} 45%, #0a0a0a) 100%)`
    : `linear-gradient(135deg, ${tile.from} 0%, ${tile.to} 100%)`;
  const coverHref = `/dashboard/apps/${app.id}`;

  return (
    <article className="group relative flex flex-col" style={{ ["--brand" as string]: brand }}>
      <Link
        href={coverHref}
        aria-label={`Open ${app.name}`}
        className="relative block aspect-[16/9] overflow-hidden rounded-lg ring-1 ring-black/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-neutral-950"
        style={{ background: cover }}
      >
        <div className="absolute inset-0 transition duration-500 ease-out group-hover:scale-[1.03]">
          <div aria-hidden className="absolute -right-10 -top-16 h-44 w-44 rounded-full bg-white/15 blur-2xl" />
          <div
            aria-hidden
            className="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.18)_1px,transparent_0)] [background-size:14px_14px] opacity-40"
          />
          <div className="absolute inset-0 grid place-items-center">
            {iconUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- tenant-provided storage URL
              <img src={iconUrl} alt="" className="h-20 w-20 rounded-2xl object-cover shadow-xl ring-4 ring-white/90" />
            ) : (
              <span className="grid h-20 w-20 place-items-center rounded-2xl bg-white/15 text-3xl font-bold text-white shadow-xl ring-4 ring-white/80 backdrop-blur">
                {tileInitial(app.name)}
              </span>
            )}
          </div>
        </div>
        <span className="absolute right-3 top-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/85 px-2.5 py-1 text-[11px] font-semibold text-neutral-700 backdrop-blur-md">
          <span className="h-1.5 w-1.5 rounded-full bg-neutral-400" />
          {takenDown ? "Taken down" : "Admin portal"}
        </span>
      </Link>

      <div className="flex flex-1 flex-col">
        <h2 className="mt-3.5 truncate text-[17px] font-medium tracking-tight text-neutral-950">
          <Link href={coverHref} className="hover:underline">
            {app.name}
          </Link>
        </h2>
        {scheduling.visitsToday !== null && scheduling.customers !== null && (
          <p className="mt-1 truncate text-sm text-neutral-500">
            {schedulingCardSummary(scheduling.visitsToday, scheduling.customers)}
          </p>
        )}

        <div className="mt-5 flex flex-col gap-2">
          <Link
            href={coverHref}
            className="inline-flex h-10 min-w-0 items-center justify-center gap-2 rounded-full bg-neutral-950 px-4 text-sm font-semibold text-white transition hover:bg-neutral-800"
          >
            <ArrowRight className="h-4 w-4 shrink-0" />
            <span className="truncate">Open admin</span>
          </Link>
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={`More for ${app.name}`}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-neutral-100 px-3.5 text-sm font-semibold text-neutral-700 transition hover:bg-neutral-200 hover:text-neutral-950"
            >
              <MoreHorizontal className="h-4 w-4" /> More
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {BUSINESS_TOOLS.map((item) => (
                <DropdownMenuItem
                  key={item.path}
                  render={
                    <Link href={`/dashboard/apps/${app.id}/${item.path}`} />
                  }
                >
                  {item.label}
                </DropdownMenuItem>
              ))}
              {canDelete && (
                <>
                  <DropdownMenuSeparator />
                  <DeleteAppMenuItem appId={app.id} />
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {canDelete && <DeleteAppDialog appId={app.id} appName={app.name} />}
    </article>
  );
}

/** The week's views as a soft white area along the bottom of the cover. */
function Sparkline({ values }: { values: DailyViews }) {
  const w = 300;
  const h = 56;
  const max = Math.max(1, ...values);
  // Inset so the end dot isn't cut off by the card edge.
  const pad = 12;
  const step = (w - 2 * pad) / Math.max(1, values.length - 1);
  const pts = values.map(
    (v, i) => [pad + i * step, h - 6 - (v / max) * (h - 16)] as const,
  );
  const line = pts
    .map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`)
    .join(" ");
  const area = `${line} L${w - pad},${h} L${pad},${h} Z`;
  const [lx, ly] = pts[pts.length - 1] ?? [w, h];
  // The SVG stretches to the card width, so the end dot is HTML to stay round.
  return (
    <div aria-hidden className="absolute inset-x-0 bottom-0 h-14">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        preserveAspectRatio="none"
        className="h-full w-full"
      >
        <path d={area} fill="rgba(255,255,255,0.16)" />
        <path
          d={line}
          fill="none"
          stroke="rgba(255,255,255,0.85)"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow"
        style={{ left: `${(lx / w) * 100}%`, top: `${(ly / h) * 100}%` }}
      />
    </div>
  );
}
