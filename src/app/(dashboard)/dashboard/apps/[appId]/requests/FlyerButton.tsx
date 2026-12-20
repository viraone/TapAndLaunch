"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, ImageUp, Loader2, RotateCcw } from "lucide-react";
import { formatNameList, isFlyerImageFile } from "@/lib/client-requests/flyer-caption";
import { displayFileName } from "@/lib/client-requests/file-label";
import type { ClientFlyerCaptionChoice, EarlierFlyerCaptionView, FlyerJobView } from "@/lib/client-requests/flyer-types";

interface FlyerButtonFile {
  name: string;
  type: string;
}

const SCAN_STALE_MS = 2 * 60 * 1000;

/**
 * Pure helper determining whether a client image is still waiting for its MacBook pre-scan.
 * Exported for unit tests (T1).
 */
export function isImageWaitingForScan(job: Pick<FlyerJobView, "status" | "scannedAt" | "scanError"> | undefined): boolean {
  if (!job) return true;
  if (job.status !== "scanned") return false;
  return !job.scannedAt && !job.scanError;
}

/**
 * Whether to render a flyer image row.
 * - When the client message is marked done, hides failed jobs (no error chip, no Retry button, no empty gap).
 * - When pre-scan finished without an error and determined the image is NOT a flyer (isFlyer === false),
 *   renders nothing (no Ok button, no caption question, no empty gap).
 * - Keeps showing while still being read, when the scan failed (Ok with note), and for queued/running/ready/open failed jobs.
 */
export function shouldShowFlyerJobRow(
  job: Pick<FlyerJobView, "status" | "scannedAt" | "scanError" | "isFlyer"> | undefined,
  messageDone: boolean
): boolean {
  if (messageDone && job?.status === "failed") return false;
  if (job?.status === "scanned" && Boolean(job.scannedAt) && !job.scanError && job.isFlyer === false) {
    return false;
  }
  return true;
}

/**
 * One compact row per still image on a client message:
 * - While waiting for the MacBook pre-scan (T1), keeps Ok unavailable and shows "Reading the flyer..."
 *   (or a warning if the MacBook worker looks off after 2 minutes).
 * - If the scan failed 3 times and was marked unreadable (T3), enables Ok with a note.
 * - If the scan confirms a flyer with an earlier caption for the SAME show date, asks
 *   "Use the earlier caption?" before queuing.
 */
