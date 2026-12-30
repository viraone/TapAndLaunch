"use client";

import { useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { parseSheetZoom, sheetEmbedUrl, SHEET_ZOOMS, stepSheetZoom, DEFAULT_SHEET_ZOOM } from "@/lib/builder/sheet-link";

const CHANGE_EVENT = "builder-contacts-sheet-change";
const storageKey = (appId: string) => `builder:contacts-sheet:${appId}`;
const zoomKey = "builder:contacts-sheet-zoom";
function readZoom(): string | null { try { return window.localStorage.getItem(zoomKey); } catch { return null; } }
function writeZoom(percent: number) { try { window.localStorage.setItem(zoomKey, String(percent)); } catch { return; } window.dispatchEvent(new Event(CHANGE_EVENT)); }
function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => { window.removeEventListener(CHANGE_EVENT, onChange); window.removeEventListener("storage", onChange); };
}
function readLink(appId: string): string {
  try { return window.localStorage.getItem(storageKey(appId)) ?? ""; } catch { return ""; }
}
function writeLink(appId: string, link: string) {
  try {
    if (link) window.localStorage.setItem(storageKey(appId), link);
    else window.localStorage.removeItem(storageKey(appId));
  } catch { return; }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function ContactsSheetPanel({ appId, children }: { appId: string; children: ReactNode }) {
  const link = useSyncExternalStore(subscribe, () => readLink(appId), () => "");
  const [view, setView] = useState<"sheet" | "phone">("sheet");
  const [draft, setDraft] = useState("");
  const [error, setError] = useState(false);
  const embedUrl = sheetEmbedUrl(link);
  const zoom = parseSheetZoom(useSyncExternalStore(subscribe, readZoom, () => String(DEFAULT_SHEET_ZOOM)));
  const scale = zoom / 100;

  return (
    <div className="relative flex h-full w-full flex-col items-center gap-3">
      <div className="flex flex-wrap items-center justify-center gap-3">
        <div className="flex gap-1 rounded-full border border-border bg-card p-1">
          <button
            type="button"
            aria-pressed={view === "sheet"}
            onClick={() => setView("sheet")}
            className={`min-h-9 rounded-full px-4 text-sm font-medium ${view === "sheet" ? " bg-foreground text-background" : " text-muted-foreground"}`}
          >
            Google Sheet
          </button>
          <button
            type="button"
            aria-pressed={view === "phone"}
            onClick={() => setView("phone")}
            className={`min-h-9 rounded-full px-4 text-sm font-medium ${view === "phone" ? " bg-foreground text-background" : " text-muted-foreground"}`}
          >
            Phone
          </button>
        </div>
        {view === "sheet" && embedUrl !== null && (
          <div className="flex items-center gap-1 rounded-full border border-border bg-card p-1">
            <button type="button" aria-label="Zoom out" className="min-h-9 min-w-9 rounded-full text-base font-medium hover:bg-muted disabled:opacity-40" disabled={zoom === SHEET_ZOOMS[0]} onClick={() => writeZoom(stepSheetZoom(zoom, -1))}>−</button>
            <span className="min-w-12 text-center text-sm font-medium tabular-nums">{zoom}%</span>
            <button type="button" aria-label="Zoom in" className="min-h-9 min-w-9 rounded-full text-base font-medium hover:bg-muted disabled:opacity-40" disabled={zoom === SHEET_ZOOMS[SHEET_ZOOMS.length - 1]} onClick={() => writeZoom(stepSheetZoom(zoom, 1))}>+</button>
          </div>
        )}
      </div>

      {view === "phone" ? (
        children
      ) : embedUrl === null ? (
        <form
          className="mt-6 w-full max-w-xl rounded-2xl border border-border bg-card p-6"
          onSubmit={(e) => {
            e.preventDefault();
            if (!sheetEmbedUrl(draft)) { setError(true); return; }
            setError(false);
            writeLink(appId, draft.trim());
          }}
        >
          <p className="text-sm font-medium">Show your Google Sheet here</p>
          <p className="mt-1 text-sm text-muted-foreground">Paste the sheet&apos;s link. It is remembered in this browser only, and people using your app never see it.</p>
          <input
            type="url"
            aria-label="Google Sheet link"
            placeholder="https://docs.google.com/spreadsheets/d/..."
            className="mt-3 min-h-11 w-full rounded-md border border-border bg-background px-3 text-sm"
            value={draft}
            onChange={(e) => { setDraft(e.target.value); setError(false); }}
          />
          {error && (
            <p className="mt-2 text-sm text-red-500">That is not a Google Sheets link.</p>
          )}
          <button type="submit" className="mt-3 min-h-11 rounded-md bg-foreground px-4 text-sm font-medium text-background">Show sheet</button>
        </form>
      ) : (
        <>
          <div className="relative min-h-[26rem] w-full flex-1 overflow-hidden rounded-xl border border-border bg-white">
            <iframe
              src={embedUrl}
              title="Google Sheet"
              className="absolute left-0 top-0 origin-top-left border-0"
              style={{ width: `${100 / scale}%`, height: `${100 / scale}%`, transform: `scale(${scale})` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 text-sm">
            <a href={link} target="_blank" rel="noopener noreferrer" className="underline">Open in Google Sheets</a>
            <button type="button" className="text-muted-foreground underline" onClick={() => { setDraft(link); writeLink(appId, ""); }}>Change link</button>
          </div>
        </>
      )}
    </div>
  );
}

export function MaybeSheet({ show, appId, children }: { show: boolean; appId: string; children: ReactNode }) {
  return show ? <ContactsSheetPanel appId={appId}>{children}</ContactsSheetPanel> : <>{children}</>;
}
