"use client";

import { useState } from "react";
import { Check, ChevronDown, ChevronUp, Circle, ListTodo, Plus, Sparkles, Trash2 } from "lucide-react";
import type { OpenItemView } from "@/lib/client-requests/open-items";
import { OPEN_ITEM_TITLE_MAX } from "@/lib/client-requests/open-items";

export interface OpenItemsTrayProps {
  items: OpenItemView[];
  loading: boolean;
  error: string | null;
  onAdd: (title: string) => Promise<boolean>;
  onToggle: (item: OpenItemView) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onAskDeepSeekScan: () => void;
  compact?: boolean;
}

export function OpenItemsTray({
  items,
  loading,
  error,
  onAdd,
  onToggle,
  onDelete,
  onAskDeepSeekScan,
  compact = false,
}: OpenItemsTrayProps) {
  const [open, setOpen] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [draft, setDraft] = useState("");
  const [adding, setAdding] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const openList = items.filter((item) => item.status === "open");
  const doneList = items.filter((item) => item.status === "done");

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = draft.trim();
    if (!title) return;
    setAdding(true);
    const ok = await onAdd(title);
    if (ok) setDraft("");
    setAdding(false);
  };

  const handleToggle = async (item: OpenItemView) => {
    setBusyId(item.id);
    await onToggle(item);
    setBusyId(null);
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    await onDelete(id);
    setBusyId(null);
  };

  return (
    <div className={compact && !open ? "relative z-10 shrink-0 px-3 pt-2" : "relative z-10 shrink-0 border-b border-white/[0.06] bg-[#09090c]/60 px-3 backdrop-blur-xl"}>
      <div className="mx-auto w-full max-w-3xl">
        {compact && !open ? (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="mx-auto flex min-h-11 items-center gap-2 rounded-full bg-cyan-400/[0.07] px-4 text-[13px] font-semibold text-cyan-200 ring-1 ring-cyan-400/20"
          >
            <ListTodo className="h-4 w-4 shrink-0" />
            <span>
              {openList.length === 0
                ? "To-do list"
                : openList.length === 1
                  ? "1 thing to do"
                  : `${openList.length} things to do`}
            </span>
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
              <ListTodo className="h-4 w-4 shrink-0 text-cyan-300" />
              <span className="text-sm font-semibold text-white">
                {openList.length === 0
                  ? "To-do list"
                  : openList.length === 1
                    ? "1 thing to do"
                    : `${openList.length} things to do`}
              </span>
            </div>
            <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-cyan-300">
              {open ? "Hide" : "See list"}
              {open ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </span>
          </button>
        )}

        {open && (
          <div className="pb-3 pt-1">
            <div className="rounded-2xl bg-white/[0.04] p-2.5 ring-1 ring-white/10">
              {error && (
                <p role="alert" className="mb-2 rounded-xl bg-red-500/10 px-3 py-2 text-xs text-red-300">
                  {error}
                </p>
              )}
              {loading && items.length === 0 && (
                <p className="px-2 py-2 text-xs text-neutral-100">Loading open items…</p>
              )}
              {!loading && openList.length === 0 && (
                <p className="px-2 py-2 text-xs text-neutral-100">
                  Nothing open right now. Add one below or let AI scan the chat.
                </p>
              )}
              {openList.length > 0 && (
                <ul className="max-h-[32vh] overflow-y-auto pr-0.5 space-y-1">
                  {openList.map((item) => (
                    <li key={item.id} className="flex items-start gap-2 rounded-xl bg-white/[0.02] p-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggle(item)}
                        disabled={busyId === item.id}
                        aria-label="Mark done"
                        className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-lg text-neutral-200 hover:text-cyan-300"
                      >
                        <Circle className="h-4 w-4" />
                      </button>
                      <div className="min-w-0 flex-1 py-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-sm text-white break-words">{item.title}</p>
                          {item.source === "deepseek" && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-cyan-200">
                              AI
                            </span>
                          )}
                        </div>
                        {item.note && <p className="text-xs text-neutral-100">{item.note}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        disabled={busyId === item.id}
                        aria-label={`Remove ${item.title}`}
                        className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-lg text-neutral-200 hover:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <form onSubmit={handleAdd} className="mt-2 flex items-center gap-1.5">
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  maxLength={OPEN_ITEM_TITLE_MAX}
                  placeholder="Add an open item…"
                  aria-label="New open item"
                  className="min-h-11 min-w-0 flex-1 rounded-full bg-black/40 px-3.5 text-sm text-white outline-none ring-1 ring-white/10 placeholder:text-neutral-200 focus:ring-indigo-400/60"
                />
                <button
                  type="submit"
                  disabled={adding || !draft.trim()}
                  aria-label="Add open item"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-500 to-cyan-500 text-white disabled:opacity-35"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </form>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onAskDeepSeekScan();
                  }}
                  className="flex min-h-11 items-center gap-1.5 rounded-full bg-indigo-500/10 px-3 text-xs font-medium text-cyan-200 ring-1 ring-indigo-400/20 hover:bg-indigo-500/20"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Find to-dos with AI
                </button>
                {doneList.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowDone((v) => !v)}
                    className="min-h-11 rounded-full bg-white/5 px-3 text-xs text-white hover:bg-white/10"
                  >
                    Completed ({doneList.length})
                  </button>
                )}
              </div>
              {showDone && doneList.length > 0 && (
                <ul className="mt-2 max-h-[20vh] overflow-y-auto space-y-1">
                  {doneList.map((item) => (
                    <li key={item.id} className="flex items-start gap-2 rounded-xl bg-white/[0.02] p-1.5 opacity-60">
                      <button
                        type="button"
                        onClick={() => handleToggle(item)}
                        disabled={busyId === item.id}
                        aria-label="Reopen"
                        className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-lg text-neutral-200 hover:text-cyan-300"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                      <div className="min-w-0 flex-1 py-1">
                        <p className="text-sm text-neutral-200 line-through break-words">{item.title}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        disabled={busyId === item.id}
                        aria-label={`Remove ${item.title}`}
                        className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-lg text-neutral-200 hover:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
