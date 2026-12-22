"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Eye, Link2, Loader2, Pencil, Send, X } from "lucide-react";
import { CLIENT_REPLY_MAX_BODY } from "@/lib/client-requests/config";
import { fillDraftPlaceholder, findDraftPlaceholders, insertSnippetAtCursor } from "@/lib/client-requests/deepseek-reply";
import { PlaceholderFillBar } from "./PlaceholderFillBar";
import { DictationButton } from "@/components/builder/DictationButton";
import { formatScheduledTime, resolveScheduleChoice, type ScheduleChoice } from "@/lib/client-requests/reply-polish";
import { NoahPreviewBubble } from "./NoahPreviewBubble";
import { PolishChips } from "./PolishChips";
import { ReplyAttachButton, ReplyAttachedFiles } from "./ReplyAttachButton";
import { ScheduleSendMenu } from "./ScheduleSendMenu";

export interface QuickReplyLink {
  label: string;
  url: string;
}

/** What goes out with the text: attached files, and a send time (null means send now). */
export interface QuickReplySendOptions {
  files: File[];
  scheduledFor: string | null;
}

export interface QuickReplyModalProps {
  appId: string;
  clientName: string;
  clientFirstName: string;
  initialText: string;
  sending: boolean;
  error: string | null;
  progress?: string | null;
  onSend: (text: string, options: QuickReplySendOptions) => Promise<void>;
  onOpenInChat: (text: string) => void;
  onClose: () => void;
  quickLinks?: QuickReplyLink[];
}

export function QuickReplyModal({
  appId,
  clientName,
  clientFirstName,
  initialText,
  sending,
  error,
  progress,
  onSend,
  onOpenInChat,
  onClose,
  quickLinks,
}: QuickReplyModalProps) {
  const [text, setText] = useState(initialText);
  const [files, setFiles] = useState<File[]>([]);
  const [schedule, setSchedule] = useState<ScheduleChoice>("now");
  const [preview, setPreview] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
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

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const maxPx = Math.min(window.innerHeight * 0.48, 380);
    el.style.height = `${Math.min(el.scrollHeight, maxPx)}px`;
  }, [text, preview]);

  const selectPlaceholder = (ph: string) => {
    const idx = text.indexOf(ph);
    if (idx !== -1 && textareaRef.current) {
      textareaRef.current.focus();
      textareaRef.current.setSelectionRange(idx, idx + ph.length);
    }
  };

  const insertLink = (url: string) => {
    const el = textareaRef.current;
    const { next, cursor } = insertSnippetAtCursor(
      text,
      url,
      el ? el.selectionStart : null,
      el ? el.selectionEnd : null
    );
    setText(next.slice(0, CLIENT_REPLY_MAX_BODY));
    requestAnimationFrame(() => {
      if (!textareaRef.current) return;
      textareaRef.current.focus();
      textareaRef.current.setSelectionRange(cursor, cursor);
    });
  };

  const handleSend = () => {
    if ((!text.trim() && files.length === 0) || sending) return;
    if (placeholders.length > 0) {
      const confirmed = window.confirm(
        `This still has ${placeholders.join(", ")}. Send anyway?`
      );
      if (!confirmed) return;
    }
    void onSend(text, { files, scheduledFor: resolveScheduleChoice(schedule) });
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
        className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl bg-[#131318] p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] text-white shadow-2xl ring-1 ring-fuchsia-400/35 sm:rounded-3xl sm:pb-5"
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

        <PlaceholderFillBar
          placeholders={placeholders}
          disabled={sending}
          onApply={(ph, value) => setText((cur) => fillDraftPlaceholder(cur, ph, value))}
          onSelect={selectPlaceholder}
        />

        <textarea
          ref={textareaRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={CLIENT_REPLY_MAX_BODY}
          disabled={sending}
          aria-label={`Message to ${clientName}`}
          hidden={preview}
          className="mt-3.5 w-full min-h-[140px] max-h-[48vh] resize-none overflow-y-auto rounded-2xl bg-white/[0.08] p-3.5 text-[15px] leading-relaxed text-white outline-none ring-1 ring-white/[0.18] placeholder:text-neutral-200 focus:ring-fuchsia-400/70"
        />

        {preview && (
          <NoahPreviewBubble
            text={text}
            clientFirstName={clientFirstName}
            files={files}
            whenLabel={schedule === "now" ? "now" : formatScheduledTime(resolveScheduleChoice(schedule) ?? "")}
          />
        )}

        <PolishChips
          appId={appId}
          text={text}
          clientName={clientName}
          disabled={sending}
          onChange={(next) => setText(next.slice(0, CLIENT_REPLY_MAX_BODY))}
        />

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {quickLinks && quickLinks.length > 0 && quickLinks.map((link) => (
              <button
                key={link.url}
                type="button"
                onClick={() => insertLink(link.url)}
                disabled={sending}
                className="min-h-11 inline-flex items-center gap-1 rounded-full bg-white/[0.08] px-3 text-xs font-medium text-white ring-1 ring-white/[0.16] hover:bg-white hover:text-neutral-950 active:scale-95 disabled:opacity-40"
              >
                <Link2 className="h-3 w-3" />
                + {link.label}
              </button>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPreview((current) => !current)}
              aria-pressed={preview}
              className="min-h-11 inline-flex items-center gap-1 rounded-full bg-white/[0.08] px-3 text-xs font-medium text-white ring-1 ring-white/[0.16] hover:bg-white hover:text-neutral-950 active:scale-95"
            >
              {preview ? <Pencil className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
              {preview ? "Edit" : "Preview"}
            </button>
            <ReplyAttachButton files={files} onChange={setFiles} onError={setFileError} disabled={sending} />
            {text.length >= 250 && (
              <span className="text-xs text-neutral-100 tabular-nums">
                {text.length.toLocaleString("en-US")} / {CLIENT_REPLY_MAX_BODY.toLocaleString("en-US")}
              </span>
            )}
            <DictationButton
              value={text}
              onChange={setText}
              disabled={sending}
              maxLength={CLIENT_REPLY_MAX_BODY}
            />
          </div>
        </div>

        <ReplyAttachedFiles
          files={files}
          onRemove={(index) => setFiles((current) => current.filter((_, i) => i !== index))}
          disabled={sending}
        />

        {fileError && (
          <div className="mt-2.5 rounded-2xl bg-red-500/15 px-3.5 py-2.5 text-sm text-red-100 ring-1 ring-red-400/30">
            {fileError}
          </div>
        )}

        {sending && progress && <p className="mt-2.5 text-xs text-fuchsia-200">{progress}</p>}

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
          <div className="flex flex-wrap items-start justify-end gap-2">
            <ScheduleSendMenu value={schedule} onChange={setSchedule} disabled={sending} />
            <button
              type="button"
              onClick={handleSend}
              disabled={sending || (!text.trim() && files.length === 0)}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 px-5 text-sm font-semibold text-white shadow-lg shadow-fuchsia-500/25 transition hover:brightness-110 active:scale-95 disabled:opacity-45"
            >
              {sending && <Loader2 className="h-4 w-4 animate-spin" />}
              {schedule === "now" ? `Send to ${clientFirstName}` : "Schedule send"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
