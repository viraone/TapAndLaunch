"use client";
import { useState } from "react";

export function OpenMicTvControlRuntime() {
  const [on, setOn] = useState(false);
  return (
    <div className="px-4 py-3">
      <div className="flex items-center justify-between rounded-2xl border border-border bg-muted/40 px-4 py-4">
        <span className="text-xl font-bold">Flatscreen</span>
        <div className="flex items-center gap-2">
          <span className="text-base font-semibold">{on ? "On" : "Off"}</span>
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label="Flatscreen"
            onClick={() => setOn((value) => !value)}
            className="relative flex h-11 w-14 shrink-0 items-center"
          >
            <span aria-hidden="true" className={`h-7 w-12 rounded-full transition ${on ? "bg-primary" : "bg-foreground/20"}`} />
            <span aria-hidden="true" className={`absolute left-0.5 h-6 w-6 rounded-full bg-background shadow transition ${on ? "translate-x-5" : "translate-x-0"}`} />
          </button>
        </div>
      </div>
    </div>
  );
}
