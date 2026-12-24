"use client";

import { useSyncExternalStore } from "react";
import { Check, ChevronUp, ImagePlus, Pencil, Ticket, Users } from "lucide-react";
import type { ShowView } from "@/lib/shows/types";
import { countdownLabel, venueName } from "@/lib/shows/card-text";

export type ShowCardTab = "details" | "lineup";

export interface ShowSummaryProps {
  show: ShowView;
  expandedTab: ShowCardTab | null;
  isNext: boolean;
  onOpenTab: (tab: ShowCardTab | null) => void;
}

function formatShowDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function getMonthDay(iso: string): { month: string; day: string } {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return { month: "TBD", day: "—" };
  }
  const month = new Intl.DateTimeFormat("en-US", { month: "short" }).format(date).toUpperCase();
  const day = new Intl.DateTimeFormat("en-US", { day: "numeric" }).format(date);
  return { month, day };
}

export function ShowSummary(props: ShowSummaryProps) {
  const { show, expandedTab, isNext, onOpenTab } = props;

  const isClient = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const countdown = isClient ? countdownLabel(show.startsAt, new Date()) : null;
  const eyebrow = isNext
    ? countdown
      ? `Next up · ${countdown}`
      : "Next up"
    : countdown;

  const detailsOpen = expandedTab === "details";
  const lineupOpen = expandedTab === "lineup";

  const { month, day } = getMonthDay(show.startsAt);
  const formattedDate = formatShowDate(show.startsAt);
  const venue = venueName(show.location);

  const names = show.performers
    .slice(0, 2)
    .map((p) => p.name)
    .join(", ");
  const namesSuffix = show.performers.length > 2 ? ` +${show.performers.length - 2}` : "";

  const n = show.performers.length;

  return (
    <div className="p-4">
      <button
        type="button"
        className="flex w-full items-start gap-3.5 text-left"
        onClick={() => onOpenTab(detailsOpen ? null : "details")}
      >
        {show.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={show.imageUrl}
            alt={`${show.title} flyer`}
            className="h-[88px] w-[88px] shrink-0 rounded-[18px] object-cover"
          />
        ) : (
          <span className="flex h-[88px] w-[88px] shrink-0 flex-col items-center justify-center rounded-[18px] bg-gradient-to-br from-violet-100 to-fuchsia-50">
            <span className="text-xs font-extrabold tracking-widest text-violet-600">{month}</span>
            <span className="text-3xl font-bold leading-none text-slate-900">{day}</span>
          </span>
        )}

        <span className="min-w-0 flex-1">
          {eyebrow ? (
            <span className="block text-[11px] font-extrabold uppercase tracking-[0.12em] text-violet-600">
              {eyebrow}
            </span>
          ) : null}
          <h3 className="mt-1 line-clamp-3 text-[17px] font-bold leading-tight text-slate-900">
            {show.title}
          </h3>
          <span className="mt-1.5 block text-[13px] text-slate-500">{formattedDate}</span>
          {venue !== null ? (
            <span className="block text-[13px] text-slate-500">{venue}</span>
          ) : null}

          {show.performers.length > 0 ? (
            <span className="mt-2.5 flex flex-wrap items-center gap-2">
              <span className="flex -space-x-2">
                {show.performers.slice(0, 3).map((p) =>
                  p.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={p.id}
                      src={p.photoUrl}
                      alt={p.name}
                      className="h-6 w-6 rounded-full ring-2 ring-white object-cover"
                    />
                  ) : (
                    <span
                      key={p.id}
                      className="grid h-6 w-6 place-items-center rounded-full bg-gradient-to-br from-violet-100 to-fuchsia-100 text-[10px] font-bold text-violet-800 ring-2 ring-white"
                    >
                      {p.name.slice(0, 2).toUpperCase()}
                    </span>
                  ),
                )}
              </span>
              <span className="text-xs font-medium text-slate-700">
                {names}
                {namesSuffix}
              </span>
            </span>
          ) : null}
        </span>
      </button>

      <div className="mt-3.5 grid grid-cols-3 gap-2">
        {show.imageUrl ? (
          <button
            type="button"
            onClick={() => onOpenTab("details")}
            className="flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-[18px] px-1 text-[12.5px] font-bold transition active:scale-95 bg-emerald-50 text-emerald-700"
          >
            <Check className="h-5 w-5" />
            Flyer
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onOpenTab("details")}
            className="flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-[18px] px-1 text-[12.5px] font-bold transition active:scale-95 border-[1.5px] border-dashed border-violet-300 text-violet-700"
          >
            <ImagePlus className="h-5 w-5" />
            Add flyer
          </button>
        )}

        {show.ticketUrl ? (
          <button
            type="button"
            onClick={() => onOpenTab("details")}
            className="flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-[18px] px-1 text-[12.5px] font-bold transition active:scale-95 bg-emerald-50 text-emerald-700"
          >
            <Check className="h-5 w-5" />
            Tickets
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onOpenTab("details")}
            className="flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-[18px] px-1 text-[12.5px] font-bold transition active:scale-95 border-[1.5px] border-dashed border-violet-300 text-violet-700"
          >
            <Ticket className="h-5 w-5" />
            Add tickets
          </button>
        )}

        {lineupOpen ? (
          <button
            type="button"
            onClick={() => onOpenTab(lineupOpen ? null : "lineup")}
            aria-expanded={lineupOpen}
            className="flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-[18px] px-1 text-[12.5px] font-bold transition active:scale-95 bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white"
          >
            <ChevronUp className="h-5 w-5" />
            Close
          </button>
        ) : n > 0 ? (
          <button
            type="button"
            onClick={() => onOpenTab(lineupOpen ? null : "lineup")}
            aria-expanded={lineupOpen}
            className="flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-[18px] px-1 text-[12.5px] font-bold transition active:scale-95 bg-emerald-50 text-emerald-700"
          >
            <Check className="h-5 w-5" />
            {`${n} comic${n === 1 ? "" : "s"}`}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onOpenTab(lineupOpen ? null : "lineup")}
            aria-expanded={lineupOpen}
            className="flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-[18px] px-1 text-[12.5px] font-bold transition active:scale-95 border-[1.5px] border-dashed border-violet-300 text-violet-700"
          >
            <Users className="h-5 w-5" />
            Add comics
          </button>
        )}
      </div>

      <button
        type="button"
        aria-expanded={detailsOpen}
        onClick={() => onOpenTab(detailsOpen ? null : "details")}
        className={
          "mt-2.5 flex min-h-11 w-full items-center justify-center gap-2 rounded-full text-sm font-bold transition active:scale-[0.99] " +
          (isNext || detailsOpen ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-900")
        }
      >
        {detailsOpen ? (
          <>
            <ChevronUp className="h-4 w-4" />
            Close details
          </>
        ) : (
          <>
            <Pencil className="h-4 w-4" />
            Edit show
          </>
        )}
      </button>
    </div>
  );
}
