"use client";

import { X } from "lucide-react";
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
  return (
    <div className="border-b border-white/[0.08] px-3 pb-2.5 pt-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 border-l-2 border-cyan-400/70 pl-3">
          <p className="text-[11px] font-medium text-cyan-300/90">
            Quoting {clientFirstName}
          </p>
          <p className="mt-0.5 line-clamp-2 whitespace-pre-wrap break-words text-[13px] leading-snug text-neutral-300">
            {quoteText}
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Remove quoted message"
          className="h-11 w-11 -my-2 -mr-2 shrink-0 grid place-items-center rounded-full text-neutral-500 transition hover:bg-white/[0.08] hover:text-neutral-200 active:scale-95"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 pl-3">
        <button
          type="button"
          disabled={sending}
          onClick={() => onAction("scope")}
          className="inline-flex min-h-11 items-center rounded-full bg-white/[0.05] px-3.5 text-xs font-medium text-neutral-200 ring-1 ring-white/[0.1] transition hover:bg-white hover:text-neutral-950 active:scale-95 disabled:opacity-40"
        >
          Scope feature
        </button>
        <button
          type="button"
          disabled={sending}
          onClick={() => onAction("estimate")}
          className="inline-flex min-h-11 items-center rounded-full bg-white/[0.05] px-3.5 text-xs font-medium text-neutral-200 ring-1 ring-white/[0.1] transition hover:bg-white hover:text-neutral-950 active:scale-95 disabled:opacity-40"
        >
          Estimate effort
        </button>
        <button
          type="button"
          disabled={sending}
          onClick={() => onAction("reply")}
          className="inline-flex min-h-11 items-center rounded-full bg-white/[0.05] px-3.5 text-xs font-medium text-neutral-200 ring-1 ring-white/[0.1] transition hover:bg-white hover:text-neutral-950 active:scale-95 disabled:opacity-40"
        >
          Draft reply
        </button>
      </div>
    </div>
  );
}
