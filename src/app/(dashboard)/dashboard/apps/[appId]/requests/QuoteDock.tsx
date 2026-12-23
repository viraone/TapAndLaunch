"use client";

import { useState } from "react";
import { Box, ChevronDown, ChevronUp, Clock, CornerUpLeft, HelpCircle, ListPlus, Loader2, Terminal, X } from "lucide-react";
import { formatQuotedMessagesText, type DeepSeekQuoteAction, type DeepSeekReplyTone, type QuotedMessageItem } from "@/lib/client-requests/deepseek-reply";

export interface QuoteDockProps {
  clientFirstName: string;
  quotes?: QuotedMessageItem[];
  quoteText?: string;
  sending: boolean;
  addingTodo?: boolean;
  onAction: (action: DeepSeekQuoteAction, tone?: DeepSeekReplyTone) => void;
  onRemoveOne?: (id: string) => void;
  onAddTodo?: () => void;
  onDismiss: () => void;
}

export function QuoteDock({
  clientFirstName,
  quotes,
  quoteText,
  sending,
  addingTodo,
  onAction,
  onRemoveOne,
  onAddTodo,
  onDismiss,
}: QuoteDockProps) {
  const [expanded, setExpanded] = useState(false);
  const [tone, setTone] = useState<DeepSeekReplyTone>("default");

  const items: QuotedMessageItem[] = quotes && quotes.length > 0 ? quotes : quoteText ? [{ id: "single", text: quoteText }] : [];
  const thumbs = items.map((item) => item.thumbUrl).filter((url): url is string => Boolean(url));

  if (items.length === 0) {
    return null;
  }

  const combined = formatQuotedMessagesText(items);
  const canExpand = items.length > 1 || combined.length > 110 || combined.includes("\n");

  return (
    <div className="border-b border-white/[0.08] px-3 pb-2.5 pt-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          {!expanded && thumbs.length > 0 && (
            <div className="flex shrink-0 -space-x-2">
              {thumbs.slice(0, 2).map((url, idx) => (
                // eslint-disable-next-line @next/next/no-img-element -- short-lived signed storage URL
                <img
                  key={`${url}-${idx}`}
                  src={url}
                  alt="Quoted attachment"
                  className="h-11 w-11 rounded-xl object-cover ring-2 ring-[#141419]"
                />
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="flex min-h-11 min-w-0 flex-1 items-stretch gap-2.5 text-left transition hover:opacity-90"
          >
            <span className="w-[3px] self-stretch rounded-full bg-gradient-to-b from-cyan-400 to-purple-500" />
            <span className="flex min-w-0 flex-1 flex-col">
              {!expanded && (
                <span className="flex items-center gap-1.5">
                  <span className="min-w-0 truncate text-[13px] text-white">
                    <span className="mr-1.5 font-semibold text-cyan-300">{clientFirstName}</span>
                    {items.length > 1 ? `${items.length} messages` : combined}
                  </span>
                  {canExpand && <ChevronDown className="h-3.5 w-3.5 shrink-0 text-neutral-400" />}
                </span>
              )}
              {expanded && (
                <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-medium text-cyan-200">
                  <span>
                    {items.length > 1 ? `Quoting ${items.length} messages from ${clientFirstName}` : `Quoting ${clientFirstName}`}
                  </span>
                  {canExpand && (
                    <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap text-neutral-200">
                      · {expanded ? "Show less" : "Show full"}{" "}
                      {expanded ? (
                        <ChevronUp className="h-3 w-3" />
                      ) : (
                        <ChevronDown className="h-3 w-3" />
                      )}
                    </span>
                  )}
                </span>
              )}
              {expanded && items.length === 1 && (
                <>
                  {items[0].thumbUrl && (
                    // eslint-disable-next-line @next/next/no-img-element -- short-lived signed storage URL
                    <img
                      src={items[0].thumbUrl}
                      alt="Quoted attachment"
                      className="mt-2 h-24 w-20 rounded-xl object-cover ring-1 ring-white/20"
                    />
                  )}
                  <span className="mt-0.5 max-h-[40vh] overflow-y-auto pr-1 whitespace-pre-wrap break-words text-[14px] leading-relaxed text-white">
                    {items[0].text}
                  </span>
                </>
              )}
              {expanded && items.length > 1 && (
                <span className="mt-0.5 text-xs text-neutral-200">
                  Tap × on any message below to un-quote it.
                </span>
              )}
            </span>
          </button>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label={items.length > 1 ? "Clear all quoted messages" : "Remove quoted message"}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/[0.07] text-neutral-400 transition hover:bg-white/[0.12] hover:text-white active:scale-95"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {expanded && items.length > 1 && (
        <ul className="mt-2 max-h-[38vh] space-y-1.5 overflow-y-auto pl-3 pr-1">
          {items.map((item, idx) => (
            <li key={item.id} className="flex items-start justify-between gap-2 rounded-xl bg-white/[0.06] px-3 py-2 ring-1 ring-white/[0.12]">
              {item.thumbUrl && (
                // eslint-disable-next-line @next/next/no-img-element -- short-lived signed storage URL
                <img
                  src={item.thumbUrl}
                  alt="Quoted attachment"
                  className="h-10 w-10 shrink-0 rounded-lg object-cover ring-1 ring-white/20"
                />
              )}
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

      <div className="flex justify-between gap-1 pt-2">
        <button
          type="button"
          disabled={sending}
          onClick={() => onAction("reply", tone)}
          aria-label={tone === "default" ? "Draft reply" : `Draft · ${tone[0].toUpperCase()}${tone.slice(1)}`}
          className="flex min-w-0 flex-1 flex-col items-center gap-1.5 text-[11px] font-medium text-neutral-300 disabled:opacity-40"
        >
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-cyan-500 to-indigo-500 text-white shadow-lg shadow-cyan-500/30">
            <CornerUpLeft className="h-5 w-5" />
          </span>
          Reply
        </button>
        <button
          type="button"
          disabled={sending}
          onClick={() => onAction("clarify")}
          aria-label="Clarify"
          className="flex min-w-0 flex-1 flex-col items-center gap-1.5 text-[11px] font-medium text-neutral-300 disabled:opacity-40"
        >
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white/[0.07] ring-1 ring-white/[0.09]">
            <HelpCircle className="h-5 w-5" />
          </span>
          Clarify
        </button>
        <button
          type="button"
          disabled={sending}
          onClick={() => onAction("scope")}
          aria-label="Scope feature"
          className="flex min-w-0 flex-1 flex-col items-center gap-1.5 text-[11px] font-medium text-neutral-300 disabled:opacity-40"
        >
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white/[0.07] ring-1 ring-white/[0.09]">
            <Box className="h-5 w-5" />
          </span>
          Scope
        </button>
        <button
          type="button"
          disabled={sending}
          onClick={() => onAction("estimate")}
          aria-label="Estimate effort"
          className="flex min-w-0 flex-1 flex-col items-center gap-1.5 text-[11px] font-medium text-neutral-300 disabled:opacity-40"
        >
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white/[0.07] ring-1 ring-white/[0.09]">
            <Clock className="h-5 w-5" />
          </span>
          Effort
        </button>
        <button
          type="button"
          disabled={sending}
          onClick={() => onAction("qwen-spec")}
          aria-label="Qwen spec"
          className="flex min-w-0 flex-1 flex-col items-center gap-1.5 text-[11px] font-medium text-neutral-300 disabled:opacity-40"
        >
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white/[0.07] ring-1 ring-white/[0.09]">
            <Terminal className="h-5 w-5" />
          </span>
          Spec
        </button>
        {onAddTodo && (
          <button
            type="button"
            disabled={addingTodo}
            onClick={onAddTodo}
            aria-label="Add to to-do"
            className="flex min-w-0 flex-1 flex-col items-center gap-1.5 text-[11px] font-medium text-neutral-300 disabled:opacity-40"
          >
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white/[0.07] ring-1 ring-white/[0.09]">
              {addingTodo ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <ListPlus className="h-5 w-5" />
              )}
            </span>
            To-do
          </button>
        )}
      </div>

      <div role="group" aria-label="Reply tone" className="mt-2.5 flex rounded-full bg-black/40 p-[3px]">
        {(["casual", "short", "firm"] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setTone((cur) => (cur === value ? "default" : value))}
            aria-pressed={tone === value}
            className={`min-h-11 flex-1 rounded-full text-[13px] font-medium transition ${
              tone === value ? "bg-white/15 text-white" : "text-neutral-400"
            }`}
          >
            {value[0].toUpperCase() + value.slice(1)}
          </button>
        ))}
      </div>
    </div>
  );
}
