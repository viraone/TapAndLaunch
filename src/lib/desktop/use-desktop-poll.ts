"use client";

import { useEffect, useRef } from "react";
import type { OwnerAiDesktopJobView, OwnerAiMessageView } from "@/lib/client-requests/deepseek-types";

export function useDesktopPoll(
  appId: string,
  pending: boolean,
  onUpdate: (data: { messages: OwnerAiMessageView[]; desktopPending: boolean; desktopJobs: OwnerAiDesktopJobView[] }) => void
): void {
  const onUpdateRef = useRef(onUpdate);

  useEffect(() => {
    onUpdateRef.current = onUpdate;
  });

  useEffect(() => {
    if (!pending) return;

    let cancelled = false;
    let inFlight = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    async function poll() {
      if (inFlight) {
        schedule();
        return;
      }
      inFlight = true;
      try {
        const res = await fetch(`/api/apps/${appId}/client-requests/deepseek`, {
          cache: "no-store",
        });
        if (cancelled) return;
        if (!res.ok) {
          schedule();
          return;
        }
        const body = (await res.json().catch(() => null)) as {
          messages?: OwnerAiMessageView[];
          desktopPending?: boolean;
          desktopJobs?: OwnerAiDesktopJobView[];
        } | null;
        if (cancelled) return;
        if (!body || !Array.isArray(body.messages)) {
          schedule();
          return;
        }
        onUpdateRef.current({
          messages: body.messages,
          desktopPending: Boolean(body.desktopPending),
          desktopJobs: body.desktopJobs ?? [],
        });
        if (!cancelled) schedule();
      } catch {
        if (!cancelled) schedule();
      } finally {
        inFlight = false;
      }
    }

    function schedule() {
      if (cancelled) return;
      timer = setTimeout(poll, 4000);
    }

    poll();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [appId, pending]);
}
