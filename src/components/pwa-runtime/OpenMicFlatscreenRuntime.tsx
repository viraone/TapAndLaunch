"use client";

import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import type { OpenMicSignupBlockConfig } from "@/types/database";
import { showDateFor } from "@/lib/openmic/window";
import { spotlightIndex, useSpotlight, ymd } from "@/lib/openmic/spotlight";
import { applyComicMinutes } from "@/lib/openmic/set-minutes";
import { formatCountdown, hostsDefault, timerTone } from "@/lib/openmic/tv-timer";
import { anchorFresh, showClock } from "@/lib/openmic/show-clock";
import { instagramNameKey } from "@/lib/openmic/instagram-sheet";
import { normalizeInstagram, useLineup, useOpenMicClient, windowOf } from "./OpenMicSignupRuntime";
import { HeaderClock } from "./HeaderClock";
import { boardRows } from "@/lib/openmic/tv-board";
import { useTvBoard } from "@/lib/openmic/tv-screen";
import { TvLineupBoard } from "./TvLineupBoard";
import { formatClock } from "@/lib/format-date";
import { tvSlide } from "@/lib/openmic/tv-rotate";
import { TvRotation } from "./TvRotation";

export const FOLLOW_HANDLE = "@therickshawhaha";

/**
 * The show's flyer full screen for a flat-screen TV at the venue (block view "tv", its own page, e.g. /tv). A black
 * page where the flyer fills everything left of the timer column, cropped top and bottom when its shape does not fit, and nothing else. The timer box in its own right-hand column reads
 * the same lineup, spotlight and estimates as the comics' phones and the hosts' Home.
 */
export function OpenMicFlatscreenRuntime({ config, instagramHandles }: { config: OpenMicSignupBlockConfig; instagramHandles?: Record<string, string> }) {
  const client = useOpenMicClient(config);
  const { board } = useTvBoard(client);
  if (client && board) return <TvBoardScreen client={client} config={config} instagramHandles={instagramHandles} />;
  return (
    <TvScreenFrame flyerUrl={config.flyer_url} showName={config.show_name}>
      {client ? <TvTimerBox client={client} config={config} instagramHandles={instagramHandles} /> : null}
    </TvScreenFrame>
  );
}

/** The TV screen's frame: the flyer on the left and, when there is one, the timer box (children) on the right. Exported so
 *  the dev preview can show any timer state inside the real layout. */
export function TvScreenFrame({ flyerUrl, showName, children }: { flyerUrl?: string | null; showName?: string | null; children?: ReactNode }) {
  return (
    <div className="fixed inset-0 z-[100] flex overflow-hidden bg-black text-white">
      {/* Every size here is in rem, drawn for a 1920x1080 screen: scale the rem with whichever side is tighter, so nothing spills out of a window shorter than 16:9. */}
      <style>{"html{font-size:min(calc(100vw/120),calc(100vh/67.5))}"}</style>
      {/* With the timer beside it the flyer column is as wide as the flyer itself and the timer takes the rest; alone it fills the screen. */}
      <div className="relative flex min-w-0 items-center justify-center overflow-hidden [&:last-child]:flex-1 [&:last-child>img]:object-center [&:not(:last-child)]:w-[min(calc(100vh*1184/1080),calc(100vw-46rem))] [&:not(:last-child)]:shrink-0">
        {flyerUrl ? (
          // The flyer is made in the column's own shape, so on the TV it fills it; on a screen of another shape the gap stays black.
          // eslint-disable-next-line @next/next/no-img-element -- tenant-provided storage URL
          <img src={flyerUrl} alt={`${showName ?? "The show"} flyer`} className="h-full w-full object-contain object-right" />
        ) : (
          <p className="text-2xl font-semibold text-white/70">No flyer yet.</p>
        )}
      </div>
      {children}
    </div>
  );
}

function TvClockStrip() {
  return (
    <div className="flex h-[8.125rem] shrink-0 items-center justify-end gap-4 px-6">
      <HeaderClock className="whitespace-nowrap text-[6.25rem] font-black tabular-nums leading-none tracking-tight text-white/80" />
    </div>
  );
}

