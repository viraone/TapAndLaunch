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
    card: "border-emerald-400/60 bg-emerald-500/[0.10]",
    iconBox: "border-emerald-400/60 bg-emerald-500/20",
    title: "text-white",
    tag: "border-emerald-400/60 bg-emerald-500/20 text-emerald-100",
    chip: "border-emerald-400/50 bg-emerald-950/90 text-white",
  },
  sky: {
    card: "border-sky-400/60 bg-sky-500/[0.10]",
    iconBox: "border-sky-400/60 bg-sky-500/20",
    title: "text-white",
    tag: "border-sky-400/60 bg-sky-500/20 text-sky-100",
    chip: "border-sky-400/50 bg-sky-950/90 text-white",
  },
  pink: {
    card: "border-pink-400/60 bg-pink-500/[0.10]",
    iconBox: "border-pink-400/60 bg-pink-500/20",
    title: "text-white",
    tag: "border-pink-400/60 bg-pink-500/20 text-pink-100",
    chip: "border-pink-400/50 bg-pink-950/90 text-white",
  },
  rose: {
    card: "border-rose-400/75 bg-zinc-950",
    iconBox: "border-rose-400/75 bg-zinc-900",
    title: "text-white",
    tag: "border-rose-400/75 bg-zinc-900 text-rose-100",
    chip: "border-rose-400/60 bg-zinc-950 text-white",
  },
  violet: {
    card: "border-violet-400/60 bg-violet-500/[0.10]",
    iconBox: "border-violet-400/60 bg-violet-500/20",
    title: "text-white",
    tag: "border-violet-400/60 bg-violet-500/20 text-violet-100",
    chip: "border-violet-400/50 bg-violet-950/90 text-white",
  },
};

function renderIcon(tone: CheatSheetSection["tone"]): ReactElement {
  switch (tone) {
    case "emerald":
      return <UserPlus className="h-4 w-4 text-emerald-300" />;
    case "sky":
      return <ArrowUpDown className="h-4 w-4 text-sky-300" />;
    case "pink":
      return <EyeOff className="h-4 w-4 text-pink-300" />;
    case "rose":
      return <Bell className="h-4 w-4 text-rose-300" />;
    case "violet":
      return <MessageSquare className="h-4 w-4 text-violet-300" />;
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
          <section key={section.title} className={`rounded-2xl border-2 p-3.5 ${style.card}`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${style.iconBox}`} aria-hidden="true">
                  {renderIcon(section.tone)}
                </span>
                <h2 className={`truncate text-[15px] font-extrabold tracking-tight min-[390px]:text-[16px] ${style.title}`}>{section.title}</h2>
              </div>
              <span className={`shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-bold min-[390px]:px-2.5 min-[390px]:text-[12px] ${style.tag}`}>
                {section.tag}
              </span>
            </div>
            <p className="mt-2 text-[14px] font-medium leading-snug text-zinc-100">{section.note}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {section.examples.map((example) => (
                <span
                  key={example}
                  className={`select-text rounded-xl border px-3 py-2 text-left text-[14px] font-semibold leading-tight ${style.chip}`}
                >
                  {example}
                </span>
              ))}
            </div>
          </section>
        );
      })}
      <p className="px-1 pt-1 text-center text-[13px] font-medium leading-snug text-zinc-200">
        One change per message. Made a mistake? Send the reverse move.
      </p>
    </div>
  );
}