export function FlyerButton({
  appId,
  requestId,
  messageAt,
  files,
  jobs,
  onQueued,
  earlierCaption,
  messageDone = false,
}: {
  appId: string;
  requestId: string;
  messageAt?: string;
  files: FlyerButtonFile[];
  jobs: FlyerJobView[];
  onQueued: () => void;
  earlierCaption?: EarlierFlyerCaptionView | null;
  messageDone?: boolean;
}) {
  const [busyIndex, setBusyIndex] = useState<number | null>(null);
  const busyRef = useRef<number | null>(null);
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [choices, setChoices] = useState<Record<number, ClientFlyerCaptionChoice>>({});
  const [nowMs, setNowMs] = useState(() => Date.now());

  const imageIndexes = files
    .map((file, index) => ({ file, index }))
    .filter(({ file }) => isFlyerImageFile(file));

  const jobByIndex = new Map(jobs.map((job) => [job.fileIndex, job]));
  const visibleImageIndexes = imageIndexes.filter(({ index }) =>
    shouldShowFlyerJobRow(jobByIndex.get(index), messageDone)
  );
  const anyWaiting = visibleImageIndexes.some(({ index }) => isImageWaitingForScan(jobByIndex.get(index)));

  useEffect(() => {
    if (!anyWaiting) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, [anyWaiting]);

  if (visibleImageIndexes.length === 0) return null;

  const sentMs = messageAt ? Date.parse(messageAt) : NaN;
  const workerLooksOff = anyWaiting && Number.isFinite(sentMs) && nowMs - sentMs >= SCAN_STALE_MS;

  async function queue(fileIndex: number) {
    if (busyRef.current !== null) return;
    const job = jobByIndex.get(fileIndex);
    if (isImageWaitingForScan(job)) return;
    const isUnqueued = !job || job.status === "scanned";
    const hasNewNames = Boolean(
      earlierCaption && earlierCaption.addedNames.length > 0 && earlierCaption.suggestedCaption
    );
    const activeEarlier = job?.scanError ? null : earlierCaption;
    if (activeEarlier && !choices[fileIndex] && isUnqueued) return;
    const choice = choices[fileIndex];
    if (choice === "add_names" && !hasNewNames) return;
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
          body: JSON.stringify({
            fileIndex,
            ...(choice ? { captionChoice: choice, replacesJobId: activeEarlier?.jobId ?? null } : {}),
          }),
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
    <div className="mt-2.5 flex w-full max-w-[92%] flex-col gap-2">
      {visibleImageIndexes.map(({ file, index }) => {
        const job = jobByIndex.get(index);
        const busy = busyIndex === index;
        const localError = errors[index];
        const multi = imageIndexes.length > 1;
        const shortName = multi ? ` · ${displayFileName(file.name, file.type)}` : "";
        const choice = choices[index];
        const waitingForScan = isImageWaitingForScan(job);
        const isUnqueued = !job || job.status === "scanned";
        const activeEarlier = job?.scanError ? null : earlierCaption;
        const hasNewNames = Boolean(
          activeEarlier && activeEarlier.addedNames.length > 0 && activeEarlier.suggestedCaption
        );
        const addedLabel = activeEarlier
          ? hasNewNames
            ? `Add ${formatNameList(activeEarlier.addedNames)}`
            : "Add new names"
          : "";

        return (
          <div key={index} className="flex w-full flex-col gap-2">
            {waitingForScan && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex min-h-10 items-center gap-1.5 rounded-2xl bg-white/5 px-3.5 text-[13px] text-neutral-300 ring-1 ring-white/10 backdrop-blur-sm">
                  {workerLooksOff ? (
                    <AlertCircle className="h-3.5 w-3.5 text-amber-300" />
                  ) : (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  Reading the flyer…{shortName}
                </span>
                {workerLooksOff && (
                  <span className="text-[11px] text-amber-200">
                    Taking longer than usual — check that the MacBook flyer worker is running.
                  </span>
                )}
              </div>
            )}
            {!waitingForScan && isUnqueued && job?.scanError && (
              <span className="w-full rounded-2xl bg-amber-500/10 px-3.5 py-2.5 text-[13px] leading-snug text-amber-200 ring-1 ring-amber-400/25">
                Couldn&apos;t check for an earlier caption ({job.scanError}). You can still tap Ok.
              </span>
            )}
            {!waitingForScan && isUnqueued && activeEarlier && (
              <div className="w-full rounded-2xl bg-neutral-900/90 p-3.5 ring-1 ring-white/10 backdrop-blur-sm">
                <p className="flex items-center gap-2 text-xs font-semibold text-neutral-200">
                  Use the earlier caption?
                  {activeEarlier.showDate && (
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-neutral-300">
                      {activeEarlier.showDate}
                    </span>
                  )}
                </p>
                <div className="mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-neutral-200 max-h-40 overflow-y-auto rounded-xl bg-black/30 p-3 ring-1 ring-white/[0.06]">
                  {activeEarlier.captionText}
                </div>
                {choice === "add_names" && activeEarlier.suggestedCaption && (
                  <div className="mt-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
                      Caption that will be used:
                    </p>
                    <div className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-emerald-100 max-h-40 overflow-y-auto rounded-xl bg-emerald-500/10 p-3 ring-1 ring-emerald-400/20">
                      {activeEarlier.suggestedCaption}
                    </div>
                  </div>
                )}
                {!hasNewNames && (
                  <p className="mt-2 text-[11px] text-amber-200">
                    No new names could be read from this flyer — pick Use it or Write a new one.
                  </p>
                )}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setChoices((prev) => ({ ...prev, [index]: "reuse" }))}
                    className={`inline-flex min-h-11 items-center rounded-full px-4 text-[13px] font-semibold transition ${
                      choice === "reuse"
                        ? "bg-gradient-to-r from-indigo-500/35 to-fuchsia-500/30 text-white ring-1 ring-purple-400/50"
                        : "bg-white/[0.06] text-neutral-200 ring-1 ring-white/10 hover:bg-white/10"
                    }`}
                  >
                    Use it
                  </button>
                  <button
                    type="button"
                    disabled={!hasNewNames}
                    onClick={() => setChoices((prev) => ({ ...prev, [index]: "add_names" }))}
                    className={`inline-flex min-h-11 items-center rounded-full px-4 text-[13px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                      choice === "add_names"
                        ? "bg-gradient-to-r from-indigo-500/35 to-fuchsia-500/30 text-white ring-1 ring-purple-400/50"
                        : "bg-white/[0.06] text-neutral-200 ring-1 ring-white/10 hover:bg-white/10"
                    }`}
                  >
                    {addedLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => setChoices((prev) => ({ ...prev, [index]: "new" }))}
                    className={`inline-flex min-h-11 items-center rounded-full px-4 text-[13px] font-semibold transition ${
                      choice === "new"
                        ? "bg-gradient-to-r from-indigo-500/35 to-fuchsia-500/30 text-white ring-1 ring-purple-400/50"
                        : "bg-white/[0.06] text-neutral-200 ring-1 ring-white/10 hover:bg-white/10"
                    }`}
                  >
                    Write a new one
                  </button>
                </div>
              </div>
            )}
            {!waitingForScan && isUnqueued && (
              <button
                type="button"
                onClick={() => void queue(index)}
                disabled={busyIndex !== null || (Boolean(activeEarlier) && !choices[index])}
                className="inline-flex w-full min-h-[52px] touch-manipulation items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 px-4 text-[15px] font-semibold tracking-tight text-white shadow-lg shadow-fuchsia-500/25 transition hover:brightness-110 active:scale-[0.98] disabled:opacity-45 disabled:shadow-none"
              >
                {busy ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <ImageUp className="h-5 w-5" />
                )}
                Ok{shortName}
              </button>
            )}
            {job?.status === "queued" && (
              <span className="inline-flex min-h-10 items-center gap-1.5 rounded-2xl bg-indigo-500/10 px-3.5 text-[13px] text-indigo-200 ring-1 ring-indigo-400/25 backdrop-blur-sm">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Queued for MacBook{shortName}
              </span>
            )}
            {job?.status === "running" && (
              <span className="inline-flex min-h-10 items-center gap-1.5 rounded-2xl bg-indigo-500/15 px-3.5 text-[13px] text-indigo-100 ring-1 ring-indigo-400/30 backdrop-blur-sm">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Opening on MacBook{shortName}
              </span>
            )}
            {job?.status === "ready_for_audio" && (
              <span className="inline-flex min-h-10 items-center gap-1.5 rounded-2xl bg-emerald-500/15 px-3.5 py-2 text-[13px] font-medium text-emerald-200 ring-1 ring-emerald-400/30 backdrop-blur-sm">
                <Check className="h-3.5 w-3.5 shrink-0" />
                Ready — pick song &amp; Share
                {job.showDate ? ` · ${job.showDate}` : ""}
                {job.captionSource === "client"
                  ? " · client caption"
                  : job.captionSource === "flyer"
                    ? " · flyer caption"
                    : ""}
                {job.captionChoice === "reuse"
                  ? " · reused caption"
                  : job.captionChoice === "add_names"
                    ? " · added names"
                    : job.captionChoice === "new"
                      ? " · new caption"
                      : ""}
              </span>
            )}
            {job?.status === "failed" && (
              <div className="flex w-full flex-col gap-2">
                <span className="w-full rounded-2xl bg-amber-500/10 px-3.5 py-2.5 text-[13px] leading-snug text-amber-200 ring-1 ring-amber-400/25">
                  {job.error || "Couldn't open on MacBook."}
                </span>
                <button
                  type="button"
                  onClick={() => void queue(index)}
                  disabled={busyIndex !== null}
                  className="inline-flex min-h-11 w-full touch-manipulation items-center justify-center gap-1 rounded-full bg-white/10 px-5 text-[13px] font-semibold text-white ring-1 ring-white/15 transition hover:bg-white/15 active:scale-[0.98] disabled:opacity-50 sm:w-auto"
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RotateCcw className="h-4 w-4" />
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
