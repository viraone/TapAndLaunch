export const LINEUP_SECONDS = 20;
export const PROMO_SECONDS = 10;
export type TvSlide = "lineup" | "promo";
/** Which picture the TV shows now. Taken from the wall clock, so a reload lands on the same one. */
export function tvSlide(nowMs: number): TvSlide {
  return Math.floor(nowMs / 1000) % (LINEUP_SECONDS + PROMO_SECONDS) < LINEUP_SECONDS ? "lineup" : "promo";
}
