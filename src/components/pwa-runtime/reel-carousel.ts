import type { VideoBlockConfig } from "@/types/database";

export type ReelClip = { url: string; poster?: string };

/** Keeps only clips with a non-empty url, in order, at most 12. */
export function spotlightClips(
  clips: VideoBlockConfig["clips"],
): ReelClip[] {
  if (!clips) return [];
  return clips
    .filter((c) => c.url)
    .slice(0, 12)
    .map((c) => ({ url: c.url!, poster: c.poster }));
}

/** How many places clip `index` sits from the middle clip `active`, going the short way round the loop. */
export function clipOffset(
  index: number,
  active: number,
  count: number,
): number {
  if (count <= 0) return 0;
  let d = (((index - active) % count) + count) % count;
  if (d > count / 2) d -= count;
  return d;
}

/** Next middle clip after moving `step` places, wrapping round. count <= 0 -> 0. */
export function stepIndex(
  active: number,
  step: number,
  count: number,
): number {
  if (count <= 0) return 0;
  return (((active + step) % count) + count) % count;
}

/** A finger swipe of dx pixels: dx <= -40 -> 1, dx >= 40 -> -1, otherwise 0. */
export function swipeStep(dx: number): number {
  if (dx <= -40) return 1;
  if (dx >= 40) return -1;
  return 0;
}

/** "03 / 06" for active 2, count 6 (both padded to two digits). */
export function countLabel(active: number, count: number): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(active + 1)} / ${pad(count)}`;
}

/** Tailwind classes that place a clip. */
export function offsetClass(offset: number): string {
  if (offset === 0)
    return "z-30 [transform:translateX(0)_scale(1)]";
  if (offset === -1)
    return "z-20 [transform:translateX(-99%)_scale(0.9)] @lg:[transform:translateX(-95%)_scale(0.75)]";
  if (offset === 1)
    return "z-20 [transform:translateX(99%)_scale(0.9)] @lg:[transform:translateX(95%)_scale(0.75)]";
  if (offset === -2)
    return "z-10 opacity-60 [transform:translateX(-195%)_scale(0.9)] @lg:[transform:translateX(-178%)_scale(0.75)]";
  if (offset === 2)
    return "z-10 opacity-60 [transform:translateX(195%)_scale(0.9)] @lg:[transform:translateX(178%)_scale(0.75)]";
  if (offset < -2)
    return "z-0 opacity-0 pointer-events-none [transform:translateX(-260%)_scale(0.75)]";
  return "z-0 opacity-0 pointer-events-none [transform:translateX(260%)_scale(0.75)]";
}

// True when the last move of `step` places carried this clip from one end of the row to the other.
export function wrapsAround(index: number, active: number, step: number, count: number): boolean {
  if (step === 0 || count <= 0) return false;
  return clipOffset(index, active - step, count) - clipOffset(index, active, count) !== step;
}
