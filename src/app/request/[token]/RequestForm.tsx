"use client";

import { useMemo, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { CheckCircle2, ImagePlus, Loader2, Send, X } from "lucide-react";
import {
  CLIENT_REQUEST_BUCKET,
  CLIENT_REQUEST_MAX_FILES,
  CLIENT_REQUEST_MAX_FILE_BYTES,
  CLIENT_REQUEST_MAX_MESSAGE,
} from "@/lib/client-requests/config";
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

const ACCEPT = "image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,video/mp4,video/quicktime,video/webm";

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    const mb = bytes / (1024 * 1024);
    return `${mb >= 10 ? mb.toFixed(0) : mb.toFixed(1)} MB`;
  }
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

/** The public, phone-first form behind a private link. No sign-in, no site editing: it sends one message and files. */
export function RequestForm({ token, appName }: { token: string; appName: string }) {
  const [message, setMessage] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const supabase = useMemo(
    () =>
      createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
        { auth: { persistSession: false, autoRefreshToken: false } }
      ),
    []
  );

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

  function resetForAnother() {
    setMessage("");
    setFiles([]);
    setError(null);
    setProgress(null);
    setSent(false);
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
      setSent(true);
    } catch {
      setError("Couldn't send that. Check your connection and try again.");
    } finally {
      setSending(false);
      setProgress(null);
    }
  }

  if (sent) {
    return (
      <main className="flex min-h-dvh flex-col bg-neutral-100 px-4 py-10 sm:justify-center">
        <div className="mx-auto w-full max-w-lg rounded-3xl bg-white p-8 text-center shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(0,0,0,0.18)] ring-1 ring-black/5">
          <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-500" />
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-neutral-950">Sent — thank you.</h1>
          <p className="mt-2 text-sm text-neutral-600">Your web person has your update.</p>
          <button
            type="button"
            onClick={resetForAnother}
            className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-neutral-950 px-5 text-sm font-semibold text-white transition hover:bg-neutral-800"
          >
            Send another
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-dvh bg-neutral-100 px-4 py-8 sm:py-12">
      <div className="mx-auto w-full max-w-lg">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500">{appName}</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-neutral-950">Send an update to your web person</h1>
        <p className="mt-2 text-sm leading-relaxed text-neutral-600">
          Photos, videos or a note — whatever you&rsquo;d like changed. They&rsquo;ll get it by email.
        </p>

        <form onSubmit={send} className="mt-6 space-y-6 rounded-3xl bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(0,0,0,0.18)] ring-1 ring-black/5 sm:p-6">
          <div>
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor="message" className="text-sm font-semibold text-neutral-950">
                Your message
              </label>
              <span className="text-xs tabular-nums text-neutral-400">
                {message.length.toLocaleString("en-US")} / {CLIENT_REQUEST_MAX_MESSAGE.toLocaleString("en-US")}
              </span>
            </div>
            <textarea
              id="message"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              maxLength={CLIENT_REQUEST_MAX_MESSAGE}
              rows={6}
              placeholder="Tell them what you'd like changed or added…"
              className="mt-2 w-full resize-y rounded-2xl border border-neutral-200 bg-white px-4 py-3 text-base text-neutral-950 outline-none transition placeholder:text-neutral-400 focus:border-neutral-400 focus:ring-4 focus:ring-neutral-950/5"
            />
          </div>

          <div>
            <p className="text-sm font-semibold text-neutral-950">Photos or videos</p>
            <p className="mt-0.5 text-xs text-neutral-500">
              Up to {CLIENT_REQUEST_MAX_FILES} files, 50 MB each.
            </p>
            <input
              ref={inputRef}
              id="files"
              type="file"
              multiple
              accept={ACCEPT}
              onChange={pickFiles}
              className="sr-only"
            />
            <label
              htmlFor="files"
              className="mt-2 flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-neutral-300 bg-neutral-50 px-4 text-sm font-semibold text-neutral-700 transition hover:border-neutral-400 hover:bg-neutral-100"
            >
              <ImagePlus className="h-5 w-5 text-neutral-500" /> Choose photos or videos
            </label>

            {files.length > 0 && (
              <ul className="mt-3 space-y-2">
                {files.map((file, index) => (
                  <li key={`${file.name}-${file.size}-${index}`} className="flex items-center gap-3 rounded-xl bg-neutral-50 px-3 py-2 ring-1 ring-black/5">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-neutral-900">{file.name}</span>
                      <span className="block text-xs text-neutral-500">{formatSize(file.size)}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => removeFile(index)}
                      aria-label={`Remove ${file.name}`}
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-neutral-500 transition hover:bg-neutral-200 hover:text-neutral-900"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {error && (
            <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700 ring-1 ring-red-100">
              {error}
            </p>
          )}
          {progress && !error && (
            <p role="status" className="flex items-center gap-2 text-sm text-neutral-600">
              <Loader2 className="h-4 w-4 animate-spin" /> {progress}
            </p>
          )}

          <button
            type="submit"
            disabled={sending}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-neutral-950 px-5 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {sending ? "Sending…" : "Send"}
          </button>
          <p className="text-center text-xs text-neutral-400">Only your web person can see this.</p>
        </form>
      </div>
    </main>
  );
}
