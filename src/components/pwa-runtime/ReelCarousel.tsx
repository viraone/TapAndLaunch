"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import type { VideoBlockConfig } from "@/types/database";
import {
  clipOffset,
  countLabel,
  offsetClass,
  spotlightClips,
  stepIndex,
  swipeStep,
  wrapsAround,
} from "@/components/pwa-runtime/reel-carousel";

export function ReelCarousel({ config, live }: { config: VideoBlockConfig; live: boolean }) {
  const clips = spotlightClips(config.clips);
  const count = clips.length;
  const [active, setActive] = useState(0);
  const [lastStep, setLastStep] = useState(0);
  const [started, setStarted] = useState<number[]>([]);
  const [swiped, setSwiped] = useState(false);
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);
  const stageRef = useRef<HTMLDivElement>(null);
  const touchRef = useRef<{ x: number; y: number } | null>(null);
  const wheelLocked = useRef(false);
  const wheelTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const go = useCallback(
    (step: number) => {
      if (count < 2) return;
      videoRefs.current.forEach((v) => v?.pause());
      setActive((a) => stepIndex(a, step, count));
      setLastStep(step);
      setSwiped(true);
    },
    [count],
  );

  useEffect(() => {
    const el = stageRef.current;
    if (!el || count < 2) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      if (wheelTimer.current) clearTimeout(wheelTimer.current);
      wheelTimer.current = setTimeout(() => {
        wheelLocked.current = false;
      }, 180);
      if (!wheelLocked.current && Math.abs(e.deltaX) > 20) {
        wheelLocked.current = true;
        go(e.deltaX > 0 ? 1 : -1);
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      if (wheelTimer.current) clearTimeout(wheelTimer.current);
    };
  }, [count, go]);

  if (count === 0) {
    if (live) return null;
    return (
      <div className="mx-4 my-3 flex h-32 items-center justify-center rounded-2xl border border-dashed text-sm text-muted-foreground">
        No video set
      </div>
    );
  }

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    const target = e.target as HTMLElement;
    if (
      target instanceof HTMLVideoElement &&
      target.controls &&
      t.clientY > target.getBoundingClientRect().bottom - 80
    ) {
      touchRef.current = null;
      return;
    }
    touchRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchRef.current;
    touchRef.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > Math.abs(dy)) {
      const step = swipeStep(dx);
      if (step !== 0) go(step);
    }
  };

  return (
    <section className="w-full overflow-hidden px-4 py-5 @lg:mx-auto @lg:max-w-6xl @lg:px-8 @lg:py-10">
      <h2 className="mb-3 text-center text-2xl font-extrabold tracking-tight @lg:mb-6 @lg:text-4xl">
        {config.heading || "Watch"}
      </h2>
      <div
        ref={stageRef}
        className="grid grid-cols-[minmax(0,1fr)] items-center touch-pan-y"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {clips.map((clip, index) => {
          const offset = clipOffset(index, active, count);
          return (
            <div
              key={clip.url + index}
              className={
                "relative [grid-area:1/1] justify-self-center aspect-[9/16] w-[70%] max-w-[17rem] overflow-hidden rounded-2xl bg-black " +
                (wrapsAround(index, active, lastStep, count)
                  ? "transition-none"
                  : "transition-[transform,opacity] duration-500 ease-out motion-reduce:transition-none") +
                " @lg:w-[20rem] @lg:max-w-none " +
                offsetClass(offset)
              }
            >
              <video
                ref={(el) => {
                  videoRefs.current[index] = el;
                }}
                className="h-full w-full object-cover"
                src={clip.url}
                poster={clip.poster}
                preload="none"
                playsInline
                controls={(offset === 0 && started.includes(index)) || undefined}
              />
              {offset === 0 && !started.includes(index) && (
                <button
                  type="button"
                  aria-label={`Play video ${index + 1}`}
                  className="absolute inset-0 flex items-center justify-center"
                  onClick={() => {
                    setStarted((s) => [...s, index]);
                    videoRefs.current[index]?.play().catch(() => {}); // native controls remain if the browser refuses
                  }}
                >
                  <span className="flex h-16 w-16 items-center justify-center rounded-full bg-red-700 text-white shadow-lg">
                    <Play className="h-7 w-7 translate-x-0.5 fill-current" />
                  </span>
                </button>
              )}
              {offset !== 0 && Math.abs(offset) <= 2 && (
                <button
                  type="button"
                  aria-label={`Show video ${index + 1}`}
                  className="absolute inset-0"
                  onClick={() => go(offset)}
                />
              )}
            </div>
          );
        })}
      </div>
      {count > 1 && (
        <div className="mt-4 flex items-center justify-center gap-6">
          <button
            type="button"
            onClick={() => go(-1)}
            aria-label="Previous video"
            className="hidden h-11 w-24 items-center justify-center opacity-80 hover:opacity-100 @lg:flex"
          >
            <svg width="66" height="18" viewBox="0 0 66 18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <path d="M65 9H1M9 1 1 9l8 8" />
            </svg>
          </button>
          <div className="relative h-[3px] w-40 overflow-hidden rounded-full bg-white/20 @lg:w-64">
            <span
              className="absolute inset-y-0 rounded-full bg-red-600 transition-[left] duration-500"
              style={{ left: `${(active * 100) / count}%`, width: `${100 / count}%` }}
            />
          </div>
          <button
            type="button"
            onClick={() => go(1)}
            aria-label="Next video"
            className="hidden h-11 w-24 items-center justify-center opacity-80 hover:opacity-100 @lg:flex"
          >
            <svg width="66" height="18" viewBox="0 0 66 18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <path d="M1 9h64M57 1l8 8-8 8" />
            </svg>
          </button>
        </div>
      )}
      <p aria-live="polite" className="mt-2 text-center text-sm tracking-widest text-muted-foreground">
        {countLabel(active, count)}
      </p>
      {!swiped && (
        <p className="mt-1 text-center text-base font-semibold @lg:hidden">
          Swipe for more &rsaquo;
        </p>
      )}
    </section>
  );
}
