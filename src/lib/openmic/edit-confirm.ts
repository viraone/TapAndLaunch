import type { LineupEntry } from "./selection";

export interface LineupSpot {
  name: string;
  position: number;
  total: number;
  time: string;
}

export function lineupKey(lineup: LineupEntry[]): string {
  return lineup.map((e) => `${e.name}|${e.set_length}`).join("\n");
}

export function findSpot(lineup: LineupEntry[], name: string): LineupSpot | null {
  if (!name || name.trim() === "") return null;
  const target = name.trim().toLowerCase();
  for (let i = 0; i < lineup.length; i++) {
    if (lineup[i].name.trim().toLowerCase() === target) {
      return {
        name: lineup[i].name,
        position: i + 1,
        total: lineup.length,
        time: lineup[i].start_time,
      };
    }
  }
  return null;
}
