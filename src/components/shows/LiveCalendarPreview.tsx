"use client";

import { useState } from "react";
import { ExternalLink, Lock, RefreshCw } from "lucide-react";

export interface LiveCalendarPreviewProps {
  url: string;
  version: number;
  onRefresh: () => void;
}

export function LiveCalendarPreview({ url, version, onRefresh }: LiveCalendarPreviewProps) {
  const [loading, setLoading] = useState(true);
  const [loadedVersion, setLoadedVersion] = useState(version);

  const isLoading = loading || version !== loadedVersion;

  const sep = url.includes("?") ? "&" : "?";
  const iframeSrc = `${url}${sep}_preview=${version}`;
  const displayUrl = url.replace(/^https?:\/\//, "");

  return (
    <div className="flex flex-col overflow-hidden rounded-3xl bg-neutral-950 shadow-[0_18px_50px_-14px_rgba(15,23,42,0.35)] ring-1 ring-slate-900/20">
      <div className="border-b border-white/10 bg-gradient-to-b from-slate-900 via-slate-900 to-neutral-950 px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="hidden sm:flex shrink-0 items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
              <span className="h-2.5 w-2.5 rounded-full bg-amber-300/80" />
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300 ring-1 ring-emerald-400/30">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
              </span>
              Live
            </span>
            <span className="truncate text-xs font-semibold text-white sm:text-sm">Current live website</span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              aria-label="Refresh preview"
              title="Refresh preview"
              onClick={onRefresh}
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full bg-white/10 px-3.5 text-xs font-semibold text-white ring-1 ring-white/15 transition hover:bg-white/20"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin text-fuchsia-300" : "text-slate-200"}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open live calendar"
              title="Open live calendar"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full bg-white/10 text-slate-200 ring-1 ring-white/15 transition hover:bg-white/20 hover:text-white"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
        <div className="mt-2.5 flex items-center gap-2 rounded-xl bg-white/[0.06] px-3 py-2 ring-1 ring-white/10">
          <Lock className="h-3 w-3 shrink-0 text-emerald-400/90" />
          <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-slate-200 sm:text-xs">{displayUrl}</span>
          <span className="hidden shrink-0 text-[11px] text-slate-400 sm:inline">What visitors see now</span>
        </div>
      </div>
      <div className="relative h-[calc(100vh-11rem)] min-h-[560px] max-h-[820px] w-full bg-neutral-950">
        {isLoading && (
          <div className="pointer-events-none absolute top-3 left-1/2 z-10 -translate-x-1/2 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200/80">
            <RefreshCw className="h-3 w-3 animate-spin text-violet-600" />
            Refreshing preview…
          </div>
        )}
        <iframe
          key={iframeSrc}
          src={iframeSrc}
          title="Live calendar preview"
          onLoad={() => {
            setLoading(false);
            setLoadedVersion(version);
          }}
          className="h-full w-full border-0"
        />
      </div>
      <div className="border-t border-white/10 bg-neutral-950 px-4 py-2.5 text-[11px] text-slate-400">
        Updates automatically after you save a show or lineup change.
      </div>
    </div>
  );
}
