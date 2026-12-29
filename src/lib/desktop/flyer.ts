export const JOBS_APP_SLUG = "stagetimepnw";

export const RICKSHAW_JOB_START = "Start the rickshaw-ig-post job.";

const HANDLE_PATTERN = /^[A-Za-z0-9._]{1,30}$/;

const FLYER_TIME_ZONE = "America/Los_Angeles";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function normalizeHandle(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  let handle = value.trim();
  if (handle.startsWith("@")) {
    handle = handle.slice(1);
  }
  if (!HANDLE_PATTERN.test(handle)) {
    return null;
  }
  return "@" + handle;
}

function pad2(value: number): string {
  return value < 10 ? `0${value}` : `${value}`;
}

function ordinalSuffix(day: number): string {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) {
    return "th";
  }
  switch (day % 10) {
    case 1:
      return "st";
    case 2:
      return "nd";
    case 3:
      return "rd";
    default:
      return "th";
  }
}

function calendarDateInZone(now: Date): { year: number; month: number; day: number } {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: FLYER_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = formatter.formatToParts(now);
  let year = 0;
  let month = 0;
  let day = 0;
  for (const part of parts) {
    if (part.type === "year") {
      year = Number(part.value);
    } else if (part.type === "month") {
      month = Number(part.value);
    } else if (part.type === "day") {
      day = Number(part.value);
    }
  }
  return { year, month, day };
}

export function upcomingFriday(now: Date): { folder: string; label: string } {
  const { year, month, day } = calendarDateInZone(now);
  const baseUtc = Date.UTC(year, month - 1, day);
  const weekday = new Date(baseUtc).getUTCDay();
  const offsetDays = (5 - weekday + 7) % 7;
  const target = new Date(baseUtc + offsetDays * MS_PER_DAY);
  const targetYear = target.getUTCFullYear();
  const targetMonth = target.getUTCMonth() + 1;
  const targetDay = target.getUTCDate();
  const folder = `${pad2(targetMonth)}-${pad2(targetDay)}-${targetYear}`;
  const label = `Friday, ${MONTH_NAMES[targetMonth - 1]} ${targetDay}${ordinalSuffix(targetDay)}`;
  return { folder, label };
}

export const FLYER_HASHTAGS = ["#SeattleComedy","#SeattleStandUp","#SeattleComedyScene","#SeattleLiveEvents","#SeattleThingsToDo","#PNWComedy"] as const;

export function buildFlyerCaption(
  input: { headliner: string; featuring: string; label: string },
  random: () => number = Math.random
): string {
  const pool: string[] = [...FLYER_HASHTAGS];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const swap = pool[i];
    pool[i] = pool[j];
    pool[j] = swap;
  }
  const tags = pool.slice(0, 5).join(" ");
  const lines = [
    `Rickshaw Read the Room Comedy Show is back. ${input.headliner} headlines, ${input.featuring} features.`,
    "",
    `${input.label}, 7-9 PM. Free show.`,
    "",
    "The Rickshaw, 322 N. 105th St, Seattle, WA 98133 (@rickshawseattle)",
    "",
    "Come through for good food, cold drinks, and funny people. Karaoke to follow. Support local comedy.",
    "",
    tags,
  ];
  return lines.join("\n");
}
