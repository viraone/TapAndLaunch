import { describe, it, expect } from "vitest";
import { lineupKey, findSpot } from "./edit-confirm";
import type { LineupEntry } from "./selection";

describe("lineupKey", () => {
  it("returns empty string for empty lineup", () => {
    expect(lineupKey([])).toBe("");
  });

  it("differs when two entries swap", () => {
    const a: LineupEntry[] = [
      { name: "Alice", set_length: "5", start_time: "8:00 PM" },
      { name: "Bob", set_length: "10", start_time: "8:05 PM" },
    ];
    const b: LineupEntry[] = [
      { name: "Bob", set_length: "10", start_time: "8:00 PM" },
      { name: "Alice", set_length: "5", start_time: "8:05 PM" },
    ];
    expect(lineupKey(a)).not.toBe(lineupKey(b));
  });

  it("does not differ when only start_time changes", () => {
    const a: LineupEntry[] = [
      { name: "Alice", set_length: "5", start_time: "8:00 PM" },
      { name: "Bob", set_length: "10", start_time: "8:05 PM" },
    ];
    const b: LineupEntry[] = [
      { name: "Alice", set_length: "5", start_time: "9:00 PM" },
      { name: "Bob", set_length: "10", start_time: "9:05 PM" },
    ];
    expect(lineupKey(a)).toBe(lineupKey(b));
  });
});

describe("findSpot", () => {
  const lineup: LineupEntry[] = [
    { name: "Ryan", set_length: "5", start_time: "8:00 PM" },
    { name: "Ahmed Guyo", set_length: "10", start_time: "8:08 PM" },
  ];

  it("finds a name with extra whitespace and different casing", () => {
    expect(findSpot(lineup, "  ahmed guyo ")).toEqual({
      name: "Ahmed Guyo",
      position: 2,
      total: 2,
      time: "8:08 PM",
    });
  });

  it("returns null for unknown name", () => {
    expect(findSpot(lineup, "Nobody")).toBeNull();
  });

  it("returns null for empty string", () => {
    expect(findSpot(lineup, "")).toBeNull();
  });
});
