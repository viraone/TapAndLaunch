"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Loader2, XCircle } from "lucide-react";
import type { LineupEntry } from "@/lib/openmic/selection";
import { findSpot, lineupKey } from "@/lib/openmic/edit-confirm";
import { AiLineupList } from "./AiLineupList";

export type AiResultKind = "done" | "unchanged" | "error" | "unknown";

export interface AiResult {
  kind: AiResultKind;
  edited?: string;
  before?: string;
  /** The lineup the server read right after the change; used until the live lineup catches up. */
  after?: LineupEntry[];
}

export function AiResultCard({
  result,
  text,
  lineup,
  showList = false,
}: {
  result: AiResult;
  text: string;
  lineup: LineupEntry[];
  /** Only the newest done card shows the whole lineup. */
  showList?: boolean;
}) {
  const [late, setLate] = useState(false);

  useEffect(() => {
    if (result.kind !== "done") return;
    const timer = setTimeout(() => setLate(true), 45000);
    return () => clearTimeout(timer);
  }, [result.kind]);

  const titles: Record<AiResultKind, string> = {
    done: "Done",
    unchanged: "Not changed",
    error: "Not done",
    unknown: "Check the lineup",
  };

  const borderClass =
    result.kind === "done"
      ? "border-emerald-400/70 bg-emerald-400/10"
      : result.kind === "error"
        ? "border-rose-400/70 bg-rose-400/10"
        : "border-amber-400/70 bg-amber-400/10";

  const Icon =
    result.kind === "done"
      ? CheckCircle2
      : result.kind === "error"
        ? XCircle
        : AlertTriangle;

  const iconColor =
    result.kind === "done"
      ? "text-emerald-400"
      : result.kind === "error"
        ? "text-rose-400"
        : "text-amber-400";

  const tracking = Boolean(result.edited) && result.before !== undefined;
  const liveChanged = tracking && lineupKey(lineup) !== result.before;
  const sentChanged = tracking && !!result.after && lineupKey(result.after) !== result.before;
  const shown = liveChanged ? lineup : sentChanged ? result.after! : null;
  const updated = shown !== null;
  const spot = shown ? findSpot(shown, result.edited!) : null;

  return (
    <div
      role="status"
      className={`mr-auto w-full ${showList && updated ? "max-w-full" : "max-w-[92%]"} rounded-2xl border-2 px-3.5 py-3 ${borderClass}`}
    >
      <p className="flex items-center gap-2 text-base font-black">
        <Icon className={`h-5 w-5 ${iconColor}`} />
        {titles[result.kind]}
      </p>
      <p className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-snug">
        {text}
      </p>
      {result.kind === "done" && (
        <>
          {tracking && (
            <p className="mt-2 flex items-center gap-2 text-sm font-semibold">
              {updated && spot ? (
                <span className="text-emerald-300">
                  {spot.name} is now #{spot.position} of {spot.total} ·{" "}
                  {spot.time}
                </span>
              ) : updated ? (
                "Lineup updated"
              ) : late ? (
                "Check the Home tab in a minute."
              ) : (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Updating the lineup…
                </>
              )}
            </p>
          )}
          {showList && shown && <AiLineupList lineup={shown} edited={result.edited} />}
          <Link
            href="/"
            className="mt-2.5 inline-flex min-h-11 items-center rounded-full bg-foreground px-4 text-sm font-bold text-background"
          >
            See the lineup
          </Link>
        </>
      )}
    </div>
  );
}
