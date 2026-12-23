import { describe, expect, it } from "vitest";
import {
  chatDayLabel,
  chatTimeLabel,
  startsNewDay,
} from "./chat-dates";

const at = (day: number, hour: number, minute: number) =>
  new Date(2026, 11, day, hour, minute).toISOString();

describe("chatDayLabel", () => {
  it("formats a valid date", () => {
    expect(chatDayLabel(at(21, 12, 13))).toBe("Monday, Dec 21");
  });

  it("returns empty string for invalid date", () => {
    expect(chatDayLabel("nope")).toBe("");
  });
});

describe("chatTimeLabel", () => {
  it("formats a valid time", () => {
    expect(chatTimeLabel(at(22, 8, 17)).replace(/\s/g, " ")).toBe(
      "8:17 AM"
    );
  });

  it("returns empty string for invalid date", () => {
    expect(chatTimeLabel("nope")).toBe("");
  });
});

describe("startsNewDay", () => {
  it("returns true when previousIso is null", () => {
    expect(startsNewDay(at(21, 9, 0), null)).toBe(true);
  });

  it("returns false when same day", () => {
    expect(startsNewDay(at(21, 23, 0), at(21, 9, 0))).toBe(false);
  });

  it("returns true when different day", () => {
    expect(startsNewDay(at(22, 0, 5), at(21, 23, 55))).toBe(true);
  });

  it("returns false when iso is invalid", () => {
    expect(startsNewDay("nope", null)).toBe(false);
  });
});
