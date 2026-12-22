"use client";

import { useCallback, useEffect, useState } from "react";
import { Clock, Loader2 } from "lucide-react";
import { formatScheduledTime } from "@/lib/client-requests/reply-polish";
import type { ScheduledReplyView } from "@/lib/client-requests/scheduled-types";

export interface ScheduledRepliesNoteProps {
  appId: string;
  clientFirstName: string;
  /** Bump this to reload the list right away (after a new reply was scheduled). */
  refreshKey: number;
}

/** Replies that are saved but not sent yet, so a message set for later is never invisible. Hidden when there are none. */
export function ScheduledRepliesNote({ appId, clientFirstName, refreshKey }: ScheduledRepliesNoteProps) {
  const [items, setItems] = useState<ScheduledReplyView[]>([]);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/apps/${appId}/client-requests/replies/scheduled`, { cache: "no-store" });
      const result = (await res.json().catch(() => null)) as { scheduled?: ScheduledReplyView[] } | null;
      if (res.ok && result?.scheduled) setItems(result.scheduled);
    } catch {
      // Keep the last list; the next tick tries again.
    }
  }, [appId]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (cancelled) return;
      await load();
    };
    void run();
    const timer = window.setInterval(() => void run(), 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [load, refreshKey]);

  async function cancel(id: string) {
    if (cancellingId) return;
    setCancellingId(id);
    setError(null);
    try {
      const res = await fetch(`/api/apps/${appId}/client-requests/replies/scheduled/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const result = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) setError(result?.error ?? "Couldn't cancel that. Try again.");
      await load();
    } catch {
      setError("Couldn't cancel that. Check your connection and try again.");
    } finally {
      setCancellingId(null);
    }
  }

  if (items.length === 0) return null;

  return (
    <section aria-label="Scheduled replies" className="rounded-2xl bg-fuchsia-500/10 p-3 ring-1 ring-fuchsia-400/30">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-fuchsia-100">
        <Clock className="h-3.5 w-3.5" />
        Scheduled for {clientFirstName} · not sent yet
      </div>
      <ul className="mt-2 space-y-2">
        {items.map((item) => (
          <li key={item.id} className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-white">{formatScheduledTime(item.scheduledFor)}</div>
              <div className="truncate text-sm text-neutral-100">
                {item.body || "Attachment only"}
                {item.fileCount > 0 ? ` · ${item.fileCount} file${item.fileCount === 1 ? "" : "s"}` : ""}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void cancel(item.id)}
              disabled={cancellingId !== null}
              aria-label={`Cancel the reply scheduled for ${formatScheduledTime(item.scheduledFor)}`}
              className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-white/[0.08] px-3 text-xs font-medium text-white ring-1 ring-white/[0.16] hover:bg-white hover:text-neutral-950 disabled:opacity-40"
            >
              {cancellingId === item.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Cancel"}
            </button>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="mt-2 text-xs text-red-200">
          {error}
        </p>
      )}
    </section>
  );
}
