"use client";

import { useState } from "react";
import Link from "next/link";
import { Link2, Loader2, MessageSquare, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { CopyButton } from "@/components/dashboard/CopyButton";
import { LocalTime } from "@/components/dashboard/LocalTime";

export interface ClientRequestLinkView {
  id: string;
  clientName: string;
  clientEmail: string | null;
  createdAt: string;
  url: string;
}

export interface ClientRequestFileView {
  path: string;
  name: string;
  type: string;
  size: number;
  /** A short-lived signed URL; null when the object could not be signed. */
  url: string | null;
}

export interface ClientRequestView {
  id: string;
  clientName: string;
  createdAt: string;
  submittedAt: string | null;
  message: string;
  status: "new" | "done";
  files: ClientRequestFileView[];
  /** When the Mac Studio confirmed its copy, or null. */
  archivedAt: string | null;
  /** When the archived copy's files were removed from Supabase, or null. */
  filesRemovedAt: string | null;
}

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    const mb = bytes / (1024 * 1024);
    return `${mb >= 10 ? mb.toFixed(0) : mb.toFixed(1)} MB`;
  }
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export function RequestsManager({
  appId,
  appName,
  initialLink,
  initialRequests,
}: {
  appId: string;
  appName: string;
  initialLink: ClientRequestLinkView | null;
  initialRequests: ClientRequestView[];
}) {
  const [link, setLink] = useState(initialLink);
  const [requests, setRequests] = useState(initialRequests);
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [creating, setCreating] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const newCount = requests.filter((request) => request.status === "new").length;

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
    } catch {
      setCreateError("Couldn't make the link. Check your connection and try again.");
    } finally {
      setCreating(false);
    }
  }

  async function replaceLink() {
    if (replacing) return;
    if (!window.confirm("Replace the link? The old link stops working right away.")) return;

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
      toast.success("Link replaced");
    } catch {
      setActionError("Couldn't replace the link. Check your connection and try again.");
    } finally {
      setReplacing(false);
    }
  }

  async function setStatus(request: ClientRequestView, status: "new" | "done") {
    if (updatingId) return;
    setUpdatingId(request.id);
    setActionError(null);
    try {
      const res = await fetch(`/api/apps/${appId}/client-requests/${request.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setActionError(body?.error ?? "Couldn't update that request. Try again.");
        return;
      }
      setRequests((current) => current.map((row) => (row.id === request.id ? { ...row, status } : row)));
      toast.success(status === "done" ? "Marked done" : "Reopened");
    } catch {
      setActionError("Couldn't update that request. Check your connection and try again.");
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 p-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">{appName} — client requests</h1>
          <p className="mt-1 text-sm text-neutral-500">Photos, videos and notes your client sends through their private link.</p>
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
              {link.clientEmail ? ` (${link.clientEmail})` : ""}. Anyone with this link can send you a request.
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
            <p className="text-xs text-neutral-500">You&rsquo;ll get an email when they send something.</p>
          </div>
        ) : (
          <form onSubmit={createLink} className="mt-4 space-y-4">
            <p className="text-sm text-neutral-600">
              Make a private link for one client. They can send photos, videos or a note, and you&rsquo;ll get an email each time.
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
            <MessageSquare className="h-5 w-5 text-neutral-500" /> Requests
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

        {requests.length === 0 ? (
          <p className="rounded-2xl bg-white p-6 text-sm text-neutral-500 ring-1 ring-black/5">
            No requests yet. Share the link and anything they send will appear here.
          </p>
        ) : (
          <ul className="space-y-3">
            {requests.map((request) => (
              <li key={request.id} className="rounded-2xl bg-white p-5 ring-1 ring-black/5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-neutral-950">{request.clientName}</p>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                          request.status === "new" ? "bg-sky-100 text-sky-700" : "bg-neutral-100 text-neutral-500"
                        }`}
                      >
                        {request.status === "new" ? "New" : "Done"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-neutral-500">
                      <LocalTime iso={request.submittedAt ?? request.createdAt} />
                    </p>
                    {request.archivedAt && !request.filesRemovedAt && (
                      <p className="mt-1 text-xs text-neutral-400">Copied to the Mac Studio</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setStatus(request, request.status === "new" ? "done" : "new")}
                    disabled={updatingId !== null}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-neutral-100 px-4 text-xs font-semibold text-neutral-800 transition hover:bg-neutral-200 disabled:opacity-60"
                  >
                    {updatingId === request.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {request.status === "new" ? "Mark done" : "Reopen"}
                  </button>
                </div>

                <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-neutral-800">
                  {request.message || <span className="text-neutral-400">No message.</span>}
                </p>

                {request.files.length > 0 &&
                  (request.filesRemovedAt ? (
                    <ul className="mt-4 space-y-2">
                      {request.files.map((file) => (
                        <li
                          key={file.path}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-neutral-50 px-3 py-2 ring-1 ring-black/5"
                        >
                          <span className="min-w-0 truncate text-xs font-medium text-neutral-700">
                            {file.name} <span className="font-normal text-neutral-400">· {formatSize(file.size)}</span>
                          </span>
                          <span className="shrink-0 text-xs text-neutral-500">Saved on the Mac Studio</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      {request.files.map((file) => (
                        <div key={file.path} className="overflow-hidden rounded-xl bg-neutral-50 ring-1 ring-black/5">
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
                  ))}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
