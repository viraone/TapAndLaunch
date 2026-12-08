"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import type { ChangeAction, ChangeView } from "@/lib/client-requests/changes-types";

export function ChangeCard({
  appId,
  change,
  onChanged,
  onRefused,
}: {
  appId: string;
  change: ChangeView;
  onChanged: () => void | Promise<void>;
  onRefused: (requestId: string, message: string) => void;
}) {
  const [busy, setBusy] = useState<ChangeAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Signed URLs change on every poll, so keep the first one shown.
  const [shot, setShot] = useState(change.screenshotUrl);
  if (!shot && change.screenshotUrl) setShot(change.screenshotUrl);

  async function act(action: ChangeAction) {
    setBusy(action);
    setError(null);
    try {
      const res = await fetch(`/api/apps/${appId}/client-requests/changes/${change.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) {
        const message = (await res.json().catch(() => null))?.error ?? "Something went wrong. Try again.";
        setError(message);
        onRefused(change.requestId, message);
      }
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      await onChanged();
      setBusy(null);
    }
  }

  const screenshot = shot ? (
    <a href={shot} target="_blank" rel="noreferrer">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={shot}
        alt="Screenshot of the site"
        onError={() => setShot(change.screenshotUrl)}
        className="mt-2 max-h-96 w-auto rounded-xl ring-1 ring-white/10"
      />
    </a>
  ) : null;

  const newWords = (
    <div className="mt-1 whitespace-pre-wrap break-words text-[17px] font-semibold text-white">
      {change.edits.map((edit) => edit.after).join("\n")}
    </div>
  );

  if (change.status === "dismissed") {
    return <p className="mt-2 px-1 text-xs text-neutral-500">Suggestion not used.</p>;
  }

  if (change.status === "undone") {
    return <p className="mt-2 px-1 text-xs text-neutral-500">Undone. The old words are back. If your client already got “Done!”, send them a note.</p>;
  }

  return (
    <div className="mt-2 w-full max-w-[92%] rounded-2xl bg-neutral-900 p-3 ring-1 ring-white/15">
      {change.status === "proposed" && (
        <>
          <p className="text-[11px] font-semibold text-neutral-400">Suggested change · only you see this</p>
          <div className="mt-2 space-y-3">
            {change.edits.map((edit) => (
              <div key={edit.label}>
                <p className="text-xs text-neutral-400">{edit.label}</p>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="shrink-0 text-[11px] text-neutral-500">Before</span>
                  <span className="whitespace-pre-wrap break-words text-sm text-neutral-500 line-through">
                    {edit.before || "(nothing)"}
                  </span>
                </div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="shrink-0 text-[11px] text-neutral-500">After</span>
                  <span className="whitespace-pre-wrap break-words text-[17px] font-semibold text-white">
                    {edit.after}
                  </span>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => act("approve")}
              disabled={busy !== null}
              className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-emerald-500 font-bold text-neutral-950 disabled:opacity-60"
            >
              {busy === "approve" && <Loader2 className="h-4 w-4 animate-spin" />}
              Approve
            </button>
            <button
              type="button"
              onClick={() => act("dismiss")}
              disabled={busy !== null}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-white/10 px-5 font-semibold text-white disabled:opacity-60"
            >
              {busy === "dismiss" && <Loader2 className="h-4 w-4 animate-spin" />}
              Not this
            </button>
          </div>
          <p className="mt-2 text-xs text-neutral-500">Your client gets “Done!” after the site is checked.</p>
        </>
      )}

      {change.status === "needs_code" && (
        <>
          <p className="text-[11px] font-semibold text-neutral-400">More than a words change</p>
          <p className="mt-1 text-sm text-neutral-300">
            Approve can&apos;t do this one yet, so it&apos;s yours to handle.
          </p>
          <button
            type="button"
            onClick={() => act("dismiss")}
            disabled={busy !== null}
            className="mt-3 inline-flex h-12 items-center justify-center gap-2 rounded-full bg-white/10 px-5 font-semibold text-white disabled:opacity-60"
          >
            {busy === "dismiss" && <Loader2 className="h-4 w-4 animate-spin" />}
            Dismiss
          </button>
        </>
      )}

      {change.status === "applied" && (
        <>
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-neutral-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saved · checking the site…
          </p>
          {newWords}
          <button
            type="button"
            onClick={() => act("undo")}
            disabled={busy !== null}
            className="mt-3 inline-flex h-12 items-center justify-center gap-2 rounded-full bg-white/10 px-5 font-semibold text-white disabled:opacity-60"
          >
            {busy === "undo" && <Loader2 className="h-4 w-4 animate-spin" />}
            Undo
          </button>
        </>
      )}

      {change.status === "checked" && (
        <>
          <p className="text-[11px] font-semibold text-neutral-400">
            {change.preview ? "✅ Saved · not public yet (private preview)" : "✅ Live"}
          </p>
          {newWords}
          {screenshot}
          <button
            type="button"
            onClick={() => act("undo")}
            disabled={busy !== null}
            className="mt-3 inline-flex h-12 items-center justify-center gap-2 rounded-full bg-white/10 px-5 font-semibold text-white disabled:opacity-60"
          >
            {busy === "undo" && <Loader2 className="h-4 w-4 animate-spin" />}
            Undo
          </button>
        </>
      )}

      {change.status === "check_failed" && (
        <>
          <p className="text-[11px] font-semibold text-neutral-400">⚠️ Didn&apos;t update</p>
          <p className="mt-1 text-sm text-neutral-300">The new words aren&apos;t showing on the site.</p>
          {screenshot}
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => act("retry")}
              disabled={busy !== null}
              className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-emerald-500 font-bold text-neutral-950 disabled:opacity-60"
            >
              {busy === "retry" && <Loader2 className="h-4 w-4 animate-spin" />}
              Try again
            </button>
            <button
              type="button"
              onClick={() => act("undo")}
              disabled={busy !== null}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-white/10 px-5 font-semibold text-white disabled:opacity-60"
            >
              {busy === "undo" && <Loader2 className="h-4 w-4 animate-spin" />}
              Undo
            </button>
          </div>
        </>
      )}

      {error && <p className="mt-2 text-sm text-rose-300">{error}</p>}
    </div>
  );
}
