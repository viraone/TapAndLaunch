"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { Loader2, Plus, X } from "lucide-react";
import { displayFileName } from "@/lib/client-requests/file-label";
import {
  CLIENT_REQUEST_ACCEPT,
  CLIENT_REQUEST_BUCKET,
  CLIENT_CHAT_OWNER_NAME,
  CLIENT_REQUEST_MAX_FILES,
  CLIENT_REQUEST_MAX_FILE_BYTES,
  CLIENT_REQUEST_MAX_MESSAGE,
} from "@/lib/client-requests/config";
import type { ChatFileView, ClientChatMessage } from "@/lib/client-requests/chat-types";
import { keepFileUrls, type FileUrlCache } from "@/lib/client-requests/stable-urls";
import { CLIENT_REQUEST_TYPE_HINT, resolveClientRequestType } from "@/lib/client-requests/validation";
import { ChatDaySeparator, ChatTime } from "@/components/dashboard/ChatStamp";
import { QuickStarters } from "./QuickStarters";
import { VoiceRecordButton } from "./VoiceRecordButton";

interface UploadSlot {
  path: string;
  token: string;
  name: string;
  type: string;
}

interface CreatedRequest {
  requestId?: string;
  uploads?: UploadSlot[];
  error?: string;
}

const POLL_MS = 15_000;

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    const mb = bytes / (1024 * 1024);
    return `${mb >= 10 ? mb.toFixed(0) : mb.toFixed(1)} MB`;
  }
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

/**
 * The public, phone-first chat behind a private link. The client's sent messages and the owner's replies share one
 * thread; sending still goes through the same create/upload/submit routes as before, so the limits and file checks
 * are unchanged. It refreshes every 15 seconds while the tab is visible, and once when it becomes visible again.
 */
