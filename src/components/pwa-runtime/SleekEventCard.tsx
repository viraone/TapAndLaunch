import { ArrowRight, ArrowUpRight, Clock, MapPin } from "lucide-react";
import type { RuntimeEvent, RuntimeEventPerformer } from "@/components/pwa-runtime/EventBookRuntime";
import { contactCardHref } from "@/components/pwa-runtime/ContactRows";
import { DEFAULT_CALENDAR_TIME_ZONE } from "@/lib/calendar/month-grid";
import { imageSources } from "@/lib/pwa/optimized-image";
import { instagramProfileUrl, isSafeHttpUrl } from "@/lib/shows/validation";

const HEADING_FONT = { fontFamily: "var(--font-heading, inherit)" };

const BUTTON_CLASS =
  "group flex min-h-12 w-full items-center justify-between gap-3 rounded-[var(--button-radius,0.75rem)] py-1.5 pl-5 pr-1.5 text-left text-base font-semibold transition hover:brightness-110 active:scale-[0.99]";

const PERFORM_SIGNUP = /\s*Sign up to perform at\s+((?:https?:\/\/)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/\S*?)?)\.?(?=\s|$)/i;

// Splits a "Sign up to perform at <url>" sentence out of the description, returning the remaining text and the URL.
export function splitPerformSignup(description: string): { text: string; url: string | null } {
  const match = description.match(PERFORM_SIGNUP);
  if (!match) return { text: description, url: null };
  const text = description.replace(PERFORM_SIGNUP, "").trim();
  const raw = match[1];
  const url = /^https?:\/\//i.test(raw) ? raw : "https://" + raw;
  return { text, url };
}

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

