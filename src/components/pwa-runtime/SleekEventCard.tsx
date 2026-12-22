import { ArrowRight, Clock, MapPin } from "lucide-react";
import type { RuntimeEvent } from "@/components/pwa-runtime/EventBookRuntime";
import { contactCardHref } from "@/components/pwa-runtime/ContactRows";
import { DEFAULT_CALENDAR_TIME_ZONE } from "@/lib/calendar/month-grid";
import { imageSources } from "@/lib/pwa/optimized-image";

const HEADING_FONT = { fontFamily: "var(--font-heading, inherit)" };

const BUTTON_CLASS =
  "group mt-5 flex min-h-12 w-full items-center justify-between gap-3 rounded-[var(--button-radius,0.75rem)] bg-primary py-1.5 pl-5 pr-1.5 text-left text-base font-semibold text-primary-foreground shadow-[0_12px_30px_-14px_var(--primary)] transition hover:brightness-110 active:scale-[0.99]";

function part(date: Date, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("en-US", { ...options, timeZone: DEFAULT_CALENDAR_TIME_ZONE }).format(date).replace(/\u202f/g, " ");
}

/** "Fri · Dec 25" and "7:00 PM – 9:00 PM", always in the venue's time zone so the server and the browser print the same text. */
export function formatEventWhen(startsAt: string, endsAt: string | null): { day: string; time: string } {
  const start = new Date(startsAt);
  const day = part(start, { weekday: "short", month: "short", day: "numeric" }).replace(", ", " · ");
  const clock: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit" };
  const from = part(start, clock);
  const time = endsAt ? `${from} – ${part(new Date(endsAt), clock)}` : from;
  return { day, time };
}

/** One show as a card. Display only: no booking. */
export function SleekEventCard({ event, wide = false }: { event: RuntimeEvent; wide?: boolean }) {
  const when = formatEventWhen(event.starts_at, event.ends_at);
  const flyer = contactCardHref(event.image_url ?? undefined);
  const tickets = contactCardHref(event.ticket_url ?? undefined);

  return (
    <article className={`rounded-2xl border border-foreground/10 bg-foreground/[0.04] p-4 ${wide ? "@lg:p-7" : ""}`}>
      <div className={`flex gap-4 ${wide ? "@lg:gap-8" : ""}`}>
        {flyer && (
          <a href={flyer} target="_blank" rel="noreferrer" className={`block w-24 shrink-0 self-start overflow-hidden rounded-xl border border-foreground/10 ${wide ? "@lg:w-44" : ""}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img {...imageSources(flyer, [96, 256, 384], wide ? "(min-width: 640px) 176px, 96px" : "96px")} alt={`${event.title} flyer`} className="block h-auto w-full bg-foreground/[0.04]" />
          </a>
        )}
        <div className="min-w-0 flex-1">
          <span className="inline-block rounded-full bg-foreground/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">{when.day}</span>
          <h3 className={`mt-2 text-2xl leading-tight ${wide ? "@lg:text-4xl" : ""}`} style={HEADING_FONT}>{event.title}</h3>
          <p className="mt-2 flex items-start gap-2 text-sm text-muted-foreground">
            <Clock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <time dateTime={event.starts_at}>{when.time}</time>
          </p>
          {event.location && (
            <p className="mt-1 flex items-start gap-2 text-sm text-muted-foreground">
              <MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <span className="min-w-0">{event.location}</span>
            </p>
          )}
        </div>
      </div>
      {event.description && <p className={`mt-4 text-sm ${wide ? "@lg:text-base" : ""}`}>{event.description}</p>}
      {tickets && (
        <a href={tickets} target="_blank" rel="noreferrer" className={`${BUTTON_CLASS} ${wide ? "@lg:w-72" : ""}`}>
          <span>Tickets</span>
          <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/20 transition group-hover:translate-x-0.5">
            <ArrowRight className="size-5" />
          </span>
        </a>
      )}
    </article>
  );
}
