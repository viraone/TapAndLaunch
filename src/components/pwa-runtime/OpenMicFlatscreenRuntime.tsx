"use client";

import { useEffect, useId, useMemo, useState } from "react";
import type { OpenMicSignupBlockConfig } from "@/types/database";
import { showDateFor } from "@/lib/openmic/window";
import { spotlightIndex, useSpotlight, ymd } from "@/lib/openmic/spotlight";
import { applyComicMinutes } from "@/lib/openmic/set-minutes";
import { formatCountdown, hostsDefault, timerTone } from "@/lib/openmic/tv-timer";
import { anchorFresh, showClock } from "@/lib/openmic/show-clock";
import { instagramNameKey } from "@/lib/openmic/instagram-sheet";
import { normalizeInstagram, useLineup, useOpenMicClient, windowOf } from "./OpenMicSignupRuntime";
import { HeaderClock } from "./HeaderClock";

export const FOLLOW_HANDLE = "@therickshawhaha";

/**
 * The show's flyer full screen for a flat-screen TV at the venue (block view "tv", its own page, e.g. /tv). A black
 * page where the flyer fills everything left of the timer column, cropped top and bottom when its shape does not fit, and nothing else. The timer box in its own right-hand column reads
 * the same lineup, spotlight and estimates as the comics' phones and the hosts' Home.
 */
