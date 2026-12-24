/** The TV timer states the screenshot check opens, one page each: /dev-preview/tv/<key>. Fixed values, no live data. */
export type TvPreviewState = {
  name: string;
  next: string | null;
  ms: number;
  totalMs: number;
  running: boolean;
  label?: string;
  instagram: string | null;
  nextInstagram: string | null;
};

const EVAN = { name: "Evan Hales", next: "Sterling Washington", instagram: "@evanhales", nextInstagram: "@sterlingwashington" };
const LONG = {
  name: "Bartholomew Featherstonehaugh",
  next: "Alexandria Montgomery-Williams",
  instagram: "@bartholomewfeatherstonehaugh",
  nextInstagram: "@alexandriamontgomerywilliams",
};

export const TV_PREVIEW_STATES: Record<string, TvPreviewState> = {
  running: { ...EVAN, ms: 97000, totalMs: 180000, running: true },
  amber: { ...EVAN, ms: 25000, totalMs: 180000, running: true },
  red: { ...EVAN, ms: 8000, totalMs: 180000, running: true },
  over: { ...EVAN, ms: -12000, totalMs: 180000, running: true },
  between: { ...EVAN, ms: 180000, totalMs: 180000, running: false },
  host: { ...EVAN, name: "Viradeth Xayananh", label: "Host", ms: 300000, totalMs: 300000, running: true },
  long: { ...LONG, ms: 97000, totalMs: 180000, running: true },
  "between-long": { ...LONG, ms: 180000, totalMs: 180000, running: false },
  "between-last": { name: "Madonna", next: null, instagram: null, nextInstagram: null, ms: 180000, totalMs: 180000, running: false },
};

/** The state for a page address, or null when there is none by that name. */
export function tvPreviewState(key: string): TvPreviewState | null {
  return Object.prototype.hasOwnProperty.call(TV_PREVIEW_STATES, key) ? TV_PREVIEW_STATES[key] : null;
}
