"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { Loader2, Paperclip, Send, X } from "lucide-react";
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

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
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

  function pickFiles(event: React.ChangeEvent<HTMLInputElement>) {
    setFiles(Array.from(event.target.files ?? []));
    setError(null);
    // Let the same file be chosen again after it was removed.
    event.target.value = "";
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
    if (files.length > CLIENT_REQUEST_MAX_FILES) {
      setError(`Send up to ${CLIENT_REQUEST_MAX_FILES} files at a time.`);
      return;
    }

    const types: string[] = [];
    for (const file of files) {
      const type = resolveClientRequestType(file.name, file.type);
      if (!type) {
        setError(`"${file.name}" isn't a photo or video we can take (${CLIENT_REQUEST_TYPE_HINT}).`);
        return;
      }
      if (file.size <= 0) {
        setError(`"${file.name}" came through empty. Please choose it again.`);
        return;
      }
      if (file.size > CLIENT_REQUEST_MAX_FILE_BYTES) {
        setError(`"${file.name}" is ${formatSize(file.size)}. Each file needs to be 50 MB or smaller.`);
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

  return (
    <main className="flex h-dvh flex-col bg-neutral-100">
      <header className="shrink-0 border-b border-black/5 bg-white px-4 py-3">
        <div className="mx-auto w-full max-w-lg">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500">{appName}</p>
          <h1 className="text-xl font-semibold tracking-tight text-neutral-950">Chat</h1>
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
        <div className="mx-auto flex w-full max-w-lg flex-col gap-2">
          {loading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-neutral-500" />
            </div>
          ) : loadError && messages === null ? (
            <div className="rounded-2xl bg-white p-6 text-center ring-1 ring-black/5">
              <p className="text-sm text-neutral-700">{loadError}</p>
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  void refresh();
                }}
                className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-neutral-950 px-5 text-sm font-semibold text-white transition hover:bg-neutral-800"
              >
                Try again
              </button>
            </div>
          ) : messages && messages.length === 0 ? (
            <p className="rounded-2xl bg-white p-6 text-center text-sm text-neutral-500 ring-1 ring-black/5">
              Send a message below to start the conversation.
            </p>
          ) : (
            messages?.map((item) => <ChatMessage key={`${item.from}-${item.id}`} message={item} />)
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      <div
        className="shrink-0 border-t border-black/5 bg-white px-4 pt-3"
        style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      >
        <form onSubmit={send} className="mx-auto w-full max-w-lg">
          {files.length > 0 && (
            <ul className="mb-2 flex flex-wrap gap-2">
              {files.map((file, index) => (
                <li
                  key={`${file.name}-${file.size}-${index}`}
                  className="flex min-w-0 max-w-full items-center gap-1.5 rounded-full bg-neutral-100 py-1 pl-3 pr-1.5 text-xs font-medium text-neutral-700"
                >
                  <span className="truncate">{file.name}</span>
                  <button
                    type="button"
                    onClick={() => removeFile(index)}
                    aria-label={`Remove ${file.name}`}
                    className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-neutral-500 transition hover:bg-neutral-200 hover:text-neutral-900"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <textarea
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            maxLength={CLIENT_REQUEST_MAX_MESSAGE}
            rows={2}
            placeholder="Write a message…"
            aria-label="Message"
            className="w-full resize-none rounded-2xl border border-neutral-200 bg-white px-4 py-2.5 text-base text-neutral-950 outline-none transition placeholder:text-neutral-400 focus:border-neutral-400 focus:ring-4 focus:ring-neutral-950/5"
          />

          {error && (
            <p role="alert" className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700 ring-1 ring-red-100">
              {error}
            </p>
          )}
          {progress && !error && (
            <p role="status" className="mt-2 flex items-center gap-2 text-sm text-neutral-600">
              <Loader2 className="h-4 w-4 animate-spin" /> {progress}
            </p>
          )}

          <div className="mt-2 flex items-center justify-between gap-3">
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
              className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-semibold text-neutral-700 transition hover:bg-neutral-100 ${
                sending ? "pointer-events-none opacity-50" : ""
              }`}
            >
              <Paperclip className="h-5 w-5" /> Attach
            </label>
            <button
              type="submit"
              disabled={sending}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-neutral-950 px-5 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {sending ? "Sending…" : "Send"}
            </button>
          </div>
          <p className="mt-1.5 text-center text-[11px] text-neutral-400">
            Photos or videos: up to {CLIENT_REQUEST_MAX_FILES} files, 50 MB each. Only you and {CLIENT_CHAT_OWNER_NAME} can see this chat.
          </p>
        </form>
      </div>
    </main>
  );
}

function ChatMessage({ message }: { message: ClientChatMessage }) {
  const mine = message.from === "client";
  return (
    <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <div className={`flex max-w-[85%] flex-col ${mine ? "items-end" : "items-start"}`}>
        <div
          className={`max-w-full rounded-2xl px-4 py-2.5 ${
            mine
              ? "rounded-br-md bg-neutral-950 text-white"
              : "rounded-bl-md bg-white text-neutral-900 ring-1 ring-black/5"
          }`}
        >
          {message.body && <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{message.body}</p>}
          <ChatFiles files={message.files} removed={message.filesRemoved} from={message.from} />
        </div>
        <p className="mt-1 px-1 text-[11px] text-neutral-500">
          {mine ? "You" : CLIENT_CHAT_OWNER_NAME} · {formatWhen(message.at)}
        </p>
      </div>
    </div>
  );
}

function ChatFiles({ files, removed, from }: { files: ChatFileView[]; removed: boolean; from: "client" | "owner" }) {
  if (files.length === 0) return null;

  // The client's own messages are the dark bubble; the owner's replies are the white one.
  const onDark = from === "client";

  if (removed) {
    return (
      <ul className="mt-2 space-y-1">
        {files.map((file, index) => (
          <li
            key={`${file.name}-${index}`}
            className={`rounded-lg px-2.5 py-1.5 text-xs ${
              onDark ? "bg-white/10 text-neutral-300" : "bg-neutral-100 text-neutral-600"
            }`}
          >
            {file.name} · {onDark ? "File saved" : "File no longer available"}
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
          className={`overflow-hidden rounded-xl ${onDark ? "bg-white/10" : "bg-neutral-100"}`}
        >
          {file.url && file.type.startsWith("image/") ? (
            // eslint-disable-next-line @next/next/no-img-element -- short-lived signed storage URL
            <img src={file.url} alt={file.name} className="max-h-64 w-full object-cover" />
          ) : file.url && file.type.startsWith("video/") ? (
            <video src={file.url} controls playsInline preload="metadata" className="max-h-64 w-full bg-black" />
          ) : null}
          <div className="flex items-center justify-between gap-3 px-3 py-1.5 text-xs">
            <span className={`min-w-0 truncate ${onDark ? "text-neutral-300" : "text-neutral-600"}`}>
              {file.name}
              {!file.url && <span className={onDark ? "text-neutral-400" : "text-neutral-500"}> · not available right now</span>}
            </span>
            {!onDark && file.url && (
              <a
                href={file.url}
                target="_blank"
                rel="noreferrer"
                className="shrink-0 font-semibold text-neutral-950"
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