export function OpenMicFlatscreenRuntime({ config, instagramHandles }: { config: OpenMicSignupBlockConfig; instagramHandles?: Record<string, string> }) {
  const client = useOpenMicClient(config);
  return (
    <div className="fixed inset-0 z-[100] flex overflow-hidden bg-black text-white">
      {/* Every size here is in rem, drawn for a 1920x1080 screen: scale the rem with whichever side is tighter, so nothing spills out of a window shorter than 16:9. */}
      <style>{"html{font-size:min(calc(100vw/120),calc(100vh/67.5))}"}</style>
      <div className="relative flex min-w-0 flex-1 items-center justify-center overflow-hidden [&:last-child>img]:object-center">
        {config.flyer_url ? (
          // The flyer is made in the column's own shape, so on the TV it fills it; on a screen of another shape the gap stays black.
          // eslint-disable-next-line @next/next/no-img-element -- tenant-provided storage URL
          <img src={config.flyer_url} alt={`${config.show_name ?? "The show"} flyer`} className="h-full w-full object-contain object-right" />
        ) : (
          <p className="text-2xl font-semibold text-white/70">No flyer yet.</p>
        )}
      </div>
      {client ? <TvTimerBox client={client} config={config} instagramHandles={instagramHandles} /> : null}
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
    <svg viewBox="0 0 24 24" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-9 w-9 shrink-0" role="img" aria-label="Instagram">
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

function TvTimerBox({ client, config, instagramHandles }: { client: NonNullable<ReturnType<typeof useOpenMicClient>>; config: OpenMicSignupBlockConfig; instagramHandles?: Record<string, string> }) {
  const window_ = windowOf(config);
  const now = useSecond();
  const { feed: sheetFeed } = useLineup(config.lineup_url, client, undefined, true);
  const { spotlight } = useSpotlight(client);
  const feed = useMemo(() => applyComicMinutes(sheetFeed, spotlight, config.host_row === true), [sheetFeed, spotlight, config.host_row]);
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

const TONE = {
  calm: { panel: "bg-[#0c0c0e] ring-[12px] ring-inset ring-[#16a34a]", name: "text-[#38bdf8]", digits: "text-white", next: "text-white", track: "bg-white/10", bar: "bg-[#16a34a]", deck: "bg-[#17171b]", tag: "bg-white text-black", deckName: "text-white", tick: "bg-white" },
  warn: { panel: "bg-[#0c0c0e] ring-[12px] ring-inset ring-[#facc15]", name: "text-[#38bdf8]", digits: "text-white", next: "text-white", track: "bg-white/10", bar: "bg-[#facc15]", deck: "bg-[#17171b]", tag: "bg-white text-black", deckName: "text-white", tick: "bg-white" },
  urgent: { panel: "bg-[#0c0c0e] ring-[12px] ring-inset ring-[#facc15]", name: "text-[#38bdf8]", digits: "text-white", next: "text-white", track: "bg-white/10", bar: "bg-[#facc15]", deck: "bg-[#17171b]", tag: "bg-white text-black", deckName: "text-white", tick: "bg-white" },
  over: { panel: "bg-[#0c0c0e] ring-[12px] ring-inset ring-[#dc2626]", name: "text-[#38bdf8]", digits: "text-white", next: "text-white", track: "bg-white/10", bar: "bg-[#dc2626]", deck: "bg-[#17171b]", tag: "bg-white text-black", deckName: "text-white", tick: "bg-white" },
} as const;

/** The corner box itself, pure so it can be rendered in a test. Not running: the next comic's name leads, with their set
 *  length as a pill and who follows. Running: the countdown fills the box; the whole box turns amber for the last 30
 *  seconds (the light) and solid red with white digits, counting up, past the set length. No words on amber or red: the colour says it.
 *  Sized for a comic reading it from the stage, across a bar. */
export function TvTimerPanel({ name, next, ms, totalMs, running, label = "Performing", instagram, nextInstagram }: { name: string; next?: string | null; ms: number; totalMs: number; running: boolean; label?: string; instagram?: string | null; nextInstagram?: string | null }) {
  if (!running) {
    return (
      <div className="relative flex w-[46rem] shrink-0 flex-col items-stretch p-3">
        <TvClockStrip />
        <div className="flex w-full flex-1 flex-col justify-center rounded-[2rem] bg-[#0c0c0e] p-10 ring-1 ring-white/10">
          <p className="text-3xl font-semibold uppercase tracking-[0.3em] text-primary">On deck</p>
          <p className="mt-6 line-clamp-2 break-words text-8xl font-black leading-[1.05]">{name}</p>
          {instagram ? (
            <p className="mt-3 flex items-center gap-3 text-4xl font-semibold leading-none text-white/70">
              <InstagramIcon />
              <span className="min-w-0 break-words">{instagram}</span>
            </p>
          ) : null}
          <div className="mt-8 flex items-center gap-5">
            <span className="shrink-0 rounded-full bg-white px-7 py-2 text-4xl font-bold tabular-nums text-black">{`${Math.round(ms / 60000)} min`}</span>
            {next ? <span className="min-w-0 truncate text-3xl text-white/60">{`then ${next}`}</span> : null}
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
  return (
    <div className="relative flex w-[46rem] shrink-0 flex-col items-stretch p-3">
      <TvClockStrip />
      <div className={`relative flex w-full flex-1 flex-col justify-center overflow-hidden rounded-[2rem] p-7 ${t.panel}`}>
        <div className="relative">
          <div className="flex h-12 items-center justify-between gap-6">
            {tone === "calm" ? (
              <p className={`flex shrink-0 items-center gap-4 ${label === "Host" ? "text-[3.25rem]" : "text-4xl"} font-semibold uppercase tracking-[0.2em] text-[color:#22c55e]`}>
                <span className="h-6 w-6 shrink-0 animate-pulse rounded-full bg-[#22c55e]" />
                {label}
              </p>
            ) : (
              <span />
            )}
          </div>
          <p className={`mt-3 line-clamp-2 break-words text-8xl font-black leading-[1.02] ${t.name}`}>{name}</p>
          <p className={`mt-1 mb-1 font-black leading-none tabular-nums tracking-tight ${digits.length > 5 ? "text-[9rem]" : digits.length > 4 ? "text-[12rem]" : "text-[16rem]"} ${t.digits}`}>{digits}</p>
          <div className={`relative mt-0 h-8 w-full rounded-full ${t.track}`}>
            <div className={`h-8 rounded-full ${t.bar}`} style={{ width: `${left}%` }} />
            {ticks.map((pct) => (
              <span key={pct} className={`absolute inset-y-0 w-1.5 -translate-x-1/2 rounded-full ${t.tick}`} style={{ left: `${pct}%` }} />
            ))}
          </div>
          {next ? (
            <div className={`mt-6 rounded-3xl px-7 py-5 ${t.deck}`}>
              <span className={`inline-block rounded-full px-6 py-2 text-3xl font-black uppercase tracking-[0.25em] ${t.tag}`}>On deck</span>
              <p className={`mt-3 line-clamp-2 break-words text-7xl font-black leading-[1.02] ${t.deckName}`}>{next}</p>
              {nextInstagram ? (
                <p className="mt-3 flex items-center gap-3 text-4xl font-semibold leading-none text-white/70">
                  <InstagramIcon />
                  <span className="min-w-0 break-words">{nextInstagram}</span>
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
