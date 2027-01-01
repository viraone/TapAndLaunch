import { describe, expect, it } from "vitest";
import { tvSlide } from "./tv-rotate";

describe("tvSlide", () => {
  it("shows the lineup 20 seconds, then the promo 10, then starts over", () => {
    expect([0, 19_999, 20_000, 29_999, 30_000].map(tvSlide)).toEqual(["lineup", "lineup", "promo", "promo", "lineup"]);
  });
});
