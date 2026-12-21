"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, ListPlus, Loader2, Terminal, X } from "lucide-react";
import { formatQuotedMessagesText, type DeepSeekQuoteAction, type QuotedMessageItem } from "@/lib/client-requests/deepseek-reply";

export interface QuotedMessageBarProps {
  clientFirstName: string;
  quotes?: QuotedMessageItem[];
  quoteText?: string;
  sending: boolean;
  addingTodo?: boolean;
  onAction: (action: DeepSeekQuoteAction) => void;
  onRemoveOne?: (id: string) => void;
  onAddTodo?: () => void;
  onDismiss: () => void;
}

export function QuotedMessageBar({
  clientFirstName,
  quotes,
  quoteText,
  sending,
  addingTodo,
  onAction,
  onRemoveOne,
  onAddTodo,
  onDismiss,
}: QuotedMessageBarProps) {
  const [expanded, setExpanded] = useState(false);

  const items: QuotedMessageItem[] = quotes && quotes.length > 0 ? quotes : quoteText ? [{ id: "single", text: quoteText }] : [];

  if (items.length === 0) {
    return null;
  }

  const combined = formatQuotedMessagesText(items);
  const canExpand = items.length > 1 || combined.length > 110 || combined.includes("\n");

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
            <span>
              {items.length > 1 ? `Quoting ${items.length} messages from ${clientFirstName}` : `Quoting ${clientFirstName}`}
            </span>
            {canExpand && (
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
          {!expanded && (
            <p className="mt-0.5 line-clamp-2 whitespace-pre-wrap break-words text-[14px] leading-snug text-white">
              {combined}
            </p>
          )}
          {expanded && items.length === 1 && (
            <p className="mt-0.5 max-h-[40vh] overflow-y-auto pr-1 whitespace-pre-wrap break-words text-[14px] leading-relaxed text-white">
              {items[0].text}
            </p>
          )}
          {expanded && items.length > 1 && (
            <p className="mt-0.5 text-xs text-neutral-200">
              Tap × on any message below to un-quote it.
            </p>
          )}
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label={items.length > 1 ? "Clear all quoted messages" : "Remove quoted message"}
          className="h-11 w-11 -my-2 -mr-2 shrink-0 grid place-items-center rounded-full text-white transition hover:bg-white/[0.08] hover:text-neutral-200 active:scale-95"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {expanded && items.length > 1 && (
        <ul className="mt-2 max-h-[38vh] space-y-1.5 overflow-y-auto pl-3 pr-1">
          {items.map((item, idx) => (
            <li key={item.id} className="flex items-start justify-between gap-2 rounded-xl bg-white/[0.06] px-3 py-2 ring-1 ring-white/[0.12]">
              <span className="text-[13px] leading-relaxed text-white whitespace-pre-wrap break-words flex-1 min-w-0">
                {idx + 1}. {item.text}
              </span>
              {onRemoveOne && (
                <button
                  type="button"
                  onClick={() => onRemoveOne(item.id)}
                  aria-label="Remove this quoted message"
                  className="grid h-11 w-11 -my-2 -mr-2 shrink-0 place-items-center rounded-full text-neutral-200 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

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
        <button
          type="button"
          disabled={sending}
          onClick={() => onAction("qwen-spec")}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-cyan-500/15 px-3.5 text-xs font-medium text-cyan-100 ring-1 ring-cyan-300/40 transition hover:bg-cyan-300 hover:text-neutral-950 active:scale-95 disabled:opacity-40"
        >
          <Terminal className="h-3.5 w-3.5" />
          Qwen spec
        </button>
        {onAddTodo && (
          <button
            type="button"
            disabled={addingTodo}
            onClick={onAddTodo}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-indigo-500/15 px-3.5 text-xs font-medium text-white ring-1 ring-indigo-300/40 transition hover:bg-white hover:text-neutral-950 active:scale-95 disabled:opacity-40"
          >
            {addingTodo ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ListPlus className="h-3.5 w-3.5" />
            )}
            + To-Do
          </button>
        )}
      </div>
    </div>
  );
}
