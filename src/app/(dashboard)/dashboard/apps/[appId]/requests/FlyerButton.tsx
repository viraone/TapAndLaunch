"use client";

import { useRef, useState } from "react";
import { Check, ImageUp, Loader2, RotateCcw } from "lucide-react";
import { isFlyerImageFile } from "@/lib/client-requests/flyer-caption";
import type { FlyerJobView } from "@/lib/client-requests/flyer-types";

interface FlyerButtonFile {
  name: string;
  type: string;
}

/**
 * One compact row per still image on a client message: tapping "Ok" queues the flyer
 * for the owner's MacBook to save under RickShawHAHA/MM-DD-YYYY/ and stage on
 * emulator-5554 up to Add audio (never presses Share).
 */
export function FlyerButton({
  appId,
  requestId,
  files,
  jobs,
  onQueued,
}: {
  appId: string;
  requestId: string;
  files: FlyerButtonFile[];
  jobs: FlyerJobView[];
  onQueued: () => void;
}) {
  const [busyIndex, setBusyIndex] = useState<number | null>(null);
  const busyRef = useRef<number | null>(null);
  const [errors, setErrors] = useState<Record<number, string>>({});

  const imageIndexes = files
    .map((file, index) => ({ file, index }))
    .filter(({ file }) => isFlyerImageFile(file));

  if (imageIndexes.length === 0) return null;

  const jobByIndex = new Map(jobs.map((job) => [job.fileIndex, job]));

  async function queue(fileIndex: number) {
    if (busyRef.current !== null) return;
    busyRef.current = fileIndex;
    setBusyIndex(fileIndex);
    setErrors((prev) => {
      const next = { ...prev };
      delete next[fileIndex];
      return next;
    });
    try {
      const res = await fetch(
        `/api/apps/${appId}/client-requests/${encodeURIComponent(requestId)}/flyer`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fileIndex }),
        }
      );
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setErrors((prev) => ({
          ...prev,
          [fileIndex]: data?.error ?? "Couldn't queue that flyer.",
        }));
        return;
      }
      onQueued();
    } catch {
      setErrors((prev) => ({
        ...prev,
        [fileIndex]: "Couldn't reach the server. Check your connection and try again.",
      }));
    } finally {
      busyRef.current = null;
      setBusyIndex(null);
    }
  }

  return (
    <div className="mt-2 flex flex-col gap-1.5">
      {imageIndexes.map(({ file, index }) => {
        const job = jobByIndex.get(index);
        const busy = busyIndex === index;
        const localError = errors[index];
        const multi = imageIndexes.length > 1;
        const shortName = multi ? ` · ${file.name}` : "";

        return (
          <div key={index} className="flex flex-wrap items-center gap-2">
            {!job && (
              <button
                type="button"
                onClick={() => void queue(index)}
                disabled={busyIndex !== null}
                className="inline-flex h-9 touch-manipulation items-center gap-1.5 rounded-full bg-indigo-500/20 px-4 text-xs font-semibold text-indigo-200 ring-1 ring-indigo-400/35 transition hover:bg-indigo-500/30 active:scale-95 disabled:opacity-50"
              >
                {busy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ImageUp className="h-3.5 w-3.5" />
                )}
                Ok{shortName}
              </button>
            )}
            {job?.status === "queued" && (
              <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-indigo-500/10 px-3 text-xs text-indigo-200 ring-1 ring-indigo-400/25">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Queued for MacBook{shortName}
              </span>
            )}
            {job?.status === "running" && (
              <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-indigo-500/15 px-3 text-xs text-indigo-100 ring-1 ring-indigo-400/30">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Opening on MacBook{shortName}
              </span>
            )}
            {job?.status === "ready_for_audio" && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-200 ring-1 ring-emerald-400/30">
                <Check className="h-3.5 w-3.5 shrink-0" />
                Ready — pick song &amp; Share
                {job.showDate ? ` · ${job.showDate}` : ""}
                {job.captionSource === "client"
                  ? " · client caption"
                  : job.captionSource === "flyer"
                    ? " · flyer caption"
                    : ""}
              </span>
            )}
            {job?.status === "failed" && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-amber-500/10 px-3 py-1 text-xs text-amber-200 ring-1 ring-amber-400/25">
                  {job.error || "Couldn't open on MacBook."}
                </span>
                <button
                  type="button"
                  onClick={() => void queue(index)}
                  disabled={busyIndex !== null}
                  className="inline-flex h-8 touch-manipulation items-center gap-1 rounded-full bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/15 active:scale-95 disabled:opacity-50"
                >
                  {busy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="h-3.5 w-3.5" />
                  )}
                  Retry{shortName}
                </button>
              </div>
            )}
            {localError && (
              <span className="text-xs text-red-300">{localError}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
