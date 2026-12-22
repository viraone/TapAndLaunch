"use client";

import { Paperclip } from "lucide-react";
import { CLIENT_CHAT_OWNER_NAME } from "@/lib/client-requests/config";
import { displayFileName } from "@/lib/client-requests/file-label";

export interface NoahPreviewBubbleProps {
  text: string;
  clientFirstName: string;
  files: File[];
  /** Shown after the sender's name: "now", or the scheduled send time. */
  whenLabel?: string;
}

/**
 * The reply as the client will see it: the same light page and white bubble as the owner side of `ChatMessage` in
 * src/app/request/[token]/RequestForm.tsx. Attached files are listed by name here (the real chat shows thumbnails).
 */
export function NoahPreviewBubble({ text, clientFirstName, files, whenLabel = "now" }: NoahPreviewBubbleProps) {
  const body = text.trim();
  return (
    <div
      role="group"
      aria-label={`What ${clientFirstName} sees`}
      className="mt-3.5 rounded-2xl bg-neutral-100 px-4 py-4 text-neutral-950"
    >
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
        What {clientFirstName} sees
      </p>
      <div className="flex justify-start">
        <div className="flex max-w-[85%] flex-col items-start">
          <div className="max-w-full rounded-[22px] rounded-bl-md bg-white px-4 py-2.5 text-neutral-900 shadow-sm ring-1 ring-black/[0.06]">
            {body && <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{body}</p>}
            {!body && files.length === 0 && (
              <p className="text-[15px] leading-relaxed text-neutral-400">Nothing written yet.</p>
            )}
            {files.length > 0 && (
              <ul className={body ? "mt-1.5 space-y-1" : "space-y-1"}>
                {files.map((file, index) => (
                  <li key={`${file.name}-${file.size}-${index}`} className="flex min-w-0 items-center gap-1.5 text-xs text-neutral-600">
                    <Paperclip className="h-3 w-3 shrink-0" />
                    <span className="truncate">{displayFileName(file.name, file.type)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <p className="mt-1.5 px-1 text-[11px] tabular-nums text-neutral-500/80">
            {CLIENT_CHAT_OWNER_NAME} · {whenLabel}
          </p>
        </div>
      </div>
    </div>
  );
}
