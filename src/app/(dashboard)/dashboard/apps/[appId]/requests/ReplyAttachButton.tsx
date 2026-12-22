"use client";

import { useId, useRef, type ChangeEvent } from "react";
import { Paperclip, X } from "lucide-react";
import { CLIENT_REQUEST_ACCEPT } from "@/lib/client-requests/config";
import { displayFileName } from "@/lib/client-requests/file-label";
import { checkReplyFiles } from "@/lib/client-requests/send-owner-reply";

export interface ReplyAttachButtonProps {
  files: File[];
  onChange: (files: File[]) => void;
  /** Called with a message when a picked file can't be taken, and with null when a pick was fine. */
  onError: (message: string | null) => void;
  disabled?: boolean;
}

/** The paperclip: adds photos or videos to the reply. A file the chat can't take is refused before any upload. */
export function ReplyAttachButton({ files, onChange, onError, disabled }: ReplyAttachButtonProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(event.target.files ?? []);
    if (inputRef.current) inputRef.current.value = "";
    if (picked.length === 0) return;
    const next = [...files, ...picked];
    const checked = checkReplyFiles(next);
    if (!checked.ok) {
      onError(checked.error);
      return;
    }
    onError(null);
    onChange(next);
  }

  return (
    <>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        multiple
        accept={CLIENT_REQUEST_ACCEPT}
        onChange={pick}
        aria-label="Attach photos or videos"
        className="sr-only"
        disabled={disabled}
      />
      <label
        htmlFor={inputId}
        className={`grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full bg-white/[0.08] text-white ring-1 ring-white/[0.16] transition hover:bg-white hover:text-neutral-950 ${
          disabled ? "pointer-events-none opacity-40" : ""
        }`}
      >
        <Paperclip className="h-4 w-4" />
      </label>
    </>
  );
}

export interface ReplyAttachedFilesProps {
  files: File[];
  onRemove: (index: number) => void;
  disabled?: boolean;
}

/** The chosen files as chips, each with a remove button. Renders nothing when there are none. */
export function ReplyAttachedFiles({ files, onRemove, disabled }: ReplyAttachedFilesProps) {
  if (files.length === 0) return null;
  return (
    <ul className="mt-2.5 flex flex-wrap gap-1.5">
      {files.map((file, index) => (
        <li
          key={`${file.name}-${file.size}-${index}`}
          className="flex min-w-0 max-w-full items-center gap-1.5 rounded-full bg-white/10 py-1 pl-3 pr-1.5 text-xs font-medium text-white"
        >
          <span className="truncate">{displayFileName(file.name, file.type)}</span>
          <button
            type="button"
            onClick={() => onRemove(index)}
            disabled={disabled}
            aria-label={`Remove ${file.name}`}
            className="grid h-11 w-11 -my-2 -mr-1.5 shrink-0 place-items-center rounded-full text-neutral-200 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </li>
      ))}
    </ul>
  );
}
