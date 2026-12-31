import { describe, it, expect } from "vitest";
import { boardRows } from "./tv-board";
import type { Spotlight } from "@/lib/openmic/spotlight";

const lineup = [
  { name: "Host", set_length: "5 min", start_time: "7:00 PM" },
  { name: "Ann", set_length: "3", start_time: "7:05 PM" },
  { name: "Bob", set_length: "", start_time: "7:08 PM" },
];

const base = {
  lineup,
  showDate: "2026-01-02",
  timeZone: "America/Los_Angeles",
  hostRow: true,
  now: new Date("2026-01-03T03:00:00Z"),
  handleFor: (n: string) => (n === "Ann" ? "@ann" : null),
};

describe("boardRows", () => {
  it("before the show", () => {
    const rows = boardRows({ ...base, spotlight: null });
    expect(rows.map((r) => r.name)).toEqual(["Host", "Ann", "Bob"]);
    expect(rows.map((r) => r.set)).toEqual(["5 min", "3 min", "3 min"]);
    expect(rows.map((r) => r.time)).toEqual(["7:00 PM", "7:05 PM", "7:08 PM"]);
    expect(rows.map((r) => r.instagram)).toEqual([null, "@ann", null]);
    expect(rows[1]!.state).toBe("deck");
    expect(rows.every((r) => r.state !== "performing")).toBe(true);
  });

  it("a comic on stage", () => {
    const spotlight: Spotlight = {
      show_date: "2026-01-02",
      position: 1,
      name: "Ann",
      set_at: "2026-01-03T02:59:00Z",
      set_by: "x",
      stopped_at: null,
    };
    const rows = boardRows({ ...base, spotlight });
    expect(rows.map((r) => r.state)).toEqual(["done", "performing", "deck"]);
    expect(rows.every((r) => !r.time.startsWith("~"))).toBe(true);
  });
});