/** A clock that ticks every second, for the countdown. */
function useSecond(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

function instagramFor(handles: Record<string, string> | undefined, name?: string | null): string | null {
  if (!handles || !name) return null;
  const raw = handles[instagramNameKey(name)];
  const handle = normalizeInstagram(raw ?? "");
  return handle || null;
}

function InstagramIcon() {
  const gradientId = useId();
  return (
    <svg viewBox="0 0 24 24" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-[1.1em] w-[1.1em] shrink-0" role="img" aria-label="Instagram">
      <defs>
        <linearGradient id={gradientId} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#FEDA75" />
          <stop offset="25%" stopColor="#FA7E1E" />
          <stop offset="50%" stopColor="#D62976" />
          <stop offset="75%" stopColor="#962FBF" />
          <stop offset="100%" stopColor="#4F5BD5" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="20" height="20" rx="6" fill={`url(#${gradientId})`} />
      <rect x="5.5" y="5.5" width="13" height="13" rx="4" stroke="#fff" />
      <circle cx="12" cy="12" r="3.3" stroke="#fff" />
      <circle cx="16.3" cy="7.7" r="1.1" fill="#fff" stroke="none" />
    </svg>
  );
}

function timerFor({ feed, spotlight, now, config, instagramHandles }: { feed: ReturnType<typeof useLineup>["feed"]; spotlight: ReturnType<typeof useSpotlight>["spotlight"]; now: Date; config: OpenMicSignupBlockConfig; instagramHandles?: Record<string, string> }) {
  const window_ = windowOf(config);
  if (!feed || feed.lineup.length === 0) return null;
  const showDay = ymd(showDateFor(window_, now));
  // Before the first START (or when the last START is hours old, a leftover from another day) the hosts are shown under a HOST label with their set length standing still. None after the last STOP.
  if (spotlightIndex(spotlight, feed.lineup, showDay) === -1 || !anchorFresh(spotlight, now)) {
    const hosts = config.host_row === true ? hostsDefault(feed.lineup) : null;
    if (!hosts) return null;
    return <TvTimerPanel name={hosts.name} next={hosts.next} ms={hosts.ms} totalMs={hosts.ms} running label="Host" nextInstagram={instagramFor(instagramHandles, hosts.next)} />;
  }
  const clock = showClock({ lineup: feed.lineup, spotlight, showDate: showDay, hostRow: config.host_row === true, now });
  if (clock.kind === "running") {
    return <TvTimerPanel name={feed.lineup[clock.index]!.name} next={feed.lineup[clock.index + 1]?.name} ms={clock.remainingMs} totalMs={clock.totalMs} running nextInstagram={instagramFor(instagramHandles, feed.lineup[clock.index + 1]?.name)} />;
  }
  if (clock.nextIndex === -1) return null;
  return <TvTimerPanel name={feed.lineup[clock.nextIndex]!.name} next={feed.lineup[clock.nextIndex + 1]?.name} ms={clock.nextMs} totalMs={clock.nextMs} running={false} instagram={instagramFor(instagramHandles, feed.lineup[clock.nextIndex]!.name)} />;
}

function TvTimerBox({ client, config, instagramHandles }: { client: NonNullable<ReturnType<typeof useOpenMicClient>>; config: OpenMicSignupBlockConfig; instagramHandles?: Record<string, string> }) {
  const now = useSecond();
  const { feed: sheetFeed } = useLineup(config.lineup_url, client, undefined, true);
  const { spotlight } = useSpotlight(client);
  const feed = useMemo(() => applyComicMinutes(sheetFeed, spotlight, config.host_row === true), [sheetFeed, spotlight, config.host_row]);
  return timerFor({ feed, spotlight, now, config, instagramHandles });
}

function TvBoardScreen({ client, config, instagramHandles }: { client: NonNullable<ReturnType<typeof useOpenMicClient>>; config: OpenMicSignupBlockConfig; instagramHandles?: Record<string, string> }) {
  const window_ = windowOf(config);
  const now = useSecond();
  const { feed: sheetFeed } = useLineup(config.lineup_url, client, undefined, true);
  const { spotlight } = useSpotlight(client);
  const feed = useMemo(() => applyComicMinutes(sheetFeed, spotlight, config.host_row === true), [sheetFeed, spotlight, config.host_row]);
  const rows = feed
    ? boardRows({
        lineup: feed.lineup,
        spotlight,
        showDate: ymd(showDateFor(window_, now)),
        timeZone: window_.timeZone,
        hostRow: config.host_row === true,
        now,
        handleFor: (name) => instagramFor(instagramHandles, name),
      })
    : [];
  // While a comic is on, the flyer and the timer take the screen instead of the board.
  if (feed && showClock({ lineup: feed.lineup, spotlight, showDate: ymd(showDateFor(window_, now)), hostRow: config.host_row === true, now }).kind === "running") {
    return (
      <TvScreenFrame flyerUrl={config.flyer_url} showName={config.show_name}>
        {timerFor({ feed, spotlight, now, config, instagramHandles })}
      </TvScreenFrame>
    );
  }
  const boardEl = <TvLineupBoard rows={rows} time={formatClock(now, window_.timeZone)} />;
  return (
    <div className="fixed inset-0 z-[100] bg-black">
      {config.promo_url ? (
        <TvRotation slide={tvSlide(now.getTime())} promoUrl={config.promo_url}>
          {boardEl}
        </TvRotation>
      ) : (
        boardEl
      )}
    </div>
  );
}

const TONE = {
  calm: { panel: "bg-[#0c0c0e] ring-[12px] ring-inset ring-[#16a34a]", name: "text-[#38bdf8]", digits: "text-white", next: "text-white", track: "bg-white/10", bar: "bg-[#16a34a]", deck: "bg-[#17171b]", tag: "bg-white text-black", deckName: "text-white", tick: "bg-white" },
  warn: { panel: "bg-[#0c0c0e] ring-[12px] ring-inset ring-[#facc15]", name: "text-[#38bdf8]", digits: "text-white", next: "text-white", track: "bg-white/10", bar: "bg-[#facc15]", deck: "bg-[#17171b]", tag: "bg-white text-black", deckName: "text-white", tick: "bg-white" },
  urgent: { panel: "bg-[#0c0c0e] ring-[12px] ring-inset ring-[#facc15]", name: "text-[#38bdf8]", digits: "text-white", next: "text-white", track: "bg-white/10", bar: "bg-[#facc15]", deck: "bg-[#17171b]", tag: "bg-white text-black", deckName: "text-white", tick: "bg-white" },
  over: { panel: "bg-[#0c0c0e] ring-[12px] ring-inset ring-[#dc2626]", name: "text-[#38bdf8]", digits: "text-white", next: "text-white", track: "bg-white/10", bar: "bg-[#dc2626]", deck: "bg-[#17171b]", tag: "bg-white text-black", deckName: "text-white", tick: "bg-white" },
} as const;

/** Width of each character in ems of the TV's name font (Geist black 900), measured in Chrome and rounded up. */
const TV_NAME_EM: Record<string, number> = {
  a: 0.63, b: 0.67, c: 0.64, d: 0.67, e: 0.64, f: 0.49, g: 0.67, h: 0.64, i: 0.32, j: 0.39, k: 0.69, l: 0.35, m: 0.92,
  n: 0.64, o: 0.66, p: 0.67, q: 0.67, r: 0.46, s: 0.61, t: 0.49, u: 0.64, v: 0.67, w: 0.88, x: 0.7, y: 0.63, z: 0.62,
  A: 0.78, B: 0.73, C: 0.76, D: 0.74, E: 0.64, F: 0.62, G: 0.77, H: 0.74, I: 0.33, J: 0.66, K: 0.73, L: 0.6, M: 0.95,
  N: 0.76, O: 0.81, P: 0.7, Q: 0.8, R: 0.72, S: 0.72, T: 0.64, U: 0.72, V: 0.78, W: 1.07, X: 0.75, Y: 0.68, Z: 0.64,
  "0": 0.72, "1": 0.5, "2": 0.69, "3": 0.68, "4": 0.69, "5": 0.71, "6": 0.66, "7": 0.57, "8": 0.71, "9": 0.67,
  " ": 0.22, "-": 0.43, ":": 0.33, ";": 0.33, ".": 0.27, ",": 0.27, "!": 0.3, "?": 0.62, "'": 0.23, "&": 0.77, "(": 0.36, ")": 0.36, "/": 0.56,
};

/** Width of a name in ems of the TV name font. An unknown character counts as a full em, so the name gets smaller rather than wider. */
export function tvNameEms(name: string): number {
  let ems = 0;
  for (const ch of name) ems += TV_NAME_EM[ch] ?? 1;
  return ems;
}

/** A name sized to fit on one line in the box: the box's cap, but never wider than `room` cqw. */
export function tvNameSize(name: string, max: number, room: number): string {
  return `min(${max}cqh, ${(room / Math.max(tvNameEms(name), 0.01)).toFixed(2)}cqw)`;
}

// "Neon" colors of the On deck card, picked from mock-ups.
const NEON_CARD = "radial-gradient(90% 60% at 0% 100%, #3b0764 0%, transparent 70%) padding-box, linear-gradient(160deg, #0b1c3d, #0c0c0e 60%) padding-box, linear-gradient(135deg, #38bdf8, #a855f7 35%, #ec4899 65%, #fb923c) border-box";
const NEON_PILL = "linear-gradient(90deg, #a855f7, #ec4899, #fb923c)";
const NEON_THEN = "linear-gradient(90deg, #4c1d95, #831843)";

/** Roughly how wide a handle is, in em of the TV's handle font (Geist semibold): each letter's measured width, rounded up. */
export function tvHandleEms(handle: string): number {
  let ems = 0;
  for (const ch of handle) {
    if (".ijlI".includes(ch)) ems += 0.3;
    else if ("ftr1".includes(ch)) ems += 0.4;
    else if ("MW".includes(ch)) ems += 1;
    else if ("mw@".includes(ch)) ems += 0.95;
    else if (ch >= "A" && ch <= "Z") ems += 0.77;
    else if (ch >= "0" && ch <= "9") ems += 0.7;
    else ems += 0.62;
  }
  return ems;
}

/** Font size that keeps a handle on one line: 6cqh when it fits, smaller when the handle is long. `room` is the row's
 *  width in cqw; the icon (1.1em) and the gap (0.4em) come out of it. */
export function tvHandleSize(handle: string, room: number): string {
  return `min(6cqh, ${(room / (1.5 + tvHandleEms(handle))).toFixed(2)}cqw)`;
}

/** The corner box itself, pure so it can be rendered in a test. Not running: the next comic's name leads, with their set
 *  length in a block and who follows. Running: the countdown fills the box; the whole box turns amber for the last 30
 *  seconds (the light) and solid red with white digits, counting up, past the set length. No words on amber or red: the colour says it.
 *  Sized for a comic reading it from the stage, across a bar. */
export function TvTimerPanel({ name, next, ms, totalMs, running, label = "Performing", instagram, nextInstagram }: { name: string; next?: string | null; ms: number; totalMs: number; running: boolean; label?: string; instagram?: string | null; nextInstagram?: string | null }) {
  if (!running) {
    // First word on one line and the rest under it; a one-word name gets one much bigger line.
    const lines = name.replace(" ", "\n");
    const longest = Math.max(0.01, ...lines.split("\n").map((line) => tvNameEms(line)));
    const nameStyle = { fontSize: `min(${lines.includes("\n") ? 21 : 36}cqh, ${(94 / longest).toFixed(2)}cqw)` };
    const [first, ...rest] = lines.split("\n");
    return (
      <div className="relative flex min-w-0 flex-1 flex-col items-stretch p-3">
        <TvClockStrip />
        <div data-fit-box className="flex w-full flex-1 flex-col overflow-hidden rounded-[2rem] border-[12px] border-solid border-transparent [container-type:size]" style={{ background: NEON_CARD }}>
          <div className="flex h-full flex-col justify-between gap-[1.5cqh] px-[3cqw] py-[2.5cqh]">
            <div>
              <span className="inline-block rounded-full px-[3cqw] py-[1.3cqh] text-[length:5.5cqh] font-black uppercase leading-none tracking-[0.22em] text-white" style={{ background: NEON_PILL }}>On deck</span>
            </div>
            <p className="whitespace-pre-line break-normal font-black leading-[0.98] tracking-[-0.01em]" style={nameStyle}>{first}{rest.length > 0 ? <span className="text-[#38bdf8]">{"\n" + rest.join("\n")}</span> : null}</p>
            {instagram ? (
              <p className="flex items-center gap-[0.4em] font-semibold leading-none text-[#f9a8d4]" style={{ fontSize: tvHandleSize(instagram, 94) }}>
                <InstagramIcon />
                <span className="min-w-0 truncate -mb-[0.12em] pb-[0.12em]">{instagram}</span>
              </p>
            ) : (
              <span />
            )}
            <div className="flex items-stretch gap-[2cqw]">
              <div className={`flex flex-col items-center justify-center rounded-[3.5cqh] bg-[#22c55e] px-[3.5cqw] py-[2cqh] text-[#03210f] ${next ? "shrink-0" : "flex-1"}`}>
                <span className="text-[length:13cqh] font-black leading-[0.9]">{Math.round(ms / 60000)}</span>
                <span className="text-[length:3.6cqh] font-black uppercase tracking-[0.2em]">Min</span>
              </div>
              {next ? (
                <div className="flex min-w-0 flex-1 flex-col items-start justify-center gap-[1.2cqh] rounded-[3.5cqh] text-white px-[3cqw] py-[2.5cqh]" style={{ background: NEON_THEN }}>
                  <span className="text-[length:3.6cqh] font-black uppercase leading-none tracking-[0.25em] text-[#7dd3fc]">Then</span>
                  <p className="line-clamp-2 break-normal -mb-[0.12em] pb-[0.12em] font-black leading-[1.1]" style={{ fontSize: `min(7cqh, 6cqw, ${(62 / tvNameEms(next)).toFixed(2)}cqw)` }}>{next}</p>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    );
  }
  const tone = timerTone(ms);
  const t = TONE[tone];
  const left = tone === "over" ? 100 : Math.max(0, Math.min(100, (100 * ms) / totalMs));
  const ticks = tone === "over" ? [] : [60000, 30000].filter((at) => at < totalMs).map((at) => (100 * at) / totalMs);
  const digits = formatCountdown(ms);
  // A longer count ("+0:12") gets smaller digits so it still fits the width.
  const digitSize = digits.length > 5 ? "text-[length:min(28cqw,41cqh)]" : digits.length > 4 ? "text-[length:min(34cqw,41cqh)]" : "text-[length:min(43cqw,41cqh)]";
  return (
    <div className="relative flex min-w-0 flex-1 flex-col items-stretch p-3">
      <TvClockStrip />
      <div data-fit-box className={`relative flex w-full flex-1 flex-col overflow-hidden rounded-[2rem] p-[12px] [container-type:size] ${t.panel}`}>
        <div className="flex h-full flex-col justify-evenly px-[3cqw] py-[1cqh]">
          <div className="flex h-[9cqh] shrink-0 items-center">
            {tone === "calm" ? (
              <p className="flex items-center gap-[0.35em] text-[length:min(8.5cqh,9.4cqw)] font-semibold uppercase leading-none tracking-[0.2em] text-[color:#22c55e]">
                <span className="h-[0.5em] w-[0.5em] shrink-0 animate-pulse rounded-full bg-[#22c55e]" />
                {label}
              </p>
            ) : null}
          </div>
          <p className={`line-clamp-2 break-normal -mb-[0.12em] pb-[0.12em] font-black leading-[1.05] ${t.name}`} style={{ fontSize: tvNameSize(name, 13, 94) }}>{name}</p>
          <p className={`whitespace-nowrap font-black leading-[0.86] tabular-nums tracking-tight ${digitSize} ${t.digits}`}>{digits}</p>
          <div className={`relative h-[4cqh] w-full shrink-0 rounded-full ${t.track}`}>
            <div className={`h-full rounded-full ${t.bar}`} style={{ width: `${left}%` }} />
            {ticks.map((pct) => (
              <span key={pct} className={`absolute inset-y-0 w-1.5 -translate-x-1/2 rounded-full ${t.tick}`} style={{ left: `${pct}%` }} />
            ))}
          </div>
          {next ? (
            <div className={`rounded-[3.5cqh] px-[3cqw] py-[2.5cqh] ${t.deck}`}>
              <span className={`inline-block rounded-full px-[2.6cqw] py-[1.1cqh] text-[length:3.8cqh] font-black uppercase leading-none tracking-[0.25em] ${t.tag}`}>On deck</span>
              <p className={`mt-[1cqh] line-clamp-2 break-normal -mb-[0.12em] pb-[0.12em] font-black leading-[1.05] ${t.deckName}`} style={{ fontSize: tvNameSize(next, 11, 88) }}>{next}</p>
              {nextInstagram ? (
                <p className="mt-[1cqh] flex items-center gap-[0.4em] font-semibold leading-none text-white/70" style={{ fontSize: tvHandleSize(nextInstagram, 88) }}>
                  <InstagramIcon />
                  <span className="min-w-0 truncate -mb-[0.12em] pb-[0.12em]">{nextInstagram}</span>
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
