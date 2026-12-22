"use client";

import { useState } from "react";
import { Loader2, Sparkles, Undo2 } from "lucide-react";
import type { PolishMode, PolishReplyBody } from "@/lib/client-requests/reply-polish";

export interface PolishChipsProps {
  appId: string;
  text: string;
  clientName: string;
  disabled?: boolean;
  onChange: (next: string) => void;
}

const MODES: { mode: PolishMode; label: string }[] = [
  { mode: "shorter", label: "Shorter" },
  { mode: "casual", label: "More casual" },
  { mode: "grammar", label: "Fix grammar" },
];

const CHIP =
  "min-h-11 inline-flex items-center gap-1 rounded-full bg-white/[0.08] px-3 text-xs font-medium text-white ring-1 ring-white/[0.16] hover:bg-white hover:text-neutral-950 active:scale-95 disabled:opacity-40";

/** Rewrites the draft in place with DeepSeek. Every rewrite can be undone, one step at a time. */
export function PolishChips({ appId, text, clientName, disabled, onChange }: PolishChipsProps) {
  const [busy, setBusy] = useState<PolishMode | null>(null);
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function polish(mode: PolishMode) {
    if (busy || !text.trim()) return;
    setBusy(mode);
    setError(null);
    try {
      const body: PolishReplyBody = { text, mode, clientName: clientName.slice(0, 80) };
      const res = await fetch(`/api/apps/${appId}/client-requests/polish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = (await res.json().catch(() => null)) as { text?: string; error?: string } | null;
      if (!res.ok || !result?.text) {
        setError(result?.error ?? "Couldn't rewrite that. Try again.");
        return;
      }
      setUndoStack((current) => [...current, text]);
      onChange(result.text);
    } catch {
      setError("Couldn't rewrite that. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  function undo() {
    const previous = undoStack[undoStack.length - 1];
    if (previous === undefined) return;
    setUndoStack((current) => current.slice(0, -1));
    onChange(previous);
  }

  return (
    <div className="mt-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {MODES.map(({ mode, label }) => (
          <button
            key={mode}
            type="button"
            onClick={() => void polish(mode)}
            disabled={disabled || busy !== null || !text.trim()}
            className={CHIP}
          >
            {busy === mode ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
            {label}
          </button>
        ))}
        {undoStack.length > 0 && (
          <button type="button" onClick={undo} disabled={disabled || busy !== null} className={CHIP}>
            <Undo2 className="h-3 w-3" />
            Undo
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-xs text-red-200">
          {error}
        </p>
      )}
    </div>
  );
}
