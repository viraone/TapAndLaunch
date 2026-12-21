"use client";

import { Copy, Loader2, Lock, Sparkles, Trash2 } from "lucide-react";
import type { OwnerAiMessageView } from "@/lib/client-requests/deepseek-types";
import { parseDeepSeekAnswer, stripSimpleMarkdown } from "@/lib/client-requests/deepseek-reply";

export interface DeepSeekPanelProps {
  clientFirstName: string;
  messages: OwnerAiMessageView[];
  loading: boolean;
  sending: boolean;
  error: string | null;
  onQuickPrompt: (prompt: string) => void;
  onCopyToNoah: (text: string) => void;
  onClear: () => void;
}

export default function DeepSeekPanel({
  clientFirstName,
  messages,
  loading,
  sending,
  error,
  onQuickPrompt,
  onCopyToNoah,
  onClear,
}: DeepSeekPanelProps) {
  return (
    <div className="flex flex-col">
      <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl bg-indigo-500/[0.1] px-3.5 py-2.5 ring-1 ring-indigo-400/25">
        <div className="flex min-w-0 items-center gap-2">
          <Lock className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
          <p className="truncate text-xs font-medium text-indigo-100">
            Private DeepSeek chat · {clientFirstName} never sees this
          </p>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full px-3 text-xs font-medium text-indigo-200/80 transition hover:bg-white/10 hover:text-white"
          >
            <Trash2 className="h-3.5 w-3.5" /> Clear
          </button>
        )}
      </div>

      {loading && (
        <div className="flex justify-center py-8">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-300" />
        </div>
      )}

      {!loading && messages.length === 0 && (
        <div className="mx-auto my-8 max-w-md rounded-3xl bg-gradient-to-b from-indigo-500/[0.12] to-cyan-500/[0.05] p-6 text-center ring-1 ring-indigo-400/20">
          <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-indigo-500 to-cyan-500 text-white shadow-lg shadow-indigo-500/25">
            <Sparkles className="h-6 w-6" />
          </div>
          <h2 className="text-base font-bold text-white">
            Ask DeepSeek about {clientFirstName}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-neutral-300">
            Reads recent chat, live upcoming shows, feature requests, updates, and your Rickshaw knowledge base.
          </p>
          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => onQuickPrompt(`Summarize ${clientFirstName}’s latest asks`)}
              className="min-h-11 w-full rounded-2xl bg-white/[0.06] px-4 py-2.5 text-left text-sm font-medium text-indigo-100 ring-1 ring-white/10 transition hover:bg-indigo-500/20 hover:ring-indigo-400/40"
            >
              Summarize {clientFirstName}&rsquo;s latest asks
            </button>
            <button
              type="button"
              onClick={() => onQuickPrompt(`Draft a reply to ${clientFirstName}`)}
              className="min-h-11 w-full rounded-2xl bg-white/[0.06] px-4 py-2.5 text-left text-sm font-medium text-indigo-100 ring-1 ring-white/10 transition hover:bg-indigo-500/20 hover:ring-indigo-400/40"
            >
              Draft a reply to {clientFirstName}
            </button>
            <button
              type="button"
              onClick={() => onQuickPrompt("Turn the latest request into a feature proposal")}
              className="min-h-11 w-full rounded-2xl bg-white/[0.06] px-4 py-2.5 text-left text-sm font-medium text-indigo-100 ring-1 ring-white/10 transition hover:bg-indigo-500/20 hover:ring-indigo-400/40"
            >
              Turn the latest request into a feature proposal
            </button>
          </div>
        </div>
      )}

      <ul className="space-y-3">
        {messages.map((msg) =>
          msg.role === "user" ? (
            <li key={msg.id} className="flex flex-col items-end">
              <div className="max-w-[85%] rounded-[22px] rounded-br-md bg-gradient-to-br from-indigo-600 to-cyan-600 px-3.5 py-2.5 text-[15px] leading-relaxed text-white whitespace-pre-wrap break-words">
                {msg.body}
              </div>
            </li>
          ) : (
            <li key={msg.id} className="flex flex-col items-start">
              {(() => {
                const parsed = parseDeepSeekAnswer(msg.body);
                const cleanNotes = stripSimpleMarkdown(parsed.notes);
                return (
                  <div className="max-w-[92%] rounded-[22px] rounded-bl-md bg-indigo-950/60 px-4 py-3 ring-1 ring-indigo-400/25">
                    <p className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-cyan-300/90">
                      <Sparkles className="h-3 w-3" /> DeepSeek · only you see this
                    </p>
                    {cleanNotes && (
                      <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed text-neutral-200">
                        {cleanNotes}
                      </p>
                    )}
                    {parsed.reply !== null && (
                      <div className={cleanNotes ? "mt-3 rounded-2xl bg-black/30 p-3.5 ring-1 ring-cyan-400/25" : "rounded-2xl bg-black/30 p-3.5 ring-1 ring-cyan-400/25"}>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-cyan-300/90">
                          Ready to send to {clientFirstName}
                        </p>
                        <p className="mt-1.5 whitespace-pre-wrap break-words text-[14px] leading-relaxed text-white">
                          {parsed.reply}
                        </p>
                        <div className="mt-3 flex justify-end">
                          <button
                            type="button"
                            onClick={() => onCopyToNoah(parsed.reply!)}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-gradient-to-r from-indigo-500 to-cyan-500 px-4 text-xs font-semibold text-white shadow-sm shadow-indigo-500/25 transition hover:brightness-110 active:scale-95"
                          >
                            <Copy className="h-3.5 w-3.5" /> Copy to {clientFirstName}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </li>
          )
        )}
      </ul>

      {sending && (
        <div className="flex items-center gap-2 rounded-2xl bg-indigo-950/50 px-4 py-3 text-xs font-medium text-indigo-200 ring-1 ring-indigo-400/20">
          <Loader2 className="h-4 w-4 animate-spin text-cyan-300" /> Thinking…
        </div>
      )}

      {error && (
        <p role="alert" className="mt-3 rounded-2xl bg-red-500/10 px-4 py-2.5 text-sm text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
