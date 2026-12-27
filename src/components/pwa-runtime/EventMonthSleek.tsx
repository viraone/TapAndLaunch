"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { RuntimeEvent } from "@/components/pwa-runtime/EventBookRuntime";
import { SleekEventCard } from "@/components/pwa-runtime/SleekEventCard";
import {
  DEFAULT_CALENDAR_TIME_ZONE,
  addMonths,
  dayKey,
  groupByDay,
  monthGrid,
  monthLabel,
  monthOfKey,
  type CalendarDay,
} from "@/lib/calendar/month-grid";

const HEADING_FONT = { fontFamily: "var(--font-heading, inherit)" };

/** [full name for the tooltip, one letter shown]. */
const WEEKDAYS = [["Sun", "S"], ["Mon", "M"], ["Tue", "T"], ["Wed", "W"], ["Thu", "T"], ["Fri", "F"], ["Sat", "S"]] as const;

type Month = { year: number; month: number };

/** The month of the first listed event, or today's month when there are none. */
function initialMonth(events: RuntimeEvent[], timeZone: string, todayKey: string): Month {
  for (const event of events) {
    const key = dayKey(event.starts_at, timeZone);
    if (key !== null) return monthOfKey(key);
  }
  return monthOfKey(todayKey);
}

/** The first day of the grid's own month that has an event, in grid order. */
function firstEventDay(grid: CalendarDay[][], byDay: Record<string, RuntimeEvent[]>): string | null {
  for (const row of grid) {
    for (const cell of row) {
      if (cell.inMonth && (byDay[cell.key]?.length ?? 0) > 0) return cell.key;
    }
  }
  return null;
}

function firstDayInMonth(grid: CalendarDay[][]): string | null {
  for (const row of grid) {
    for (const cell of row) {
      if (cell.inMonth) return cell.key;
    }
  }
  return null;
}

function initialSelectedDay(events: RuntimeEvent[], timeZone: string, todayKey: string): string {
  const byDay = groupByDay(events, timeZone);
  if ((byDay[todayKey]?.length ?? 0) > 0) return todayKey;
  const month = initialMonth(events, timeZone, todayKey);
  return firstEventDay(monthGrid(month.year, month.month), byDay) ?? todayKey;
}

/** The sleek look of the month calendar: display only, no booking. Same logic as EventMonthView, so the server and first client render still start from `todayKey`. */
export function EventMonthSleek({ events, todayKey, timeZone = DEFAULT_CALENDAR_TIME_ZONE, ticketLabel }: { events: RuntimeEvent[]; todayKey: string; timeZone?: string; ticketLabel?: string }) {
  const [cursor, setCursor] = useState<Month>(() => initialMonth(events, timeZone, todayKey));
  const [selectedDay, setSelectedDay] = useState<string>(() => initialSelectedDay(events, timeZone, todayKey));

  const byDay = groupByDay(events, timeZone);
  const grid = monthGrid(cursor.year, cursor.month);
  const label = monthLabel(cursor.year, cursor.month);
  const monthHasEvents = grid.some(
    (row) => row.some((cell) => cell.inMonth && (byDay[cell.key]?.length ?? 0) > 0)
  );
  const selectedEvents = byDay[selectedDay] ?? [];

  function showMonth(delta: number) {
    const next = addMonths(cursor.year, cursor.month, delta);
    const nextGrid = monthGrid(next.year, next.month);
    setCursor(next);
    setSelectedDay(firstEventDay(nextGrid, byDay) ?? firstDayInMonth(nextGrid) ?? selectedDay);
  }

  function pickDay(cell: CalendarDay) {
    setSelectedDay(cell.key);
    if (!cell.inMonth) setCursor(monthOfKey(cell.key));
  }

  return (
    <div className="@container">
      <div className="flex flex-col gap-5 @2xl:grid @2xl:grid-cols-[21rem_minmax(0,1fr)] @2xl:items-start @2xl:gap-6">
        <div className="rounded-3xl border border-foreground/10 bg-linear-to-b from-foreground/[0.07] to-foreground/[0.02] px-1 pb-3 pt-3 shadow-[0_24px_60px_-30px_rgba(0,0,0,0.8)] @2xl:px-3">
          <div className="mb-2 flex items-center justify-between gap-2 px-2">
            <p className="text-3xl leading-none" style={HEADING_FONT}>{label}</p>
            <div className="flex gap-2">
              <button type="button" aria-label="Previous month" onClick={() => showMonth(-1)} className="flex size-11 shrink-0 items-center justify-center rounded-full border border-foreground/10 bg-foreground/[0.06] transition hover:bg-foreground/15 active:scale-95">
                <ChevronLeft aria-hidden="true" className="size-5" />
              </button>
              <button type="button" aria-label="Next month" onClick={() => showMonth(1)} className="flex size-11 shrink-0 items-center justify-center rounded-full border border-foreground/10 bg-foreground/[0.06] transition hover:bg-foreground/15 active:scale-95">
                <ChevronRight aria-hidden="true" className="size-5" />
              </button>
            </div>
          </div>
          <div>
            <div className="grid grid-cols-7 text-center">
              {WEEKDAYS.map(([name, letter]) => (
                <div key={name} title={name} className="py-2 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                  {letter}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-y-1.5">
              {grid.flat().map((cell) => {
                const selected = cell.key === selectedDay;
                const hasEvents = (byDay[cell.key]?.length ?? 0) > 0;
                return (
                  <button
                    key={cell.key}
                    type="button"
                    data-day={cell.key}
                    aria-pressed={selected}
                    onClick={() => pickDay(cell)}
                    className={[
                      "relative mx-auto flex h-11 w-full max-w-11 flex-col items-center justify-center rounded-2xl text-base tabular-nums transition active:scale-95",
                      cell.inMonth ? "" : "text-muted-foreground/35",
                      cell.key === todayKey && cell.inMonth && !selected ? "ring-1 ring-inset ring-primary" : "",
                      selected ? "bg-primary font-semibold text-primary-foreground shadow-[0_10px_24px_-8px_var(--primary)]" : hasEvents ? "bg-[var(--accent)]/15 font-semibold ring-1 ring-inset ring-[var(--accent)]/50 hover:bg-[var(--accent)]/25" : "hover:bg-foreground/10",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    <span>{cell.day}</span>
                    {hasEvents && <span data-event-dot="" className={`absolute bottom-1.5 block size-1 rounded-full ${selected ? "bg-primary-foreground" : "bg-[var(--accent)]"}`} />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        <div className="min-w-0 space-y-3">
          {!monthHasEvents ? (
            <p className="text-sm text-muted-foreground">No events in {label}.</p>
          ) : selectedEvents.length === 0 ? (
            <p className="text-sm text-muted-foreground">No events on this day.</p>
          ) : (
            selectedEvents.map((event) => <SleekEventCard key={event.id} event={event} ticketLabel={ticketLabel} />)
          )}
        </div>
      </div>
    </div>
  );
}
