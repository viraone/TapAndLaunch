"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import type { DeepSeekQuoteAction } from "@/lib/client-requests/deepseek-reply";

export interface QuotedMessageBarProps {
  clientFirstName: string;
  quoteText: string;
  sending: boolean;
  onAction: (action: DeepSeekQuoteAction) => void;
  onDismiss: () => void;
}

export function QuotedMessageBar({
  clientFirstName,
  quoteText,
  sending,
  onAction,
  onDismiss,
}: QuotedMessageBarProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="border-b border-white/[0.08] px-3 pb-2.5 pt-2.5">
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="min-h-11 min-w-0 flex-1 border-l-2 border-cyan-300 pl-3 text-left transition hover:opacity-90"
        >
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-cyan-200">
            <span>Quoting {clientFirstName}</span>
            {(quoteText.length > 110 || quoteText.includes("\n")) && (
              <span className="inline-flex items-center gap-0.5 text-neutral-200">
                · {expanded ? "Show less" : "Show full"}{" "}
                {expanded ? (
                  <ChevronUp className="h-3 w-3" />
                ) : (
                  <ChevronDown className="h-3 w-3" />
                )}
              </span>
            )}
          </div>
          <p
            className={
              expanded
                ? "mt-0.5 max-h-[40vh] overflow-y-auto pr-1 whitespace-pre-wrap break-words text-[14px] leading-relaxed text-white"
                : "mt-0.5 line-clamp-2 whitespace-pre-wrap break-words text-[14px] leading-snug text-white"
            }
          >
            {quoteText}
          </p>
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Remove quoted message"
          className="h-11 w-11 -my-2 -mr-2 shrink-0 grid place-items-center rounded-full text-white transition hover:bg-white/[0.08] hover:text-neutral-200 active:scale-95"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 pl-3">
        <button
          type="button"
          disabled={sending}
          onClick={() => onAction("scope")}
          className="inline-flex min-h-11 items-center rounded-full bg-white/[0.1] px-3.5 text-xs font-medium text-white ring-1 ring-white/[0.18] transition hover:bg-white hover:text-neutral-950 active:scale-95 disabled:opacity-40"
        >
          Scope feature
        </button>
        <button
          type="button"
          disabled={sending}
          onClick={() => onAction("estimate")}
          className="inline-flex min-h-11 items-center rounded-full bg-white/[0.1] px-3.5 text-xs font-medium text-white ring-1 ring-white/[0.18] transition hover:bg-white hover:text-neutral-950 active:scale-95 disabled:opacity-40"
        >
          Estimate effort
        </button>
        <button
          type="button"
          disabled={sending}
          onClick={() => onAction("reply")}
          className="inline-flex min-h-11 items-center rounded-full bg-white/[0.1] px-3.5 text-xs font-medium text-white ring-1 ring-white/[0.18] transition hover:bg-white hover:text-neutral-950 active:scale-95 disabled:opacity-40"
        >
          Draft reply
        </button>
      </div>
    </div>
  );
}
