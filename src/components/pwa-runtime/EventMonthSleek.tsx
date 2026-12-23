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
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <button type="button" aria-label="Previous month" onClick={() => showMonth(-1)} className="flex size-11 shrink-0 items-center justify-center rounded-full bg-foreground/10 transition hover:bg-foreground/15 active:scale-95">
          <ChevronLeft aria-hidden="true" className="size-5" />
        </button>
        <p className="text-3xl leading-none" style={HEADING_FONT}>{label}</p>
        <button type="button" aria-label="Next month" onClick={() => showMonth(1)} className="flex size-11 shrink-0 items-center justify-center rounded-full bg-foreground/10 transition hover:bg-foreground/15 active:scale-95">
          <ChevronRight aria-hidden="true" className="size-5" />
        </button>
      </div>
      <div>
        <div className="grid grid-cols-7 text-center">
          {WEEKDAYS.map(([name, letter]) => (
            <div key={name} title={name} className="py-1 text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
              {letter}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-y-1">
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
                  "relative mx-auto flex size-11 flex-col items-center justify-center rounded-full text-base transition",
                  cell.inMonth ? "" : "text-muted-foreground/40",
                  cell.key === todayKey && !selected ? "ring-2 ring-primary" : "",
                  selected ? "bg-primary font-semibold text-primary-foreground shadow-[0_8px_20px_-8px_var(--primary)]" : "hover:bg-foreground/10",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <span>{cell.day}</span>
                {hasEvents && <span data-event-dot="" className={`absolute bottom-1 block size-1.5 rounded-full ${selected ? "bg-primary-foreground" : "bg-[var(--accent)]"}`} />}
              </button>
            );
          })}
        </div>
      </div>
      <div className="space-y-3">
        {!monthHasEvents ? (
          <p className="text-sm text-muted-foreground">No events in {label}.</p>
        ) : selectedEvents.length === 0 ? (
          <p className="text-sm text-muted-foreground">No events on this day.</p>
        ) : (
          selectedEvents.map((event) => <SleekEventCard key={event.id} event={event} ticketLabel={ticketLabel} />)
        )}
      </div>
    </div>
  );
}
