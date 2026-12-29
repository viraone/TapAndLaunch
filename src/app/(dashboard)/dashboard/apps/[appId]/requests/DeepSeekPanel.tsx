"use client";

import { useState } from "react";
import { Check, Copy, Laptop, Loader2, Lock, Send, Sparkles, Trash2 } from "lucide-react";
import type { OwnerAiDesktopJobView, OwnerAiFileView, OwnerAiMessageView } from "@/lib/client-requests/deepseek-types";
import { parseDeepSeekAnswer, stripSimpleMarkdown } from "@/lib/client-requests/deepseek-reply";
import { parseSavedNotice } from "@/lib/desktop/saved-notice";
import SavedFileCards from "./SavedFileCards";

export interface DeepSeekPanelProps {
  clientFirstName: string;
  messages: OwnerAiMessageView[];
  loading: boolean;
  sending: boolean;
  error: string | null;
  onQuickPrompt: (prompt: string) => void;
  onCopyToNoah: (text: string, messageId?: string) => void;
  onClear: () => void;
  sentMessageIds?: ReadonlySet<string>;
  sentReplyTexts?: ReadonlySet<string>;
  waitingForMac?: boolean;
  desktopJobs?: OwnerAiDesktopJobView[];
}

function renderUserBody(body: string) {
  const quotedMatch = body.match(/^([\s\S]*?)\n\n"([\s\S]*)"$/);
  if (quotedMatch) {
    const lead = quotedMatch[1].trim();
    const quoted = quotedMatch[2];
    return (
      <>
        {lead && <span className="whitespace-pre-wrap break-words">{lead}</span>}
        {lead && <span>{"\n\n"}</span>}
        <span className="block border-l-2 border-white/70 pl-3 text-[14px] text-white whitespace-pre-wrap break-words">
          {quoted}
        </span>
      </>
    );
  }
  if (body.startsWith("About this message from ")) {
    const firstQuote = body.indexOf('"');
    const lastQuote = body.lastIndexOf('"');
    if (firstQuote !== -1 && lastQuote > firstQuote) {
      const lead = body.slice(0, firstQuote).trim();
      const quoted = body.slice(firstQuote + 1, lastQuote);
      const rest = body.slice(lastQuote + 1).trim();
      return (
        <>
          {lead && <span className="whitespace-pre-wrap break-words">{lead}</span>}
          {lead && <span>{"\n"}</span>}
          <span className="block border-l-2 border-white/70 pl-3 text-[14px] text-white whitespace-pre-wrap break-words">
            {quoted}
          </span>
          {rest && <span>{"\n\n"}</span>}
          {rest && <span className="whitespace-pre-wrap break-words">{rest}</span>}
        </>
      );
    }
  }
  return <span className="whitespace-pre-wrap break-words">{body}</span>;
}

function renderMessageFile(file: OwnerAiFileView) {
  const { name, type, url } = file;
  const mime = type.toLowerCase();

  if (url && mime.startsWith("image/")) {
    return (
      <img
        src={url}
        alt={name}
        className="max-h-64 w-full rounded-2xl object-contain"
      />
    );
  }

  if (url && mime.startsWith("video/")) {
    return (
      <video
        src={url}
        controls
        playsInline
        preload="metadata"
        className="max-h-64 w-full rounded-2xl"
      />
    );
  }

  if (url && mime.startsWith("audio/")) {
    return (
      <audio src={url} controls className="w-full" />
    );
  }

  if (url) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="underline underline-offset-2 break-all"
      >
        {name}
      </a>
    );
  }

  return <span className="break-all">{name}</span>;
}

function AiOrb({ pulse = false }: { pulse?: boolean }) {
  return (
    <span
      className={`grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gradient-to-br from-cyan-400 via-indigo-500 to-fuchsia-500 text-white ring-1 ring-inset ring-white/30 shadow-[0_0_20px_rgba(129,140,248,0.55)] ${pulse ? "animate-pulse motion-reduce:animate-none" : ""}`}
    >
      <Sparkles className="h-3.5 w-3.5" />
    </span>
  );
}

const ENTER = "animate-in fade-in slide-in-from-bottom-2 duration-300 motion-reduce:animate-none";

