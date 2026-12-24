"use client";
import { filterComics, type ComicSuggestion } from "@/lib/shows/comic-directory";
export interface ComicSuggestListProps { comics: ComicSuggestion[]; query: string; onPick: (comic: ComicSuggestion) => void; }
export function ComicSuggestList({ comics, query, onPick }: ComicSuggestListProps) {
  const matches = filterComics(comics, query);
  if (matches.length === 0) return null;
  return (
    <ul aria-label="Comics who signed up" className="mt-1.5 overflow-hidden rounded-xl border border-violet-200 bg-white shadow-lg shadow-violet-500/10">
      {matches.map((c) => (
        <li key={c.instagram} className="border-b border-slate-100 last:border-b-0">
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(c)} className="flex min-h-11 w-full items-center justify-between gap-3 px-3.5 text-left transition hover:bg-violet-50 active:bg-violet-100">
            <span className="min-w-0 truncate text-[15px] font-semibold text-slate-900">{c.name}</span>
            <span className="shrink-0 text-sm font-medium text-violet-600">@{c.instagram}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
