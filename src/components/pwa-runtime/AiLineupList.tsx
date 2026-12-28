"use client";

import type { LineupEntry } from "@/lib/openmic/selection";
import type { ReactElement } from "react";

export function AiLineupList({ lineup, edited }: { lineup: LineupEntry[]; edited?: string }): ReactElement | null {
  if (lineup.length === 0) return null;

  return (
    <ol aria-label="Updated lineup" className="mt-2.5 divide-y divide-foreground/10 overflow-hidden rounded-xl border border-foreground/15 bg-background/70">
      {lineup.map((entry, index) => {
        const highlighted = edited != null && entry.name.trim().toLowerCase() === edited.trim().toLowerCase();
        return (
          <li
            key={`${index}-${entry.name}`}
            className={`flex items-center gap-1.5 px-2 py-1.5 text-[14px] leading-snug${highlighted ? " bg-emerald-400/20 font-bold" : ""}`}
            {...(highlighted ? { "aria-current": "true" } : {})}
          >
            <span className="w-5 shrink-0 text-right tabular-nums text-muted-foreground">{index + 1}</span>
            <span className="min-w-0 flex-1 break-words">{entry.name}</span>
            <span className="shrink-0 text-[12px] text-muted-foreground">{entry.set_length}</span>
            <span className="w-[4.25rem] shrink-0 whitespace-nowrap text-right text-[13px] font-semibold tabular-nums">{entry.start_time}</span>
          </li>
        );
      })}
    </ol>
  );
}
