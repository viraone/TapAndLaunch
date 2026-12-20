"use client";

import type { ReactElement } from "react";
import { AlertTriangle, ArrowUpDown, Bell, EyeOff, MessageSquare, UserPlus } from "lucide-react";

export interface CheatSheetSection {
  title: string;
  tag: string;
  note: string;
  examples: readonly string[];
  tone: "emerald" | "sky" | "pink" | "rose" | "violet";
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
    tone: "pink",
    examples: ["remove Sam", "Sam is a no show", "Sam is back"],
  },
  {
    title: "Clock & alerts",
    tag: "Buzzes phones",
    note: "Typing just a name puts them on deck and buzzes them.",
    tone: "rose",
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

const TONE_STYLES: Record<CheatSheetSection["tone"], { card: string; iconBox: string; title: string; tag: string; chip: string }> = {
  emerald: {
    card: "border-emerald-400/35 bg-emerald-500/[0.08]",
    iconBox: "border-emerald-400/35 bg-emerald-500/15",
    title: "text-emerald-100",
    tag: "border-emerald-400/35 bg-emerald-500/15 text-emerald-200",
    chip: "border-emerald-400/30 bg-emerald-950/70 text-emerald-50",
  },
  sky: {
    card: "border-sky-400/35 bg-sky-500/[0.08]",
    iconBox: "border-sky-400/35 bg-sky-500/15",
    title: "text-sky-100",
    tag: "border-sky-400/35 bg-sky-500/15 text-sky-200",
    chip: "border-sky-400/30 bg-sky-950/70 text-sky-50",
  },
  pink: {
    card: "border-pink-400/35 bg-pink-500/[0.08]",
    iconBox: "border-pink-400/35 bg-pink-500/15",
    title: "text-pink-100",
    tag: "border-pink-400/35 bg-pink-500/15 text-pink-200",
    chip: "border-pink-400/30 bg-pink-950/70 text-pink-50",
  },
  rose: {
    card: "border-rose-400/40 bg-zinc-950/80",
    iconBox: "border-rose-400/40 bg-zinc-900",
    title: "text-rose-100",
    tag: "border-rose-400/40 bg-zinc-900 text-rose-200",
    chip: "border-rose-400/35 bg-zinc-950 text-foreground",
  },
  violet: {
    card: "border-violet-400/35 bg-violet-500/[0.08]",
    iconBox: "border-violet-400/35 bg-violet-500/15",
    title: "text-violet-100",
    tag: "border-violet-400/35 bg-violet-500/15 text-violet-200",
    chip: "border-violet-400/30 bg-violet-950/70 text-violet-50",
  },
};

function renderIcon(tone: CheatSheetSection["tone"]): ReactElement {
  switch (tone) {
    case "emerald":
      return <UserPlus className="h-3.5 w-3.5 text-emerald-300" />;
    case "sky":
      return <ArrowUpDown className="h-3.5 w-3.5 text-sky-300" />;
    case "pink":
      return <EyeOff className="h-3.5 w-3.5 text-pink-300" />;
    case "rose":
      return <Bell className="h-3.5 w-3.5 text-rose-300" />;
    case "violet":
      return <MessageSquare className="h-3.5 w-3.5 text-violet-300" />;
  }
}

export function AiCheatSheet(): ReactElement {
  return (
    <div className="flex flex-col gap-2.5 pb-2">
      <div className="flex items-start gap-3 rounded-2xl border-2 border-rose-400/80 bg-zinc-950 px-4 py-3.5">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-[16px] font-extrabold leading-tight tracking-tight text-white">Runs right away · no undo.</p>
          <p className="mt-1 text-[14px] font-medium leading-snug text-zinc-100">Examples only — type the command below with the real name.</p>
        </div>
      </div>
      {CHEAT_SHEET_SECTIONS.map((section) => {
        const style = TONE_STYLES[section.tone];
        return (
          <section key={section.title} className={`rounded-2xl border p-3 ${style.card}`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${style.iconBox}`} aria-hidden="true">
                  {renderIcon(section.tone)}
                </span>
                <h2 className={`truncate text-[14px] font-bold tracking-tight ${style.title}`}>{section.title}</h2>
              </div>
              <span className={`shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold ${style.tag}`}>
                {section.tag}
              </span>
            </div>
            <p className="mt-1.5 text-[12px] leading-snug text-muted-foreground">{section.note}</p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {section.examples.map((example) => (
                <span
                  key={example}
                  className={`select-text rounded-xl border px-2.5 py-1.5 text-left text-[13px] font-medium leading-tight ${style.chip}`}
                >
                  {example}
                </span>
              ))}
            </div>
          </section>
        );
      })}
      <p className="px-1 pt-0.5 text-center text-[11px] leading-snug text-muted-foreground">
        One change per message. Made a mistake? Send the reverse move.
      </p>
    </div>
  );
}