export default function DeepSeekPanel({
  clientFirstName,
  messages,
  loading,
  sending,
  error,
  onQuickPrompt,
  onCopyToNoah,
  onClear,
  sentMessageIds,
  sentReplyTexts,
  waitingForMac,
  desktopJobs,
}: DeepSeekPanelProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  async function copyNotes(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
    } catch {
      // Ignore clipboard failures in restricted environments.
    }
  }

  return (
    <div className="flex flex-col">
      <div className="mb-5 flex items-center justify-between gap-2">
        <div className="mx-auto inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] px-3 py-1.5 text-[11px] font-medium text-white ring-1 ring-white/[0.07]">
          <Lock className="h-3 w-3 text-white" />
          <span>Private · {clientFirstName} never sees this</span>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full px-3 text-xs font-medium text-neutral-100 transition hover:text-neutral-200"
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
        <div className="mx-auto my-8 max-w-md rounded-3xl bg-white/[0.03] p-7 text-center ring-1 ring-white/[0.08] backdrop-blur-xl">
          <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-white/[0.12] to-white/[0.04] text-cyan-300 ring-1 ring-white/[0.12]">
            <Sparkles className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-semibold tracking-tight text-white">
            Ask AI about {clientFirstName}
          </h2>
          <p className="text-[13px] leading-relaxed text-white">
            Reads recent chat, live upcoming shows, feature requests, updates, and your Rickshaw knowledge base.
          </p>
          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => onQuickPrompt(`Summarize ${clientFirstName}’s latest asks`)}
              className="min-h-11 w-full rounded-2xl bg-white/[0.04] px-4 py-2.5 text-left text-sm text-white ring-1 ring-white/[0.07] transition hover:bg-white/[0.08] hover:text-white"
            >
              Summarize {clientFirstName}&rsquo;s latest asks
            </button>
            <button
              type="button"
              onClick={() => onQuickPrompt(`Draft a reply to ${clientFirstName}`)}
              className="min-h-11 w-full rounded-2xl bg-white/[0.04] px-4 py-2.5 text-left text-sm text-white ring-1 ring-white/[0.07] transition hover:bg-white/[0.08] hover:text-white"
            >
              Draft a reply to {clientFirstName}
            </button>
            <button
              type="button"
              onClick={() => onQuickPrompt("Turn the latest request into a feature proposal")}
              className="min-h-11 w-full rounded-2xl bg-white/[0.04] px-4 py-2.5 text-left text-sm text-white ring-1 ring-white/[0.07] transition hover:bg-white/[0.08] hover:text-white"
            >
              Turn the latest request into a feature proposal
            </button>
          </div>
        </div>
      )}

      <ul className="space-y-5">
        {messages.map((msg) =>
          msg.role === "user" ? (
            <li key={msg.id} className={`flex flex-col items-end ${ENTER}`}>
              <div className="max-w-[82%] rounded-3xl rounded-br-lg bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 px-4 py-3 text-[15px] leading-relaxed text-white ring-1 ring-inset ring-white/20 shadow-[0_14px_34px_-14px_rgba(168,85,247,0.75)] whitespace-pre-wrap break-words">
                {renderUserBody(msg.body)}
                {msg.files && msg.files.length > 0 && (
                  <div className="mt-2 flex flex-col gap-2">
                    {msg.files.map((file, idx) => (
                      <div key={idx}>
                        {renderMessageFile(file)}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </li>
          ) : (
            <li key={msg.id} className={`flex flex-col items-start ${ENTER}`}>
              {(() => {
                const saved = parseSavedNotice(msg.body);
                if (saved) return <SavedFileCards files={saved} />;
                const parsed = parseDeepSeekAnswer(msg.body);
                const cleanNotes = stripSimpleMarkdown(parsed.notes);
                return (
                  <div className="w-full max-w-[92%] rounded-3xl rounded-tl-lg bg-gradient-to-br from-cyan-400/45 via-violet-500/25 to-white/[0.07] p-px shadow-[0_22px_60px_-28px_rgba(99,102,241,0.8)]">
                    <div className="rounded-[23px] rounded-tl-[7px] bg-[#101017] bg-gradient-to-b from-white/[0.035] to-transparent px-4 pb-4 pt-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <AiOrb />
                          <span className="bg-gradient-to-r from-cyan-200 to-violet-300 bg-clip-text text-sm font-bold text-transparent">AI</span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-300 ring-1 ring-inset ring-white/10">
                            <Lock className="h-2.5 w-2.5" /> Private
                          </span>
                        </div>
                        {cleanNotes && (
                          <button
                            type="button"
                            onClick={() => void copyNotes(msg.id, cleanNotes)}
                            aria-label="Copy AI note"
                            className="inline-flex min-h-11 -my-2 -mr-2 items-center gap-1.5 rounded-full px-3 text-[11px] font-medium text-neutral-400 transition hover:bg-white/10 hover:text-white active:scale-95"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-300" /> Copied
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" /> Copy
                              </>
                            )}
                          </button>
                        )}
                      </div>
                      {cleanNotes && (
                        <p className="mt-2.5 whitespace-pre-wrap break-words text-[15px] leading-[1.65] text-neutral-100">
                          {cleanNotes}
                        </p>
                      )}
                    {parsed.reply !== null && (
                      <div className="mt-3.5 rounded-3xl bg-gradient-to-br from-cyan-400/75 via-violet-500/45 to-white/5 p-[1.5px] shadow-[0_18px_50px_rgba(34,211,238,0.10)]">
                        <div className="rounded-[22.5px] bg-[#111116] p-4">
                          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-cyan-300">
                            <Sparkles className="h-3.5 w-3.5" />
                            Ready to send to {clientFirstName}
                          </p>
                          <p className="mt-2 whitespace-pre-wrap break-words text-[15px] leading-[1.6] text-white">
                            {parsed.reply}
                          </p>
                          <div className="mt-3.5 flex flex-wrap justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => void copyNotes(`${msg.id}:reply`, parsed.reply!)}
                              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white/[0.06] px-4 text-sm font-bold text-white ring-1 ring-white/10 active:scale-95"
                            >
                              {copiedId === `${msg.id}:reply` ? (
                                <>
                                  <Check className="h-3.5 w-3.5" /> Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" /> Copy
                                </>
                              )}
                            </button>
                            {(() => {
                              const isSent = Boolean(sentMessageIds?.has(msg.id) || sentReplyTexts?.has(parsed.reply!.trim()));
                              if (isSent) {
                                return (
                                  <span className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-emerald-500/15 px-4 text-xs font-semibold text-emerald-200 ring-1 ring-emerald-400/35">
                                    <Check className="h-3.5 w-3.5" /> Sent to {clientFirstName}
                                  </span>
                                );
                              }
                              return (
                                <button
                                  type="button"
                                  onClick={() => onCopyToNoah(parsed.reply!, msg.id)}
                                  className="inline-flex min-h-11 items-center gap-2 rounded-full bg-gradient-to-r from-cyan-500 via-indigo-500 to-purple-500 px-4 text-sm font-bold text-white shadow-lg shadow-indigo-500/40 transition hover:brightness-110 active:scale-95"
                                >
                                  <Send className="h-3.5 w-3.5" /> Review &amp; send
                                </button>
                              );
                            })()}
                          </div>
                        </div>
                      </div>
                    )}
                    </div>
                  </div>
                );
              })()}
            </li>
          )
        )}
      </ul>

      {sending && (
        <div role="status" className={`mt-5 flex items-center gap-2.5 ${ENTER}`}>
          <AiOrb pulse />
          <span className="flex items-center gap-1 rounded-full bg-white/[0.06] px-3.5 py-3 ring-1 ring-inset ring-white/10">
            {["[animation-delay:-300ms]", "[animation-delay:-150ms]", ""].map((delay, i) => (
              <span key={i} className={`h-1.5 w-1.5 animate-bounce rounded-full bg-cyan-300 motion-reduce:animate-none ${delay}`} />
            ))}
          </span>
          <span className="sr-only">Thinking…</span>
        </div>
      )}

      {waitingForMac && (
        <div
          aria-live="polite"
          role="status"
          className={`mt-3 self-start rounded-2xl bg-cyan-400/10 px-4 py-3 ring-1 ring-inset ring-cyan-300/25 ${ENTER}`}
        >
          {(!desktopJobs || desktopJobs.length === 0) ? (
            <p className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-200">
              <Laptop className="h-3.5 w-3.5 animate-pulse motion-reduce:animate-none" /> Waiting for your Mac…
            </p>
          ) : (
            <div className="space-y-3">
              {desktopJobs.map((job) => {
                const opTitles: Record<string, string> = {
                  flyer_story: "Setting up your Instagram Story",
                  flyer_post: "Setting up your Instagram flyer post",
                  instagram: "Setting up your Instagram Reel",
                  instagram_share: "Sharing on Instagram",
                  list: "Checking your Desktop",
                  read: "Reading a file",
                  save: "Saving a file",
                };
                const title = opTitles[job.op] ?? job.op;
                const isRunning = job.status === "running";
                return (
                  <div key={job.id} className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Laptop className="h-3.5 w-3.5 animate-pulse motion-reduce:animate-none text-cyan-300" />
                      <span className="text-xs font-semibold text-cyan-100">{title}</span>
                      <span className="ml-auto text-[10px] font-medium uppercase tracking-wider text-cyan-400/80">
                        {isRunning ? "Live" : "Waiting for your Mac…"}
                      </span>
                    </div>
                    {isRunning && job.progress.length === 0 ? (
                      <p className="border-l-2 border-cyan-400/40 pl-3 text-xs text-cyan-200/70">Starting the job…</p>
                    ) : job.progress.length > 0 ? (
                      <ol className="max-h-56 overflow-y-auto border-l-2 border-cyan-400/40 pl-3 text-xs text-cyan-100/80 space-y-1">
                        {job.progress.map((entry, idx) => (
                          <li key={idx} className="leading-relaxed">
                            <span className="mr-1.5 font-mono text-[10px] text-cyan-400/60">{idx + 1}.</span>
                            {entry.message}
                          </li>
                        ))}
                      </ol>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="mt-3 rounded-2xl bg-red-500/10 px-4 py-2.5 text-sm text-red-200 ring-1 ring-red-400/20">
          {error}
        </p>
      )}
    </div>
  );
}
