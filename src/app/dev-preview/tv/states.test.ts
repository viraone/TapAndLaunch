import { describe, expect, it } from "vitest";
import { TV_PREVIEW_STATES, tvPreviewState } from "./states";

describe("TV_PREVIEW_STATES", () => {
  it("has exactly the expected keys in order", () => {
    expect(Object.keys(TV_PREVIEW_STATES)).toEqual([
      "running",
      "amber",
      "red",
      "over",
      "between",
      "host",
      "long",
      "between-long",
      "between-last",
      "ken-wagner",
      "mo-wimmer",
      "single-long",
      "last-long",
      "wide-next",
    ]);
  });

  it("gives every state a non-empty name and a positive totalMs", () => {
    for (const [key, state] of Object.entries(TV_PREVIEW_STATES)) {
      expect(state.name.length, key).toBeGreaterThan(0);
      expect(state.totalMs, key).toBeGreaterThan(0);
    }
  });
});

describe("tvPreviewState", () => {
  it("returns the host state", () => {
    expect(tvPreviewState("host")).toEqual(
      expect.objectContaining({
        name: "Viradeth Xayananh",
        label: "Host",
        ms: 300000,
        running: true,
      }),
    );
  });

  it("returns null next for the last speaker between states", () => {
    expect(tvPreviewState("between-last")?.next).toBeNull();
  });

  it("returns null for unknown keys", () => {
    expect(tvPreviewState("nope")).toBeNull();
  });

  it("returns null for inherited object keys", () => {
    expect(tvPreviewState("constructor")).toBeNull();
  });

  it("returns the ken-wagner state", () => {
    expect(tvPreviewState("ken-wagner")).toMatchObject({
      name: "Ken Wagner",
      running: false,
      ms: 180000,
    });
  });
});
