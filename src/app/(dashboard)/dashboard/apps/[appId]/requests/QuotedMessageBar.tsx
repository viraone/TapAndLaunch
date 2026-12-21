"use client";

import { useState } from "react";
import { ArrowUp, Sparkles, X } from "lucide-react";
import type { DeepSeekQuoteAction } from "@/lib/client-requests/deepseek-reply";

export interface QuotedMessageBarProps {
  clientFirstName: string;
  quoteText: string;
  sending: boolean;
  onAction: (action: DeepSeekQuoteAction) => void;
  onDismiss: () => void;
  onCustomSubmit?: (question: string) => Promise<boolean>;
  maxLen?: number;
}

export function QuotedMessageBar({
  clientFirstName,
  quoteText,
  sending,
  onAction,
  onDismiss,
  onCustomSubmit,
  maxLen,
}: QuotedMessageBarProps) {
  const [customText, setCustomText] = useState("");

  async function submitCustom() {
    const trimmed = customText.trim();
    if (!trimmed || sending || !onCustomSubmit) {
      return;
    }
    const sent = await onCustomSubmit(trimmed);
    if (sent) {
      setCustomText("");
    }
  }

  return (
    <div className="mb-2.5 rounded-2xl bg-indigo-950/75 p-3 ring-1 ring-indigo-400/35">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-cyan-300">
          <Sparkles className="h-3.5 w-3.5 shrink-0" />
          <span>Quoting {clientFirstName}</span>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Remove quoted message"
          className="grid h-11 w-11 -my-2.5 -mr-2 shrink-0 place-items-center rounded-full text-indigo-200/80 transition hover:bg-white/10 hover:text-white active:scale-95"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <p className="mt-1 line-clamp-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-neutral-200">
        {quoteText}
      </p>
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={sending}
            onClick={() => onAction("scope")}
            className="inline-flex min-h-11 items-center rounded-full bg-white/[0.08] px-3.5 text-xs font-semibold text-indigo-100 ring-1 ring-indigo-400/25 transition hover:bg-gradient-to-r hover:from-indigo-500 hover:to-cyan-500 hover:text-white hover:ring-transparent active:scale-95 disabled:opacity-45"
          >
            Scope feature
          </button>
          <button
            type="button"
            disabled={sending}
            onClick={() => onAction("estimate")}
            className="inline-flex min-h-11 items-center rounded-full bg-white/[0.08] px-3.5 text-xs font-semibold text-indigo-100 ring-1 ring-indigo-400/25 transition hover:bg-gradient-to-r hover:from-indigo-500 hover:to-cyan-500 hover:text-white hover:ring-transparent active:scale-95 disabled:opacity-45"
          >
            Estimate effort
          </button>
          <button
            type="button"
            disabled={sending}
            onClick={() => onAction("reply")}
            className="inline-flex min-h-11 items-center rounded-full bg-white/[0.08] px-3.5 text-xs font-semibold text-indigo-100 ring-1 ring-indigo-400/25 transition hover:bg-gradient-to-r hover:from-indigo-500 hover:to-cyan-500 hover:text-white hover:ring-transparent active:scale-95 disabled:opacity-45"
          >
            Draft reply
          </button>
        </div>
        <div className="flex min-h-11 min-w-[180px] flex-1 items-center gap-1 rounded-full bg-black/30 pl-3.5 pr-1 ring-1 ring-indigo-400/30 focus-within:ring-cyan-400/60">
          <input
            type="text"
            value={customText}
            onChange={(e) => setCustomText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                e.stopPropagation();
                void submitCustom();
              }
            }}
            maxLength={maxLen}
            disabled={sending}
            placeholder="Ask something else…"
            aria-label={`Type a question for DeepSeek about ${clientFirstName}'s message`}
            className="min-h-11 min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-indigo-200/50 disabled:opacity-50"
          />
          <button
            type="button"
            disabled={sending || !customText.trim() || !onCustomSubmit}
            onClick={() => void submitCustom()}
            aria-label="Send quoted question to DeepSeek"
            className="grid h-11 w-11 shrink-0 -my-0.5 -mr-0.5 place-items-center rounded-full bg-gradient-to-br from-indigo-500 to-cyan-500 text-white transition hover:brightness-110 active:scale-95 disabled:opacity-35"
          >
            <ArrowUp className="h-4 w-4" strokeWidth={2.5} />
          </button>
        </div>
      </div>
    </div>
  );
}
