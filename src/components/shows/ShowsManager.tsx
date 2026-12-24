"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { CalendarPlus, Eye, ListChecks, Plus, X } from "lucide-react";
import { ShowTile } from "./ShowTile";
import type { ShowCardTab } from "./ShowSummary";
import { EMPTY_FORM, ShowFormFields, formFromShow, toShowPayload, type ShowFormState } from "./ShowFormFields";
import { LiveCalendarPreview } from "./LiveCalendarPreview";
import type { ShowPerformerView, ShowView } from "@/lib/shows/types";

function sortShows(list: ShowView[]): ShowView[] {
  return [...list].sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
}

/**
 * Shared phone-first Shows & Comedians manager used by both the owner dashboard
 * (`/dashboard/apps/[appId]/events`) and a show manager's restricted login (`/shows/[appId]`).
 */
export function ShowsManager({
  appId,
  initialShows,
  previewUrl,
}: {
  appId: string;
  initialShows: ShowView[];
  previewUrl?: string | null;
}) {
  const [shows, setShows] = useState<ShowView[]>(() => sortShows(initialShows));
  const [filter, setFilter] = useState<"upcoming" | "past">("upcoming");
  const [adding, setAdding] = useState(initialShows.length === 0);
  const [addForm, setAddForm] = useState<ShowFormState>(EMPTY_FORM);
  const [expanded, setExpanded] = useState<{ id: string; tab: ShowCardTab } | null>(null);
  const [editForm, setEditForm] = useState<ShowFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [previewVersion, setPreviewVersion] = useState(0);
  const [mobilePane, setMobilePane] = useState<"editor" | "preview">("editor");
  const refreshPreview = () => setPreviewVersion((v) => v + 1);

  const [cutoffMs] = useState(() => Date.now() - 6 * 3600_000);
  const upcomingShows = useMemo(
    () => shows.filter((s) => new Date(s.startsAt).getTime() >= cutoffMs),
    [shows, cutoffMs]
  );
  const pastShows = useMemo(
    () => [...shows.filter((s) => new Date(s.startsAt).getTime() < cutoffMs)].reverse(),
    [shows, cutoffMs]
  );
  const visible = filter === "upcoming" ? upcomingShows : pastShows;

  function openShowTab(show: ShowView, tab: ShowCardTab | null) {
    if (tab === null) {
      setExpanded(null);
      return;
    }
    setAdding(false);
    setExpanded({ id: show.id, tab });
    if (expanded?.id !== show.id) {
      setEditForm(formFromShow(show));
    }
  }

  async function createShow(e: React.FormEvent) {
    e.preventDefault();
    if (!addForm.title.trim() || !addForm.startsAt) {
      toast.error("Enter a title and date/time.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/shows/${appId}/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(toShowPayload(addForm)),
      });
      const body = (await res.json().catch(() => null)) as { show?: ShowView; error?: string } | null;
      if (!res.ok || !body?.show) {
        toast.error(body?.error ?? "Couldn't add show.");
        return;
      }
      setShows((prev) => sortShows([...prev, body.show!]));
      refreshPreview();
      setAddForm(EMPTY_FORM);
      setAdding(false);
      setExpanded({ id: body.show.id, tab: "lineup" });
      setEditForm(formFromShow(body.show));
      toast.success("Show added — add comedians anytime");
    } finally {
      setSaving(false);
    }
  }

  async function saveShow(e: React.FormEvent, showId: string) {
    e.preventDefault();
    if (!editForm.title.trim() || !editForm.startsAt) {
      toast.error("Enter a title and date/time.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/shows/${appId}/events/${showId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(toShowPayload(editForm)),
      });
      const body = (await res.json().catch(() => null)) as { show?: ShowView; error?: string } | null;
      if (!res.ok || !body?.show) {
        toast.error(body?.error ?? "Couldn't save changes.");
        return;
      }
      setShows((prev) => sortShows(prev.map((s) => (s.id === body.show!.id ? body.show! : s))));
      refreshPreview();
      setExpanded(null);
      toast.success("Show updated");
    } finally {
      setSaving(false);
    }
  }

  async function deleteShow(show: ShowView) {
    if (!window.confirm(`Delete "${show.title}" and its lineup?`)) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/shows/${appId}/events/${show.id}`, { method: "DELETE" });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        toast.error(body?.error ?? "Couldn't delete show.");
        return;
      }
      setShows((prev) => prev.filter((s) => s.id !== show.id));
      refreshPreview();
      if (expanded?.id === show.id) setExpanded(null);
      toast.success("Show deleted");
    } finally {
      setSaving(false);
    }
  }

  function updatePerformers(showId: string, performers: ShowPerformerView[]) {
    setShows((prev) => prev.map((s) => (s.id === showId ? { ...s, performers } : s)));
    refreshPreview();
  }

  const editorContent = (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex rounded-full bg-slate-200/75 p-1 ring-1 ring-slate-200/80">
          <button
            type="button"
            onClick={() => setFilter("upcoming")}
            className={`min-h-11 rounded-full whitespace-nowrap px-3 sm:px-4 text-sm font-semibold transition ${
              filter === "upcoming" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Upcoming {upcomingShows.length}
          </button>
          <button
            type="button"
            onClick={() => setFilter("past")}
            className={`min-h-11 rounded-full whitespace-nowrap px-3 sm:px-4 text-sm font-semibold transition ${
              filter === "past" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Past {pastShows.length}
          </button>
        </div>

        {!adding && (
          <button
            type="button"
            onClick={() => {
              setExpanded(null);
              setAdding(true);
            }}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 text-sm font-semibold text-white shadow-md shadow-violet-500/20 transition hover:brightness-105"
          >
            <Plus className="h-4 w-4" /> Add show
          </button>
        )}
      </div>

      {adding && (
        <section className="rounded-3xl bg-white p-5 shadow-[0_6px_28px_-8px_rgba(124,58,237,0.16)] ring-1 ring-violet-200/80 sm:p-6">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Add a new show</h2>
              <p className="mt-1 text-sm text-slate-500">
                Start with a title and date — you can rename it or add the flyer and lineup later.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAdding(false)}
              aria-label="Close"
              className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <ShowFormFields
            appId={appId}
            prefix="new-show"
            form={addForm}
            onChange={setAddForm}
            onSubmit={createShow}
            onCancel={() => setAdding(false)}
            saving={saving}
            submitLabel="Create show"
            placeholderTitle="e.g. January show"
          />
        </section>
      )}

      {visible.length === 0 && !adding ? (
        <div className="rounded-3xl border-2 border-dashed border-slate-200 bg-white/80 px-6 py-10 text-center">
          <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-violet-100 to-fuchsia-100 text-violet-700">
            <CalendarPlus className="h-6 w-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">
            {filter === "upcoming" ? "No upcoming shows yet" : "No past shows yet"}
          </h3>
          {filter === "upcoming" && (
            <>
              <p className="mx-auto mt-1.5 max-w-sm text-sm text-slate-500">
                Add your next show in seconds — even just a quick placeholder you can rename later.
              </p>
              <button
                type="button"
                onClick={() => setAdding(true)}
                className="mt-4 inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 text-sm font-semibold text-white shadow-md shadow-violet-500/20 transition hover:brightness-105"
              >
                <Plus className="h-4 w-4" /> Add your first show
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((show, index) => (
            <ShowTile
              key={show.id}
              appId={appId}
              show={show}
              expandedTab={expanded?.id === show.id ? expanded.tab : null}
              editForm={editForm}
              saving={saving}
              onOpenTab={(tab) => openShowTab(show, tab)}
              onChangeForm={setEditForm}
              onSave={(e) => saveShow(e, show.id)}
              onDelete={() => deleteShow(show)}
              onPerformersChange={(next) => updatePerformers(show.id, next)}
              isNext={filter === "upcoming" && index === 0}
            />
          ))}
        </div>
      )}
    </div>
  );

  if (!previewUrl) {
    return editorContent;
  }

  return (
    <div className="space-y-4">
      <div className="flex lg:hidden">
        <div className="inline-flex w-full rounded-full bg-slate-200/75 p-1 ring-1 ring-slate-200/80">
          <button
            type="button"
            onClick={() => setMobilePane("editor")}
            className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold transition ${
              mobilePane === "editor"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <ListChecks className="h-4 w-4" /> Shows
          </button>
          <button
            type="button"
            onClick={() => setMobilePane("preview")}
            className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold transition ${
              mobilePane === "preview"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Eye className="h-4 w-4" /> Live preview
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.2fr)] lg:items-start">
        <div className={mobilePane === "preview" ? "hidden lg:block" : "block"}>
          {editorContent}
        </div>
        <div
          className={`${mobilePane === "editor" ? "hidden lg:block" : "block"} lg:sticky lg:top-24`}
        >
          <LiveCalendarPreview
            url={previewUrl}
            version={previewVersion}
            onRefresh={refreshPreview}
          />
        </div>
      </div>
    </div>
  );
}
