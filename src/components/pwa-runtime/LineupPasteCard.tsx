"use client";

import { ListOrdered, Loader2 } from "lucide-react";
import { useEffect, useRef } from "react";
import type { PastePlan, PasteRow } from "@/lib/openmic/lineup-paste";

/** The small labels that say what changes for one comic. */
function marksFor(row: PasteRow): { text: string; className: string }[] {
  const marks: { text: string; className: string }[] = [];
  if (row.isNew) marks.push({ text: "NEW", className: "bg-emerald-400/20 text-emerald-300" });
  if (row.movedFrom !== null) marks.push({ text: `was #${row.movedFrom}`, className: "bg-amber-400/20 text-amber-300" });
  if (row.minutesFrom !== null) marks.push({ text: `was ${row.minutesFrom} min`, className: "bg-violet-400/20 text-violet-300" });
  return marks;
}

/** A pasted lineup, shown before it is saved: what changes, then Update or Cancel. */
export function LineupPasteCard({
  plan,
  busy,
  onConfirm,
  onCancel,
}: {
  plan: PastePlan;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  // A long list is taller than the screen: start at the title, the host scrolls down to the buttons.
  useEffect(() => {
    cardRef.current?.scrollIntoView({ block: "start" });
  }, [plan]);
  const blocked = plan.problems.length > 0;
  const nothing = !blocked && plan.changes === 0;
  const ready = !blocked && !nothing;
  const title = blocked ? "Fix the list first" : nothing ? "Nothing to change" : "Update the lineup?";
  const summary = blocked
    ? "Nothing was changed."
    : nothing
      ? "Your list already matches the lineup."
      : `${plan.changes} ${plan.changes === 1 ? "change" : "changes"}, marked below. Nothing is saved until you tap Update.`;

  return (
    <div
      ref={cardRef}
      role="group"
      aria-label="Pasted lineup"
      className={`mr-auto w-full rounded-2xl border-2 px-3.5 py-3 ${blocked ? "border-rose-400/70 bg-rose-400/10" : "border-sky-400/70 bg-sky-400/10"}`}
    >
      <p className="flex items-center gap-2 text-base font-black">
        <ListOrdered className={`h-5 w-5 ${blocked ? "text-rose-400" : "text-sky-300"}`} aria-hidden="true" />
        {title}
      </p>
      <p className="mt-1 text-[15px] leading-snug text-sky-300">{summary}</p>

      {plan.problems.map((problem) => (
        <p key={problem} className="mt-2 break-words text-[15px] font-semibold leading-snug text-rose-300">
          {problem}
        </p>
      ))}

      {ready && (
        <ol className="mt-2.5 divide-y divide-foreground/10 rounded-xl bg-background/50">
          {plan.rows.map((row, index) => {
            const marks = marksFor(row);
            return (
              <li key={row.name} className="flex items-start gap-2 px-2.5 py-1.5 text-[15px] leading-snug">
                <span className="w-5 shrink-0 pt-0.5 text-right text-xs tabular-nums text-muted-foreground">{index + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className={`block break-words ${marks.length > 0 ? "font-bold" : "text-muted-foreground"}`}>{row.name}</span>
                  {marks.length > 0 && (
                    <span className="mt-1 flex flex-wrap gap-1">
                      {marks.map((mark) => (
                        <span key={mark.text} className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${mark.className}`}>
                          {mark.text}
                        </span>
                      ))}
                    </span>
                  )}
                </span>
                <span className={`shrink-0 pt-0.5 text-right text-xs tabular-nums ${row.minutesFrom !== null ? "font-bold text-violet-300" : "text-muted-foreground"}`}>
                  {row.minutes === null ? "usual" : `${row.minutes} min`}
                </span>
              </li>
            );
          })}
        </ol>
      )}

      {ready && plan.notInList.length > 0 && (
        <p className="mt-2 break-words text-sm leading-snug text-amber-300">
          Not in your list, so they stay at the end: {plan.notInList.join(", ")}.
        </p>
      )}

      <div className="mt-3 flex gap-2">
        {ready && (
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-foreground px-4 text-sm font-bold text-background transition active:scale-[0.97] disabled:opacity-50"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {busy ? "Updating…" : "Update the lineup"}
          </button>
        )}
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="inline-flex min-h-11 items-center justify-center rounded-full border border-foreground/20 px-4 text-sm font-bold transition active:scale-[0.97] disabled:opacity-50"
        >
          {ready ? "Cancel" : "OK"}
        </button>
      </div>
    </div>
  );
}
