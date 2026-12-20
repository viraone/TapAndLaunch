"use client";

import { useState } from "react";
import type { ShowClock } from "@/lib/openmic/show-clock";
import { formatCountdown } from "@/lib/openmic/tv-timer";

/** The hosts' three actions. Absent for a comic's phone, which only watches. */
export type ShowClockControls = {
  onStart: () => void;
  onStop: () => void;
  onReset: () => void;
  onSkip: () => void;
  /** A save is in flight: both buttons sit dim until it returns. */
  busy: boolean;
};

/**
 * The show clock, pinned above the tab bar: the digits on the left, STOP and START on the right for hosts. Running:
 * the countdown, red and counting up past the set length. Idle before the show or between comics: the next comic's
 * set length, still. Idle with nobody left (and the show had started): "That's the show" and RESET in START's place.
 * All three buttons (START | STOP | SKIP COMIC) are always there so a host's thumb learns where they are; only the
 * ones that apply are lit. SKIP COMIC is lit only while nobody is on stage and a comic (not the host row) is on deck.
 */
export function ShowClockBar({ clock, started, controls, skipName, defaultConfirming }: { clock: ShowClock; started: boolean; controls?: ShowClockControls; skipName?: string; defaultConfirming?: boolean }) {
  const [confirmName, setConfirmName] = useState<string | null>(defaultConfirming ? (skipName ?? "") : null);
  const confirming = confirmName !== null && confirmName === (skipName ?? "");
  const setConfirming = (on: boolean) => setConfirmName(on ? (skipName ?? "") : null);
  const running = clock.kind === "running";
  const over = running && clock.remainingMs < 0;
  const hot = running && clock.remainingMs <= 10_000;
  const done = !running && clock.nextIndex === -1;
  const digits = running ? formatCountdown(clock.remainingMs) : done ? null : formatCountdown(clock.nextMs);
  const digitSize = digits && digits.length >= 5 ? "text-[1.75rem] min-[390px]:text-[2.25rem]" : "text-[2.25rem] min-[390px]:text-[2.5rem]";
  const stopLit = running && !!controls && !controls.busy;
  const startLit = !running && !!controls && !controls.busy && (!done || started);
  const skipSlot = !running && !done && !!skipName;
  const skipLit = startLit && skipSlot;
  const litStart = "border-transparent bg-primary text-primary-foreground active:opacity-80";
  const litStop = "border-transparent bg-white text-black active:opacity-80";
  const dim = "border-sky-200/30 bg-white/10 text-sky-100/70";
  const button = "shrink-0 rounded-2xl border-2 px-2.5 py-5 text-[13px] font-black tracking-wide disabled:cursor-default";
  const skipButton = "shrink-0 rounded-2xl border-2 px-2 py-4 text-[11px] font-black leading-tight tracking-wide disabled:cursor-default";
  const showConfirm = confirming && skipLit;
  if (showConfirm) {
    return (
      <div className="fixed inset-0 z-[60] flex flex-col justify-end" role="alertdialog" aria-modal="true" aria-label={`Skip ${skipName}?`}>
        <div aria-hidden="true" className="absolute inset-0 bg-black/80" onClick={() => setConfirming(false)} />
        <div className="relative border-t-[5px] border-amber-400 bg-[#121216] px-4 pb-[calc(env(safe-area-inset-bottom)+5.75rem)] pt-5 text-center">
          <div className="mx-auto max-w-md">
            <p className="text-lg font-extrabold text-zinc-300">Skip this comic?</p>
            <p className="my-1 break-words text-[52px] font-black leading-[1.1] text-amber-400">{skipName}</p>
            <button type="button" className="mt-4 h-24 w-full rounded-[18px] bg-primary text-4xl font-black text-primary-foreground active:opacity-80" onClick={() => { setConfirming(false); controls!.onSkip(); }}>
              YES
            </button>
            <button type="button" className="mt-[18px] h-20 w-full rounded-[18px] border-[3px] border-white text-3xl font-black text-white active:opacity-80" onClick={() => setConfirming(false)}>
              NO
            </button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+5.75rem)] z-40 px-3">
      <div
        className={
          "pointer-events-auto relative mx-auto flex max-w-md items-center gap-2 rounded-3xl border-2 px-3 py-3 shadow-lg " +
          (over ? "border-red-500 bg-red-950" : hot ? "border-red-500 bg-[#1f1f24]" : "border-sky-400 bg-[#0e2a47]")
        }
        role="status"
        aria-live="polite"
      >
        {digits ? (
          <p className={"flex-1 " + digitSize + " font-black leading-none tabular-nums tracking-tight " + (hot ? "text-red-400" : "text-white")}>{digits}</p>
        ) : (
          <p className="flex-1 text-base font-black leading-tight text-white">That&apos;s the show</p>
        )}
        {controls && (
          <>
            <button type="button" className={`${button} ${startLit ? litStart : dim}`} disabled={!startLit} onClick={done ? controls.onReset : controls.onStart}>
              {done && started ? "RESET" : "START"}
            </button>
            <button type="button" className={`${button} ${stopLit ? litStop : dim}`} disabled={!stopLit} onClick={controls.onStop}>
              STOP
            </button>
            <button type="button" aria-label="Skip comic" disabled={!skipLit} onClick={() => setConfirming(true)} className={`${skipButton} ${skipLit ? "border-white/70 bg-transparent text-white active:opacity-80" : dim}`}>
              <span className="flex flex-col items-center"><span>SKIP</span><span>COMIC</span></span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
