"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Link2, Loader2, MessageSquare, RefreshCw, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { CopyButton } from "@/components/dashboard/CopyButton";
import { LocalTime } from "@/components/dashboard/LocalTime";
import { CLIENT_REPLY_MAX_BODY } from "@/lib/client-requests/config";
import type { ChatFileView, OwnerChatMessage } from "@/lib/client-requests/chat-types";
import { keepFileUrls, type FileUrlCache } from "@/lib/client-requests/stable-urls";

export interface ClientRequestLinkView {
  id: string;
  clientName: string;
  clientEmail: string | null;
  createdAt: string;
  url: string;
}

const POLL_MS = 20_000;

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    const mb = bytes / (1024 * 1024);
    return `${mb >= 10 ? mb.toFixed(0) : mb.toFixed(1)} MB`;
  }
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

/**
 * The owner's side of one client chat: the live link, the conversation (client messages with their private Qwen
 * note, and the owner's replies), and one reply box. It refreshes from the server every 20 seconds while the tab is
 * visible, and the reply draft lives in this component, so a refresh never clears a half-typed reply.
 */
export function RequestsManager({
  appId,
  appName,
  initialLink,
  initialMessages,
}: {
  appId: string;
  appName: string;
  initialLink: ClientRequestLinkView | null;
  initialMessages: OwnerChatMessage[];
}) {
  const [link, setLink] = useState(initialLink);
  const [messages, setMessages] = useState(initialMessages);
  const fileUrls = useRef<FileUrlCache>(new Map());
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [creating, setCreating] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const replyRef = useRef<HTMLTextAreaElement>(null);
  // Only the newest fetch may replace the conversation: an older poll must not overwrite a just-sent reply or a
  // just-changed status.
  const latestRequest = useRef(0);

  const refresh = useCallback(async () => {
    const requestNumber = ++latestRequest.current;
    try {
      const res = await fetch(`/api/apps/${appId}/client-requests/replies`, { cache: "no-store" });
      if (requestNumber !== latestRequest.current) return;
      if (!res.ok) return; // Keep what is on screen; the next poll tries again.
      const body = (await res.json().catch(() => null)) as {
        link?: ClientRequestLinkView | null;
        messages?: OwnerChatMessage[];
        error?: string;
      } | null;
      if (requestNumber !== latestRequest.current) return;
      if (!body || !body.messages) return;
      setLink(body.link ?? null);
      setMessages(keepFileUrls(fileUrls.current, body.messages));
    } catch {
      // A refresh failure never clears the conversation; the next poll tries again.
    }
  }, [appId]);

  // The server-rendered URLs count as the first ones shown, so the first refresh does not download them again.
  const [renderedMessages] = useState(initialMessages);
  useEffect(() => {
    keepFileUrls(fileUrls.current, renderedMessages);
  }, [renderedMessages]);

  useEffect(() => {
    // Deferred so the first load is not a state update synchronously inside the effect.
    const first = setTimeout(() => void refresh(), 0);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_MS);
    // Coming back to the tab catches anything received while it was hidden.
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

  const newCount = messages.filter((message) => message.from === "client" && message.status === "new").length;

  function fillReply(draft: string) {
    setReply(draft);
    replyRef.current?.focus();
  }

  async function createLink(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creating) return;
    if (!clientName.trim()) {
      setCreateError("Enter the client's name.");
      return;
    }

    setCreating(true);
    setCreateError(null);
    try {
      const res = await fetch(`/api/apps/${appId}/client-requests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create", clientName, clientEmail }),
      });
      const body = (await res.json().catch(() => null)) as { link?: ClientRequestLinkView; error?: string } | null;
      if (!res.ok || !body?.link) {
        setCreateError(body?.error ?? "Couldn't make the link. Try again.");
        return;
      }
      setLink(body.link);
      setClientName("");
      setClientEmail("");
      toast.success("Client link made");
      void refresh();
    } catch {
      setCreateError("Couldn't make the link. Check your connection and try again.");
    } finally {
      setCreating(false);
    }
  }

  async function replaceLink() {
    if (replacing) return;
    if (
      !window.confirm(
        "Replace the link? The old link stops working right away, and the new link starts a new conversation."
      )
    ) {
      return;
    }

    setReplacing(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/apps/${appId}/client-requests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "replace" }),
      });
      const body = (await res.json().catch(() => null)) as { link?: ClientRequestLinkView; error?: string } | null;
      if (!res.ok || !body?.link) {
        setActionError(body?.error ?? "Couldn't replace the link. Try again.");
        return;
      }
      setLink(body.link);
      // A replacement is a new conversation; the old messages belong to the revoked link and are not shown here.
      setMessages([]);
      toast.success("Link replaced — this starts a new conversation");
      void refresh();
    } catch {
      setActionError("Couldn't replace the link. Check your connection and try again.");
    } finally {
      setReplacing(false);
    }
  }

  async function setStatus(message: OwnerChatMessage) {
    if (updatingId) return;
    const status = (message.status ?? "new") === "new" ? "done" : "new";
    setUpdatingId(message.id);
    setActionError(null);
    try {
      const res = await fetch(`/api/apps/${appId}/client-requests/${message.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setActionError(body?.error ?? "Couldn't update that message. Try again.");
        return;
      }
      setMessages((current) =>
        current.map((row) => (row.id === message.id ? { ...row, status } : row))
      );
      toast.success(status === "done" ? "Marked done" : "Reopened");
      void refresh();
    } catch {
      setActionError("Couldn't update that message. Check your connection and try again.");
    } finally {
      setUpdatingId(null);
    }
  }

  async function sendReply(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sendingReply) return;
    const body = reply.trim();
    if (!body) {
      setActionError("Write a reply first.");
      return;
    }
    if (body.length > CLIENT_REPLY_MAX_BODY) {
      setActionError(`Keep the reply under ${CLIENT_REPLY_MAX_BODY.toLocaleString("en-US")} characters.`);
      return;
    }

    setSendingReply(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/apps/${appId}/client-requests/replies`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      const result = (await res.json().catch(() => null)) as {
        reply?: { id: string; body: string; createdAt: string };
        error?: string;
      } | null;
      const sent = result?.reply;
      if (!res.ok || !sent) {
        setActionError(result?.error ?? "Couldn't send that reply. Try again.");
        return;
      }
      setMessages((current) => [
        ...current,
        {
          id: sent.id,
          from: "owner",
          at: sent.createdAt,
          body: sent.body,
          files: [],
          filesRemoved: false,
        },
      ]);
      setReply("");
      toast.success("Reply sent");
      void refresh();
    } catch {
      setActionError("Couldn't send that reply. Check your connection and try again.");
    } finally {
      setSendingReply(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 p-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">{appName} — Chat</h1>
          <p className="mt-1 text-sm text-neutral-500">
            One conversation with your client: messages, photos and videos.
          </p>
        </div>
        <Link href={`/dashboard/apps/${appId}`} className="text-sm underline underline-offset-2">
          Back to app
        </Link>
      </div>

      <section className="rounded-3xl bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(0,0,0,0.18)] ring-1 ring-black/5">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-neutral-950">
          <Link2 className="h-5 w-5 text-neutral-500" /> Client link
        </h2>

        {link ? (
          <div className="mt-4 space-y-3">
            <p className="text-sm text-neutral-600">
              For <span className="font-medium text-neutral-900">{link.clientName}</span>
              {link.clientEmail ? ` (${link.clientEmail})` : ""}. Anyone with this link can open the chat.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <p className="min-w-0 flex-1 break-all rounded-xl bg-neutral-50 px-3 py-2.5 font-mono text-xs text-neutral-800 ring-1 ring-black/5">
                {link.url}
              </p>
              <CopyButton value={link.url} />
              <button
                type="button"
                onClick={replaceLink}
                disabled={replacing}
                className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold text-neutral-700 transition hover:bg-neutral-100 disabled:opacity-60"
              >
                {replacing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                Replace link
              </button>
            </div>
            <p className="text-xs text-neutral-500">
              You&rsquo;ll get an email when they send a message. Replacing the link starts a new conversation.
            </p>
          </div>
        ) : (
          <form onSubmit={createLink} className="mt-4 space-y-4">
            <p className="text-sm text-neutral-600">
              Make a private link for one client. They can send photos, videos or a note, and you can reply here.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="font-medium text-neutral-800">Client name</span>
                <input
                  value={clientName}
                  onChange={(event) => setClientName(event.target.value)}
                  maxLength={120}
                  required
                  placeholder="e.g. Dana at the bakery"
                  className="mt-1.5 h-11 w-full rounded-xl border border-neutral-200 bg-white px-3 text-sm outline-none transition focus:border-neutral-400 focus:ring-4 focus:ring-neutral-950/5"
                />
              </label>
              <label className="block text-sm">
                <span className="font-medium text-neutral-800">
                  Client email <span className="font-normal text-neutral-400">(optional)</span>
                </span>
                <input
                  type="email"
                  value={clientEmail}
                  onChange={(event) => setClientEmail(event.target.value)}
                  maxLength={254}
                  placeholder="dana@example.com"
                  className="mt-1.5 h-11 w-full rounded-xl border border-neutral-200 bg-white px-3 text-sm outline-none transition focus:border-neutral-400 focus:ring-4 focus:ring-neutral-950/5"
                />
              </label>
            </div>
            {createError && (
              <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700 ring-1 ring-red-100">
                {createError}
              </p>
            )}
            <button
              type="submit"
              disabled={creating}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-neutral-950 px-5 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-60"
            >
              {creating && <Loader2 className="h-4 w-4 animate-spin" />}
              {creating ? "Making the link…" : "Make the link"}
            </button>
          </form>
        )}
      </section>

      <section className="mt-6">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-neutral-950">
            <MessageSquare className="h-5 w-5 text-neutral-500" /> Chat
          </h2>
          {newCount > 0 && (
            <span className="rounded-full bg-sky-100 px-2.5 py-1 text-xs font-semibold text-sky-700">
              {newCount} new
            </span>
          )}
        </div>

        {actionError && (
          <p role="alert" className="mb-3 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700 ring-1 ring-red-100">
            {actionError}
          </p>
        )}

        <div className="rounded-3xl bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(0,0,0,0.18)] ring-1 ring-black/5">
          {!link ? (
            <p className="text-sm text-neutral-500">Make a link above to start the chat.</p>
          ) : messages.length === 0 ? (
            <p className="text-sm text-neutral-500">
              No messages yet. Share the link and anything they send will appear here.
            </p>
          ) : (
            <ol className="space-y-4">
              {messages.map((message) => {
                if (message.from === "owner") {
                  return (
                    <li key={`owner-${message.id}`} className="flex justify-end">
                      <div className="max-w-[85%]">
                        <div className="rounded-2xl rounded-br-md bg-neutral-950 px-4 py-3 text-sm text-white">
                          <p className="whitespace-pre-wrap break-words leading-relaxed">{message.body}</p>
                        </div>
                        <p className="mt-1 text-right text-[11px] text-neutral-500">
                          You · <LocalTime iso={message.at} />
                        </p>
                      </div>
                    </li>
                  );
                }

                const aiDraft = message.aiDraft;
                return (
                  <li key={`client-${message.id}`} className="rounded-2xl bg-neutral-50 p-4 ring-1 ring-black/5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-neutral-950">{link.clientName}</p>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                              (message.status ?? "new") === "new"
                                ? "bg-sky-100 text-sky-700"
                                : "bg-neutral-100 text-neutral-500"
                            }`}
                          >
                            {(message.status ?? "new") === "new" ? "New" : "Done"}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-neutral-500">
                          <LocalTime iso={message.at} />
                        </p>
                        {message.archivedAt && !message.filesRemoved && (
                          <p className="mt-1 text-xs text-neutral-400">Copied to the Mac Studio</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setStatus(message)}
                        disabled={updatingId !== null}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-xs font-semibold text-neutral-800 ring-1 ring-black/5 transition hover:bg-neutral-100 disabled:opacity-60"
                      >
                        {updatingId === message.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        {(message.status ?? "new") === "new" ? "Mark done" : "Reopen"}
                      </button>
                    </div>

                    <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-neutral-800">
                      {message.body || <span className="text-neutral-400">No message.</span>}
                    </p>

                    <MessageFiles files={message.files} removed={message.filesRemoved} />

                    {(message.aiSummary || aiDraft) && (
                      <div className="mt-3 rounded-xl bg-violet-50 p-3 ring-1 ring-violet-100">
                        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-violet-700">
                          <Sparkles className="h-3.5 w-3.5" /> Qwen&rsquo;s note (only you see this)
                        </p>
                        {message.aiSummary && (
                          <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-violet-950">
                            {message.aiSummary}
                          </p>
                        )}
                        {aiDraft && (
                          <button
                            type="button"
                            onClick={() => fillReply(aiDraft)}
                            className="mt-2 inline-flex h-8 items-center rounded-full bg-violet-700 px-3.5 text-xs font-semibold text-white transition hover:bg-violet-800"
                          >
                            Use this reply
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          )}

          {link && (
            <form onSubmit={sendReply} className="mt-5 border-t border-black/5 pt-4">
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor="reply" className="text-sm font-semibold text-neutral-950">
                  Reply to {link.clientName}
                </label>
                <span className="text-xs tabular-nums text-neutral-400">
                  {reply.length.toLocaleString("en-US")} / {CLIENT_REPLY_MAX_BODY.toLocaleString("en-US")}
                </span>
              </div>
              <textarea
                id="reply"
                ref={replyRef}
                value={reply}
                onChange={(event) => setReply(event.target.value)}
                maxLength={CLIENT_REPLY_MAX_BODY}
                rows={3}
                placeholder="Write a reply…"
                className="mt-2 w-full resize-y rounded-2xl border border-neutral-200 bg-white px-4 py-3 text-sm text-neutral-950 outline-none transition placeholder:text-neutral-400 focus:border-neutral-400 focus:ring-4 focus:ring-neutral-950/5"
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-neutral-500">
                  They get an email about a new reply at most once every 10 minutes.
                </p>
                <button
                  type="submit"
                  disabled={sendingReply || !reply.trim()}
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-neutral-950 px-5 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {sendingReply ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  {sendingReply ? "Sending…" : "Send reply"}
                </button>
              </div>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}

function MessageFiles({ files, removed }: { files: ChatFileView[]; removed: boolean }) {
  if (files.length === 0) return null;

  if (removed) {
    return (
      <ul className="mt-4 space-y-2">
        {files.map((file, index) => (
          <li
            key={`${file.name}-${index}`}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 ring-1 ring-black/5"
          >
            <span className="min-w-0 truncate text-xs font-medium text-neutral-700">
              {file.name} <span className="font-normal text-neutral-400">· {formatSize(file.size)}</span>
            </span>
            <span className="shrink-0 text-xs text-neutral-500">Saved on the Mac Studio</span>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      {files.map((file, index) => (
        <div key={`${file.name}-${index}`} className="overflow-hidden rounded-xl bg-white ring-1 ring-black/5">
          {!file.url ? (
            <p className="p-4 text-xs text-neutral-500">This file is no longer available.</p>
          ) : file.type.startsWith("image/") ? (
            // eslint-disable-next-line @next/next/no-img-element -- short-lived signed storage URL
            <img src={file.url} alt={file.name} className="max-h-64 w-full object-cover" />
          ) : file.type.startsWith("video/") ? (
            <video src={file.url} controls playsInline preload="metadata" className="max-h-64 w-full bg-black" />
          ) : null}
          <div className="flex items-center justify-between gap-3 px-3 py-2">
            <span className="min-w-0 truncate text-xs font-medium text-neutral-700">
              {file.name} <span className="font-normal text-neutral-400">· {formatSize(file.size)}</span>
            </span>
            {file.url && (
              <a
                href={file.url}
                target="_blank"
                rel="noreferrer"
                className="shrink-0 text-xs font-semibold text-neutral-900 underline underline-offset-2"
              >
                Download
              </a>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
