import { describe, expect, it } from "vitest";
import { countdownLabel, venueName } from "./card-text";

describe("countdownLabel", () => {
  it("returns 'Today' for same day", () => {
    const now = new Date(2026, 11, 23, 15, 0);
    const show = new Date(2026, 11, 23, 19, 0).toISOString();
    expect(countdownLabel(show, now)).toBe("Today");
  });

  it("returns 'Today' for show earlier the same day", () => {
    const now = new Date(2026, 11, 23, 20, 0);
    const show = new Date(2026, 11, 23, 10, 0).toISOString();
    expect(countdownLabel(show, now)).toBe("Today");
  });

  it("returns 'Tomorrow' for next day", () => {
    const now = new Date(2026, 11, 23, 15, 0);
    const show = new Date(2026, 11, 24, 19, 0).toISOString();
    expect(countdownLabel(show, now)).toBe("Tomorrow");
  });

  it("returns 'In 2 days' for Dec 25", () => {
    const now = new Date(2026, 11, 23, 15, 0);
    const show = new Date(2026, 11, 25, 19, 0).toISOString();
    expect(countdownLabel(show, now)).toBe("In 2 days");
  });

  it("returns 'In 11 days' for Jan 3 2027", () => {
    const now = new Date(2026, 11, 23, 15, 0);
    const show = new Date(2027, 0, 3, 19, 0).toISOString();
    expect(countdownLabel(show, now)).toBe("In 11 days");
  });

  it("returns null for yesterday", () => {
    const now = new Date(2026, 11, 24, 15, 0);
    const show = new Date(2026, 11, 23, 19, 0).toISOString();
    expect(countdownLabel(show, now)).toBeNull();
  });

  it("returns null for unparsable date", () => {
    const now = new Date(2026, 11, 23, 15, 0);
    expect(countdownLabel("nonsense", now)).toBeNull();
  });
});

describe("venueName", () => {
  it("extracts venue name before first comma", () => {
    expect(
      venueName("The Rickshaw Restaurant & Lounge, 322 N. 105th St., Seattle")
    ).toBe("The Rickshaw Restaurant & Lounge");
  });

  it("returns null for null input", () => {
    expect(venueName(null)).toBeNull();
  });

  it("returns null for whitespace-only input", () => {
    expect(venueName("  ")).toBeNull();
  });

  it("returns whole string when no comma", () => {
    expect(venueName("Back room")).toBe("Back room");
  });
});
