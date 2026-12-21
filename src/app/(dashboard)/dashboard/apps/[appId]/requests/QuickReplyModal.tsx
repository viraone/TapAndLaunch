"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Loader2, Send, X } from "lucide-react";
import { CLIENT_REPLY_MAX_BODY } from "@/lib/client-requests/config";
import { findDraftPlaceholders } from "@/lib/client-requests/deepseek-reply";

export interface QuickReplyModalProps {
  clientName: string;
  clientFirstName: string;
  initialText: string;
  sending: boolean;
  error: string | null;
  onSend: (text: string) => Promise<void>;
  onOpenInChat: (text: string) => void;
  onClose: () => void;
}

export function QuickReplyModal({
  clientName,
  clientFirstName,
  initialText,
  sending,
  error,
  onSend,
  onOpenInChat,
  onClose,
}: QuickReplyModalProps) {
  const [text, setText] = useState(initialText);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const placeholders = useMemo(() => findDraftPlaceholders(text), [text]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !sending) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [sending, onClose]);

  const selectPlaceholder = (ph: string) => {
    const idx = text.indexOf(ph);
    if (idx !== -1 && textareaRef.current) {
      textareaRef.current.focus();
      textareaRef.current.setSelectionRange(idx, idx + ph.length);
    }
  };

  const handleSend = () => {
    if (!text.trim() || sending) return;
    if (placeholders.length > 0) {
      const confirmed = window.confirm(
        `This still has ${placeholders.join(", ")}. Send anyway?`
      );
      if (!confirmed) return;
    }
    void onSend(text);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={() => {
        if (!sending) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Send to ${clientName}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-t-3xl bg-[#131318] p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] text-white shadow-2xl ring-1 ring-fuchsia-400/35 sm:rounded-3xl sm:pb-5"
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.1] pb-3.5">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white grid place-items-center shrink-0">
              <Send className="h-4 w-4" />
            </div>
            <div>
              <div className="text-base font-semibold text-white">
                Send to {clientName}
              </div>
              <div className="text-xs text-fuchsia-200">
                Real message · {clientFirstName} sees this in chat
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={sending}
            aria-label="Close"
            className="h-11 w-11 -my-1 -mr-2 rounded-full grid place-items-center text-white hover:bg-white/10 disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {placeholders.length > 0 && (
          <div className="mt-3.5 rounded-2xl bg-amber-500/15 px-3.5 py-2.5 ring-1 ring-amber-400/40">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
              <span className="text-sm text-amber-100">Fill in before sending:</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {placeholders.map((ph) => (
                <button
                  key={ph}
                  type="button"
                  onClick={() => selectPlaceholder(ph)}
                  className="bg-amber-400/20 text-amber-100 rounded-md px-1.5 py-0.5 text-xs font-semibold hover:bg-amber-400/35"
                >
                  {ph}
                </button>
              ))}
            </div>
          </div>
        )}

        <textarea
          ref={textareaRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={CLIENT_REPLY_MAX_BODY}
          disabled={sending}
          aria-label={`Message to ${clientName}`}
          className="mt-3.5 w-full min-h-[140px] max-h-[42vh] resize-y rounded-2xl bg-white/[0.08] p-3.5 text-[15px] leading-relaxed text-white outline-none ring-1 ring-white/[0.18] placeholder:text-neutral-200 focus:ring-fuchsia-400/70"
        />

        {text.length >= 400 && (
          <div className="mt-1 text-right text-xs text-neutral-200 tabular-nums">
            {text.length.toLocaleString("en-US")} / {CLIENT_REPLY_MAX_BODY.toLocaleString("en-US")}
          </div>
        )}

        {error && (
          <div className="mt-2.5 rounded-2xl bg-red-500/15 px-3.5 py-2.5 text-sm text-red-100 ring-1 ring-red-400/30">
            {error}
          </div>
        )}

        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={sending}
              className="min-h-11 rounded-full px-4 text-sm font-medium text-neutral-100 hover:bg-white/10 disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onOpenInChat(text)}
              disabled={sending}
              className="min-h-11 rounded-full bg-white/[0.08] px-4 text-sm font-medium text-white ring-1 ring-white/[0.16] hover:bg-white/[0.15] disabled:opacity-40"
            >
              Open in {clientFirstName} chat
            </button>
          </div>
          <button
            type="button"
            onClick={handleSend}
            disabled={sending || !text.trim()}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 px-5 text-sm font-semibold text-white shadow-lg shadow-fuchsia-500/25 transition hover:brightness-110 active:scale-95 disabled:opacity-45"
          >
            {sending && <Loader2 className="h-4 w-4 animate-spin" />}
            Send to {clientFirstName}
          </button>
        </div>
      </div>
    </div>
  );
}