export function ClientChat({ token, appName }: { token: string; appName: string }) {
  const [messages, setMessages] = useState<ClientChatMessage[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  // Only the newest fetch may update the thread: a poll that started before a send must not overwrite its result.
  const latestRequest = useRef(0);
  const fileUrls = useRef<FileUrlCache>(new Map());

  const supabase = useMemo(
    () =>
      createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
        { auth: { persistSession: false, autoRefreshToken: false } }
      ),
    []
  );

  const refresh = useCallback(async () => {
    const requestNumber = ++latestRequest.current;
    try {
      const res = await fetch(`/api/client-requests/${encodeURIComponent(token)}`, { cache: "no-store" });
      if (requestNumber !== latestRequest.current) return;
      if (res.status === 404) {
        setLoadError("This chat is no longer available.");
        return;
      }
      const body = (await res.json().catch(() => null)) as {
        messages?: ClientChatMessage[];
        error?: string;
      } | null;
      if (requestNumber !== latestRequest.current) return;
      if (!res.ok || !body?.messages) {
        setLoadError(body?.error ?? "Couldn't load the chat. Check your connection and try again.");
        return;
      }
      setMessages(keepFileUrls(fileUrls.current, body.messages));
      setLoadError(null);
    } catch {
      if (requestNumber === latestRequest.current) {
        setLoadError("Couldn't load the chat. Check your connection and try again.");
      }
    } finally {
      if (requestNumber === latestRequest.current) setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    // Deferred so the first load is not a state update synchronously inside the effect.
    const first = setTimeout(() => void refresh(), 0);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_MS);
    // Coming back to the tab (or the phone waking up) catches anything sent while it was hidden.
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  const messageCount = messages?.length ?? 0;
  // Stay at the newest message unless the reader has scrolled up. Photos and videos get their height after the
  // first scroll, so loading one scrolls again.
  const atBottom = useRef(true);
  const keepAtBottom = () => {
    if (atBottom.current) bottomRef.current?.scrollIntoView({ block: "end" });
  };
  useEffect(() => {
    atBottom.current = true;
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messageCount]);

  // The message box grows with what is typed, up to about six lines, and shrinks back after sending.
  useEffect(() => {
    const box = messageRef.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight, 160)}px`;
  }, [message]);

  /**
   * Validates new files against the shared limits and returns the ones that pass, or null when the first
   * problem is reported through `setError`. Used by both the file picker and the voice recorder so the
   * checks cannot drift apart.
   */
  function validateFiles(newFiles: File[], alreadyPicked: number): File[] | null {
    if (newFiles.length === 0) return [];
    if (alreadyPicked + newFiles.length > CLIENT_REQUEST_MAX_FILES) {
      setError(`Send up to ${CLIENT_REQUEST_MAX_FILES} files at a time.`);
      return null;
    }
    const result: File[] = [];
    for (const file of newFiles) {
      const type = resolveClientRequestType(file.name, file.type);
      if (!type) {
        setError(`"${file.name}" isn't a photo, video or audio file we can take (${CLIENT_REQUEST_TYPE_HINT}).`);
        return null;
      }
      if (file.size <= 0) {
        setError(`"${file.name}" came through empty. Please choose it again.`);
        return null;
      }
      if (file.size > CLIENT_REQUEST_MAX_FILE_BYTES) {
        setError(`"${file.name}" is ${formatSize(file.size)}. Each file needs to be 50 MB or smaller.`);
        return null;
      }
      result.push(file);
    }
    return result;
  }

  function pickFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(event.target.files ?? []);
    // Let the same file be chosen again after it was removed.
    event.target.value = "";
    if (picked.length === 0) return;
    const valid = validateFiles(picked, 0); // picking replaces what was there
    if (valid) {
      setFiles(valid);
      setError(null);
    }
  }

  function addFiles(newFiles: File[]) {
    const valid = validateFiles(newFiles, files.length);
    if (!valid) return;
    setFiles((current) => [...current, ...valid]);
    setError(null);
  }

  function removeFile(index: number) {
    setFiles((current) => current.filter((_, i) => i !== index));
    if (inputRef.current) inputRef.current.value = "";
  }

  async function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;

    const trimmed = message.trim();
    if (!trimmed && files.length === 0) {
      setError("Add a message or at least one file.");
      return;
    }
    if (trimmed.length > CLIENT_REQUEST_MAX_MESSAGE) {
      setError(`Keep the message under ${CLIENT_REQUEST_MAX_MESSAGE.toLocaleString("en-US")} characters.`);
      return;
    }
    const types: string[] = [];
    for (const file of files) {
      const type = resolveClientRequestType(file.name, file.type);
      if (!type) {
        setError(`"${file.name}" isn't a photo, video or audio file we can take (${CLIENT_REQUEST_TYPE_HINT}).`);
        return;
      }
      types.push(type);
    }

    setSending(true);
    setError(null);
    setProgress(files.length ? "Preparing your files…" : "Sending…");

    try {
      const createRes = await fetch(`/api/client-requests/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          files: files.map((file, index) => ({ name: file.name, type: types[index], size: file.size })),
        }),
      });
      const created = (await createRes.json().catch(() => null)) as CreatedRequest | null;
      if (!createRes.ok || !created?.requestId || !created.uploads || created.uploads.length !== files.length) {
        setError(created?.error ?? "Couldn't send that. Check your connection and try again.");
        return;
      }

      for (let index = 0; index < files.length; index++) {
        const file = files[index];
        const slot = created.uploads[index];
        setProgress(files.length === 1 ? "Uploading your file…" : `Uploading ${index + 1} of ${files.length}…`);

        // Some phones send no type (or a generic one) for HEIC photos and videos. Upload with the type we resolved,
        // which is also what the bucket and the submit check expect.
        const body = file.type.toLowerCase() === types[index] ? file : new File([file], file.name, { type: types[index] });
        const { error: uploadError } = await supabase.storage
          .from(CLIENT_REQUEST_BUCKET)
          .uploadToSignedUrl(slot.path, slot.token, body, { contentType: types[index], upsert: false });
        if (uploadError) {
          setError(`Couldn't upload "${file.name}". Check your connection and try again.`);
          return;
        }
      }

      setProgress("Finishing…");
      const submitRes = await fetch(
        `/api/client-requests/${encodeURIComponent(token)}/${encodeURIComponent(created.requestId)}/submit`,
        { method: "POST" }
      );
      const submitted = (await submitRes.json().catch(() => null)) as { error?: string } | null;
      if (!submitRes.ok) {
        setError(submitted?.error ?? "Couldn't send that. Check your connection and try again.");
        return;
      }

      setMessage("");
      setFiles([]);
      if (inputRef.current) inputRef.current.value = "";
      // Show it in the thread right away instead of a dead-end thank-you screen.
      await refresh();
    } catch {
      setError("Couldn't send that. Check your connection and try again.");
    } finally {
      setSending(false);
      setProgress(null);
    }
  }

  const initials = appName
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <main className="fixed inset-0 flex h-dvh flex-col bg-[#09090b] text-neutral-100">
      <header className="shrink-0 border-b border-white/[0.07] bg-[#09090c]/90 px-4 pb-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-2xl items-center gap-3">
          <span
            aria-hidden
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-500 to-pink-500 text-sm font-bold text-white"
          >
            {initials}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[17px] font-semibold leading-tight tracking-tight text-neutral-100">{appName}</h1>
            <p className="truncate text-xs text-neutral-400">Private chat with {CLIENT_CHAT_OWNER_NAME}</p>
          </div>
        </div>
      </header>

      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4"
        onScroll={(event) => {
          const box = event.currentTarget;
          atBottom.current = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
        }}
        onLoadCapture={keepAtBottom}
        onLoadedMetadataCapture={keepAtBottom}
      >
        <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col justify-end gap-4">
          {loading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-neutral-400" />
            </div>
          ) : loadError && messages === null ? (
            <div className="rounded-2xl bg-white/10 p-6 text-center ring-1 ring-white/10">
              <p className="text-sm text-neutral-200">{loadError}</p>
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  void refresh();
                }}
                className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 px-6 text-sm font-semibold text-white transition hover:brightness-110"
              >
                Try again
              </button>
            </div>
          ) : messages && messages.length === 0 ? (
            <p className="rounded-2xl bg-white/10 p-6 text-center text-sm text-neutral-400 ring-1 ring-white/10">
              Send a message below to start the conversation.
            </p>
          ) : (
            messages?.map((item, index) => (
              <ChatMessage
                key={`${item.from}-${item.id}`}
                message={item}
                previousIso={index > 0 ? messages[index - 1].at : null}
              />
            ))
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      <div className="shrink-0 border-t border-white/[0.07] bg-[#09090c]/90 px-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-3 backdrop-blur-xl">
        <form onSubmit={send} className="mx-auto w-full max-w-2xl">
          {files.length > 0 && (
            <ul className="mb-2 flex flex-wrap gap-2">
              {files.map((file, index) => (
                <li
                  key={`${file.name}-${file.size}-${index}`}
                  className="flex min-w-0 max-w-full items-center gap-1.5 rounded-full bg-white/10 py-1 pl-3 pr-1.5 text-xs font-medium text-neutral-200 ring-1 ring-white/10"
                >
                  <span className="truncate">{file.type.startsWith("audio/") ? "Voice message" : displayFileName(file.name, file.type)}</span>
                  <button
                    type="button"
                    onClick={() => removeFile(index)}
                    aria-label={`Remove ${file.name}`}
                    className="-my-2 -mr-1.5 grid h-11 w-11 shrink-0 place-items-center rounded-full text-neutral-400 transition hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {error && (
            <p role="alert" className="mb-2 rounded-xl bg-red-500/10 px-3 py-2 text-sm font-medium text-red-300 ring-1 ring-red-400/20">
              {error}
            </p>
          )}
          {progress && !error && (
            <p role="status" className="mb-2 flex items-center gap-2 text-sm text-neutral-400">
              <Loader2 className="h-4 w-4 animate-spin" /> {progress}
            </p>
          )}

          {!sending && files.length === 0 && message.trim() === "" && (
            <QuickStarters
              onPick={(text) => {
                setMessage(text);
                messageRef.current?.focus();
              }}
            />
          )}

          <div className="flex items-end gap-1.5 rounded-[28px] bg-white/[0.09] p-1.5 ring-1 ring-white/[0.18] focus-within:bg-white/[0.12] focus-within:ring-purple-400/60">
            <input
              ref={inputRef}
              id="chat-files"
              type="file"
              multiple
              accept={CLIENT_REQUEST_ACCEPT}
              onChange={pickFiles}
              className="sr-only"
              disabled={sending}
            />
            <label
              htmlFor="chat-files"
              aria-label="Attach photos or videos"
              className={`grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full text-neutral-200 transition hover:bg-white/10 ${
                sending ? "pointer-events-none opacity-50" : ""
              }`}
            >
              <Plus className="h-6 w-6" />
            </label>
            <textarea
              ref={messageRef}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              maxLength={CLIENT_REQUEST_MAX_MESSAGE}
              rows={1}
              placeholder={`Write to ${CLIENT_CHAT_OWNER_NAME}…`}
              aria-label="Message"
              className="min-h-11 min-w-0 flex-1 resize-none bg-transparent px-2 py-2.5 text-base leading-6 text-neutral-100 outline-none placeholder:text-neutral-400"
            />
            <VoiceRecordButton disabled={sending} onRecorded={(file) => addFiles([file])} onError={(message) => setError(message)} />
            <button
              type="submit"
              aria-label="Send message"
              disabled={sending}
              className="min-h-11 shrink-0 rounded-full bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 px-4 text-sm font-bold text-white transition hover:brightness-110 active:scale-95 disabled:opacity-35 disabled:shadow-none"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send"}
            </button>
          </div>
          <p className="mt-2 text-center text-[11px] text-neutral-400">
            Photos or videos: up to {CLIENT_REQUEST_MAX_FILES} files, 50 MB each. Only you and {CLIENT_CHAT_OWNER_NAME} can see this chat.
          </p>
        </form>
      </div>
    </main>
  );
}

function ChatMessage({ message, previousIso }: { message: ClientChatMessage; previousIso: string | null }) {
  const mine = message.from === "client";
  return (
    <>
      <ChatDaySeparator iso={message.at} previousIso={previousIso} />
      <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
        <div
          className={`flex flex-col ${mine ? "items-end" : "items-start"} ${
            message.files.length > 0 && !message.filesRemoved ? "max-w-[92%]" : "max-w-[85%]"
          }`}
        >
          <div
            className={`max-w-full rounded-2xl px-4 py-2.5 ${
              mine
                ? "rounded-[22px] rounded-br-md bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 text-white shadow-sm"
                : "rounded-[22px] rounded-bl-md bg-neutral-800/90 text-neutral-100 ring-1 ring-white/[0.06]"
            }`}
          >
            {message.body && <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{message.body}</p>}
            <ChatFiles files={message.files} removed={message.filesRemoved} from={message.from} />
          </div>
          <p className="mt-1.5 px-1 text-[11px] tabular-nums text-neutral-400">
            <ChatTime iso={message.at} />
          </p>
        </div>
      </div>
    </>
  );
}

function ChatFiles({ files, removed, from }: { files: ChatFileView[]; removed: boolean; from: "client" | "owner" }) {
  if (files.length === 0) return null;

  if (removed) {
    return (
      <ul className="mt-2 space-y-1">
        {files.map((file, index) => (
          <li
            key={`${file.name}-${index}`}
            className="rounded-lg bg-white/10 px-2.5 py-1.5 text-xs text-neutral-200"
          >
            {displayFileName(file.name, file.type)} · {from === "client" ? "File saved" : "File no longer available"}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="mt-2 space-y-2">
      {files.map((file, index) => (
        <div
          key={`${file.name}-${index}`}
          className="w-[min(300px,78vw)] max-w-full overflow-hidden rounded-2xl bg-white/10 ring-1 ring-white/10"
        >
          {file.url && file.type.startsWith("image/") ? (
            // eslint-disable-next-line @next/next/no-img-element -- short-lived signed storage URL
            <img src={file.url} alt={file.name} className="max-h-[420px] w-full bg-black/30 object-contain" />
          ) : file.url && file.type.startsWith("video/") ? (
            <video src={file.url} controls playsInline preload="metadata" className="max-h-[420px] w-full bg-black" />
          ) : file.url && file.type.startsWith("audio/") ? (
            <div className="px-3 pt-3">
              <audio controls preload="metadata" src={file.url} className="w-full min-w-56" />
            </div>
          ) : null}
          <div className="flex items-center justify-between gap-3 px-3 py-1.5 text-xs">
            <span className="min-w-0 truncate text-neutral-200">
              {displayFileName(file.name, file.type)}
              {!file.url && <span className="text-neutral-400"> · not available right now</span>}
            </span>
            {from === "owner" && file.url && (
              <a
                href={file.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full bg-white/10 px-4 text-xs font-semibold text-white transition hover:bg-white/20 active:scale-95"
              >
                Save
              </a>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
