"use client";

import { useState } from "react";
import { Briefcase, ChevronDown, ChevronUp } from "lucide-react";

export interface JobsTrayProps {
  onStart: () => void;
  disabled?: boolean;
  compact?: boolean;
}

export function JobsTray({ onStart, disabled = false, compact = false }: JobsTrayProps) {
  const [open, setOpen] = useState(false);

  return (
    <div
      className={
        compact && !open
          ? "relative z-10 shrink-0 px-3 pt-2"
          : "relative z-10 shrink-0 border-b border-white/[0.06] bg-[#09090c]/60 px-3 backdrop-blur-xl"
      }
    >
      <div className="mx-auto w-full max-w-3xl">
        {compact && !open ? (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="mx-auto flex min-h-11 items-center gap-2 rounded-full bg-cyan-400/[0.07] px-4 text-[13px] font-semibold text-cyan-200 ring-1 ring-cyan-400/20"
          >
            <Briefcase className="h-4 w-4 shrink-0" />
            <span>Jobs</span>
            <ChevronDown className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="flex min-h-11 w-full items-center justify-between gap-2 rounded-2xl bg-cyan-400/[0.06] px-3.5 py-1 text-left ring-1 ring-cyan-400/20"
          >
            <div className="flex items-center gap-2">
              <Briefcase className="h-4 w-4 shrink-0 text-cyan-300" />
              <span className="text-sm font-semibold text-white">Jobs</span>
            </div>
            <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-cyan-300">
              {open ? "Hide" : "See jobs"}
              {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </span>
          </button>
        )}

        {open && (
          <div className="pb-3 pt-1">
            <div className="rounded-2xl bg-white/[0.04] p-2.5 ring-1 ring-white/10">
              <div className="flex items-start justify-between gap-2 rounded-xl bg-white/[0.02] p-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white break-words">
                    rickshaw-ig-post
                  </p>
                  <p className="text-xs text-neutral-100">
                    This Friday&apos;s flyer: the Instagram post, then the Story.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={disabled}
                  aria-label="Start rickshaw-ig-post"
                  onClick={() => {
                    setOpen(false);
                    onStart();
                  }}
                  className="min-h-11 shrink-0 rounded-full bg-gradient-to-br from-indigo-500 to-cyan-500 px-4 text-sm font-semibold text-white disabled:opacity-35"
                >
                  Start
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
