"use client";
import { useState } from "react";
import type { OpenMicSignupBlockConfig } from "@/types/database";
import { setTvBoard, useTvBoard } from "@/lib/openmic/tv-screen";
import { useOpenMicClient } from "./OpenMicSignupRuntime";

export function OpenMicTvControlRuntime({ config }: { config: OpenMicSignupBlockConfig }) {
  const client = useOpenMicClient(config);
  const { board, setBoard } = useTvBoard(client);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = async () => {
    if (!client || board === null) return;
    setSaving(true);
    setError(null);
    const next = !board;
    const message = await setTvBoard(client, next);
    if (message) setError(message);
    else setBoard(next);
    setSaving(false);
  };

  return <TvControlCard on={board === true} disabled={!client || board === null || saving} error={error} onToggle={() => void toggle()} />;
}

/** The card with the switch, pure so it can be rendered in a test. On = the TV shows the lineup board. */
export function TvControlCard({ on, disabled, error, onToggle }: { on: boolean; disabled?: boolean; error?: string | null; onToggle: () => void }) {
  return (
    <div className="px-4 py-3">
      <div className="flex items-center justify-between rounded-2xl border border-border bg-muted/40 px-4 py-4">
        <span className="text-xl font-bold">Flatscreen</span>
        <div className="flex items-center gap-2">
          <span className="text-base font-semibold">{on ? "Lineup" : "Flyer"}</span>
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label="Show the lineup on the flatscreen"
            disabled={disabled}
            onClick={onToggle}
            className="relative flex h-11 w-14 shrink-0 items-center disabled:opacity-40"
          >
            <span aria-hidden="true" className={`h-7 w-12 rounded-full transition ${on ? "bg-primary" : "bg-foreground/20"}`} />
            <span aria-hidden="true" className={`absolute left-0.5 h-6 w-6 rounded-full bg-background shadow transition ${on ? "translate-x-5" : "translate-x-0"}`} />
          </button>
        </div>
      </div>
      {error ? <p role="alert" className="mt-2 text-sm text-red-500">{error}</p> : null}
    </div>
  );
}
