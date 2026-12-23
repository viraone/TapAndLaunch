"use client";

import { useSyncExternalStore } from "react";
import { chatDayLabel, chatTimeLabel, startsNewDay } from "@/lib/client-requests/chat-dates";

const noopSubscribe = () => () => {};

export function ChatTime({ iso }: { iso: string }) {
  const text = useSyncExternalStore(
    noopSubscribe,
    () => chatTimeLabel(iso),
    () => ""
  );
  return <time dateTime={iso}>{text}</time>;
}

export function ChatDaySeparator({ iso, previousIso }: { iso: string; previousIso: string | null }) {
  const show = useSyncExternalStore(
    noopSubscribe,
    () => startsNewDay(iso, previousIso),
    () => false
  );
  if (!show) return null;
  return (
    <div className="my-3 flex justify-center self-stretch">
      <span className="rounded-full bg-white/[0.07] px-3 py-1 text-[11px] font-medium text-neutral-300">
        {chatDayLabel(iso)}
      </span>
    </div>
  );
}
