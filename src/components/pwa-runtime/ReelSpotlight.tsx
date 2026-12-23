"use client";

import { useRef, useState } from "react";
import { Play } from "lucide-react";
import type { VideoBlockConfig } from "@/types/database";

export type ReelClip = { url: string; poster?: string };

// Keeps only clips that have a non-empty url, at most the first 3, in order.
export function spotlightClips(clips: VideoBlockConfig["clips"]): ReelClip[] {
  if (!clips) return [];
  return clips
    .filter((c) => c.url)
    .slice(0, 3)
    .map((c) => ({ url: c.url!, poster: c.poster }));
}

// Desktop order so the first (featured) clip sits in the middle.
export function clipOrderClass(index: number, count: number): string {
  if (count !== 3) return "";
  if (index === 0) return "@lg:order-2";
  if (index === 1) return "@lg:order-1";
  if (index === 2) return "@lg:order-3";
  return "";
}

export function ReelSpotlight({ config, live }: { config: VideoBlockConfig; live: boolean }) {
  const clips = spotlightClips(config.clips);
  const [started, setStarted] = useState<boolean[]>([]);
  const gridRef = useRef<HTMLDivElement>(null);

  if (clips.length === 0) {
    if (live) return null;
    return (
      <div className="mx-4 my-3 flex h-32 items-center justify-center rounded-2xl border border-dashed text-sm text-muted-foreground">
        No video set
      </div>
    );
  }

  const handlePlay = (index: number) => {
    setStarted((prev) => {
      const next = [...prev];
      next[index] = true;
      return next;
    });
    const grid = gridRef.current;
    if (!grid) return;
    const videos = grid.querySelectorAll("video");
    videos.forEach((v, i) => {
      if (i !== index) v.pause();
    });
    videos[index]?.play().catch(() => {}); // native controls remain if the browser refuses
  };

  return (
    <section className="px-4 py-5 @lg:mx-auto @lg:max-w-6xl @lg:px-8 @lg:py-10">
      <h2 className="mb-3 text-center text-2xl font-extrabold tracking-tight @lg:mb-6 @lg:text-4xl">
        {config.heading || "Watch"}
      </h2>
      <div
        ref={gridRef}
        className="grid grid-cols-2 gap-3 @lg:flex @lg:items-center @lg:justify-center @lg:gap-6"
      >
        {clips.map((clip, index) => (
          <div
            key={index}
            className={
              index === 0
                ? "relative aspect-[9/16] w-full overflow-hidden rounded-2xl bg-black col-span-2 mx-auto max-w-[19rem] @lg:mx-0 @lg:min-w-0 @lg:max-w-[360px] @lg:flex-[4] " + clipOrderClass(index, clips.length)
                : "relative aspect-[9/16] w-full overflow-hidden rounded-2xl bg-black @lg:min-w-0 @lg:max-w-[270px] @lg:flex-[3] " + clipOrderClass(index, clips.length)
            }
          >
            <video
              className="h-full w-full object-cover"
              src={clip.url}
              poster={clip.poster}
              preload="none"
              playsInline
              controls={started[index] || undefined}
              onPlay={() => {
                const grid = gridRef.current;
                if (!grid) return;
                const videos = grid.querySelectorAll("video");
                videos.forEach((v, i) => {
                  if (i !== index) v.pause();
                });
              }}
            />
            {!started[index] && (
              <button
                type="button"
                aria-label={`Play video ${index + 1}`}
                className="absolute inset-0 flex items-center justify-center"
                onClick={() => handlePlay(index)}
              >
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-red-700 text-white shadow-lg">
                  <Play className="h-7 w-7 translate-x-0.5 fill-current" />
                </span>
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
