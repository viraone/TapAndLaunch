"use client";

import type { ReactElement } from "react";
import { ArrowUpDown, Bell, EyeOff, MessageSquare, UserPlus } from "lucide-react";

export interface CheatSheetSection {
  title: string;
  tag: string;
  note: string;
  examples: readonly string[];
  tone: "emerald" | "sky" | "zinc" | "primary" | "violet";
}

export const CHEAT_SHEET_SECTIONS: readonly CheatSheetSection[] = [
  {
    title: "Add a late drop-in",
    tag: "Sheet · ~1 min",
    note: "Uses the usual set length. Goes before the feature if 10+ min.",
    tone: "emerald",
    examples: ["add Sam at the end", "add Sam below Jeff", "add Sam above Jeff"],
  },
  {
    title: "Reorder the lineup",
    tag: "Sheet · ~1 min",
    note: "Hosts stay first and can't be moved or swapped.",
    tone: "sky",
    examples: ["move Sam to the top", "move Sam to the end", "move Sam below Jeff", "swap Sam and Jeff"],
  },
  {
    title: "Hide or restore",
    tag: "App only",
    note: "Hides them in the app. Stays on the Google Sheet.",
    tone: "zinc",
    examples: ["remove Sam", "Sam is a no show", "Sam is back"],
  },
  {
    title: "Clock & alerts",
    tag: "Buzzes phones",
    note: "Typing just a name puts them on deck and buzzes them.",
    tone: "primary",
    examples: ["Sam on deck", "Sam is performing"],
  },
  {
    title: "Just ask",
    tag: "Read-only",
    note: "Safe anytime. Never sees emails.",
    tone: "violet",
    examples: ["Who's up next?", "Who was skipped?", "When does Sam go up?"],
  },
];

function renderIcon(tone: CheatSheetSection["tone"]): ReactElement {
  switch (tone) {
    case "emerald":
      return <UserPlus className="h-3.5 w-3.5 text-emerald-300" />;
    case "sky":
      return <ArrowUpDown className="h-3.5 w-3.5 text-sky-300" />;
    case "zinc":
      return <EyeOff className="h-3.5 w-3.5 text-zinc-300" />;
    case "primary":
      return <Bell className="h-3.5 w-3.5 text-primary" />;
    case "violet":
      return <MessageSquare className="h-3.5 w-3.5 text-violet-300" />;
  }
}

export function AiCheatSheet({ onPick }: { onPick: (prompt: string) => void }): ReactElement {
  return (
    <div className="flex flex-col gap-2.5 pb-2">
      <p className="rounded-2xl border border-foreground/10 bg-foreground/[0.04] px-3.5 py-2.5 text-[12px] leading-snug text-muted-foreground">
        <span className="font-semibold text-foreground">Runs right away · no undo.</span> Tap an example to fill it in — edit names, then send.
      </p>
      {CHEAT_SHEET_SECTIONS.map((section) => (
        <section key={section.title} className="rounded-2xl border border-foreground/10 bg-muted/60 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-foreground/10 bg-background/70" aria-hidden="true">
                {renderIcon(section.tone)}
              </span>
              <h2 className="truncate text-[14px] font-bold tracking-tight text-foreground">{section.title}</h2>
            </div>
            <span className="shrink-0 whitespace-nowrap rounded-full border border-foreground/10 bg-background/60 px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
              {section.tag}
            </span>
          </div>
          <p className="mt-1.5 text-[12px] leading-snug text-muted-foreground">{section.note}</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {section.examples.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => onPick(example)}
                className="rounded-xl border border-foreground/15 bg-background/80 px-2.5 py-1.5 text-left text-[13px] font-medium leading-tight text-foreground transition hover:border-foreground/25 hover:bg-background active:scale-[0.97]"
              >
                {example}
              </button>
            ))}
          </div>
        </section>
      ))}
      <p className="px-1 pt-0.5 text-center text-[11px] leading-snug text-muted-foreground">
        One change per message. Made a mistake? Send the reverse move.
      </p>
    </div>
  );
}