function LineupRow({ performer }: { performer: RuntimeEventPerformer }) {
  const igUrl = instagramProfileUrl(performer.instagram);
  const body = (
    <>
      <span className="size-12 shrink-0 rounded-full bg-linear-to-br from-primary to-[var(--accent)] p-0.5">
        {performer.photo_url && isSafeHttpUrl(performer.photo_url) ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={performer.photo_url} alt="" className="size-full rounded-full object-cover" />
        ) : (
          <span aria-hidden="true" className="flex size-full items-center justify-center rounded-full bg-background text-xl" style={HEADING_FONT}>{performer.name.charAt(0).toUpperCase()}</span>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="min-w-0 break-words text-base font-semibold">{performer.name}</span>
          {performer.role && <span className="rounded-full bg-[var(--accent)]/15 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] ring-1 ring-inset ring-[var(--accent)]/30">{performer.role}</span>}
        </span>
        {igUrl && <span className="block truncate text-sm text-muted-foreground">@{performer.instagram}</span>}
      </span>
      {igUrl && <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition group-hover:text-[var(--accent)]" />}
    </>
  );
  return igUrl ? <a href={igUrl} target="_blank" rel="noreferrer" className="group flex min-h-16 items-center gap-3 rounded-2xl border border-foreground/10 bg-foreground/[0.04] p-2 pr-3 transition hover:border-[var(--accent)]/50 hover:bg-foreground/[0.08] active:scale-[0.99]">{body}</a> : <div className="group flex min-h-16 items-center gap-3 rounded-2xl border border-foreground/10 bg-foreground/[0.04] p-2 pr-3">{body}</div>;
}

/** One show as a card. Display only: no booking. */
export function SleekEventCard({ event, wide = false, ticketLabel }: { event: RuntimeEvent; wide?: boolean; ticketLabel?: string }) {
  const when = formatEventWhen(event.starts_at, event.ends_at);
  const flyer = contactCardHref(event.image_url ?? undefined);
  const tickets = contactCardHref(event.ticket_url ?? undefined);
  const signup = splitPerformSignup(event.description ?? "");
  const lineup = event.performers ?? [];

  return (
    <article className={`relative isolate overflow-hidden rounded-3xl border border-foreground/10 bg-linear-to-b from-foreground/[0.08] to-foreground/[0.02] p-4 pt-5 shadow-[0_24px_60px_-30px_rgba(0,0,0,0.8)] ${wide ? "@lg:p-7" : ""}`}>
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-linear-to-r from-primary via-[var(--accent)] to-primary" />
      <span aria-hidden="true" className="pointer-events-none absolute -right-20 -top-20 -z-10 size-56 rounded-full bg-primary/25 blur-3xl" />
      <div className={`flex gap-4 ${wide ? "@lg:gap-8" : ""}`}>
        {flyer && (
          <a href={flyer} target="_blank" rel="noreferrer" className={`block w-24 shrink-0 self-start overflow-hidden rounded-xl border border-foreground/10 ${wide ? "@lg:w-44" : ""}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img {...imageSources(flyer, [96, 256, 384], wide ? "(min-width: 640px) 176px, 96px" : "96px")} alt={`${event.title} flyer`} className="block h-auto w-full bg-foreground/[0.04]" />
          </a>
        )}
        <div className="min-w-0 flex-1">
          <span className="inline-block rounded-full bg-[var(--accent)]/15 px-3 py-1 text-xs font-bold uppercase tracking-widest text-[var(--accent)] ring-1 ring-inset ring-[var(--accent)]/30">{when.day}</span>
          <h3 className={`mt-3 text-3xl leading-none ${wide ? "@lg:text-5xl" : ""}`} style={HEADING_FONT}>{event.title}</h3>
          <p className="mt-3 flex items-center gap-2.5 text-sm font-medium">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-foreground/[0.08]">
              <Clock aria-hidden="true" className="size-4 text-[var(--accent)]" />
            </span>
            <time dateTime={event.starts_at}>{when.time}</time>
          </p>
          {event.location && (
            <p className="mt-2 flex items-center gap-2.5 text-sm text-muted-foreground">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-foreground/[0.08]">
                <MapPin aria-hidden="true" className="size-4 text-[var(--accent)]" />
              </span>
              <span className="min-w-0">{event.location}</span>
            </p>
          )}
        </div>
      </div>
      {signup.text && <p className={`mt-4 text-sm ${wide ? "@lg:text-base" : ""}`}>{signup.text}</p>}
      {lineup.length > 0 && (
        <div className="mt-5">
          <div className="flex items-center gap-3">
            <h4 className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--accent)]">Lineup</h4>
            <span aria-hidden="true" className="h-px flex-1 bg-foreground/10" />
          </div>
          <ul className={`mt-3 grid grid-cols-1 gap-2 ${wide ? "@lg:grid-cols-2 @lg:gap-x-6" : ""}`}>
            {lineup.map((performer) => (
              <li key={performer.id} className="min-w-0">
                <LineupRow performer={performer} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {(tickets || signup.url) && (
        <div className={`mt-5 flex flex-col gap-3 ${wide ? "@lg:flex-row" : ""}`}>
          {tickets && (
            <a href={tickets} target="_blank" rel="noreferrer" className={`${BUTTON_CLASS} bg-primary text-primary-foreground shadow-[0_12px_30px_-14px_var(--primary)] ${wide ? "@lg:w-72" : ""}`}>
              <span>{ticketLabel?.trim() || "Tickets"}</span>
              <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/20 transition group-hover:translate-x-0.5">
                <ArrowRight className="size-5" />
              </span>
            </a>
          )}
          {signup.url && (
            <a href={signup.url} target="_blank" rel="noreferrer" className={`${BUTTON_CLASS} border border-foreground/25 text-foreground ${wide ? "@lg:w-72" : ""}`}>
              <span>Sign up to perform</span>
              <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-foreground/10 transition group-hover:translate-x-0.5">
                <ArrowRight className="size-5" />
              </span>
            </a>
          )}
        </div>
      )}
    </article>
  );
}
