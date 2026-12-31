import { onDeckFor, showClock } from "@/lib/openmic/show-clock";
import { estimateStartTimes, setMinutes } from "@/lib/openmic/start-times";
import type { Spotlight } from "@/lib/openmic/spotlight";
import type { LineupEntry } from "@/lib/openmic/selection";

export type BoardRow = { name: string; set: string; time: string; instagram: string | null; state: "performing" | "deck" | "done" | "waiting" };

export function boardRows(input: { lineup: LineupEntry[]; spotlight: Spotlight | null; showDate: string; timeZone: string; hostRow: boolean; now: Date; handleFor: (name: string) => string | null }): BoardRow[] {
  const { lineup, spotlight, showDate, timeZone, hostRow, now, handleFor } = input;
  const labels = estimateStartTimes({ lineup, spotlight, showDate, timeZone, now });
  const clock = showClock({ lineup, spotlight, showDate, hostRow, now });
  const performing = clock.kind === "running" ? clock.index : -1;
  const deck = onDeckFor(clock, lineup.length, hostRow);
  // Rows before this one have had their turn; -1 while idle means the show is over, so all of them have.
  const current = clock.kind === "running" ? clock.index : clock.nextIndex === -1 ? lineup.length : clock.nextIndex;
  return lineup.map((entry, i) => ({
    name: entry.name,
    set: `${setMinutes(entry.set_length)} min`,
    time: labels[i]!.text.replace(/^~/, ""),
    instagram: handleFor(entry.name),
    state: i === performing ? "performing" : i === deck ? "deck" : i < current ? "done" : "waiting",
  }));
}
