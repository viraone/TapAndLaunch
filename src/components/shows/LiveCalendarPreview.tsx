"use client";

import { useState } from "react";
import { ExternalLink, RefreshCw } from "lucide-react";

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
    <div className="flex flex-col overflow-hidden rounded-3xl bg-white shadow-[0_8px_32px_-8px_rgba(15,23,42,0.12)] ring-1 ring-slate-200/80">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 bg-slate-50/90 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500 ring-2 ring-emerald-200" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-800">Live site preview</p>
            <p className="truncate text-[11px] text-slate-500">{displayUrl}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            aria-label="Refresh preview"
            title="Refresh preview"
            onClick={onRefresh}
            className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:border-violet-300 hover:text-violet-700"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin text-violet-600" : ""}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open live calendar"
            title="Open live calendar"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:border-violet-300 hover:text-violet-700"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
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
      <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-2 text-[11px] text-slate-500">
        Refreshes automatically when you save a show or update the lineup.
      </div>
    </div>
  );
}
