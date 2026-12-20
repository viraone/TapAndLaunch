"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { CalendarDays, ChevronDown, ChevronUp, Plus, Trash2, Users } from "lucide-react";
import type { ShowPerformerView, ShowView } from "@/lib/shows/types";
import type { CreateShowBody, UpdateShowBody } from "@/lib/shows/validation";
import { ImageUploadControl } from "./ImageUploadControl";
import { PerformerEditor } from "./PerformerEditor";

interface ShowFormState {
  title: string;
  startsAt: string;
  endsAt: string;
  location: string;
  capacity: string;
  ticketUrl: string;
  description: string;
  imageUrl: string;
}

const EMPTY_FORM: ShowFormState = {
  title: "",
  startsAt: "",
  endsAt: "",
  location: "",
  capacity: "",
  ticketUrl: "",
  description: "",
  imageUrl: "",
};

function toDatetimeLocal(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formFromShow(show: ShowView): ShowFormState {
  return {
    title: show.title,
    startsAt: toDatetimeLocal(show.startsAt),
    endsAt: toDatetimeLocal(show.endsAt),
    location: show.location ?? "",
    capacity: show.capacity !== null ? String(show.capacity) : "",
    ticketUrl: show.ticketUrl ?? "",
    description: show.description ?? "",
    imageUrl: show.imageUrl ?? "",
  };
}

function formatShowDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
}

function sortShows(list: ShowView[]): ShowView[] {
  return [...list].sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
}

function toPayload(form: ShowFormState): CreateShowBody & UpdateShowBody {
  const parsedCapacity = form.capacity.trim() ? Number(form.capacity) : null;
  return {
    title: form.title.trim(),
    starts_at: new Date(form.startsAt).toISOString(),
    ends_at: form.endsAt ? new Date(form.endsAt).toISOString() : null,
    location: form.location.trim() || null,
    capacity: parsedCapacity !== null && Number.isFinite(parsedCapacity) ? Math.trunc(parsedCapacity) : null,
    ticket_url: form.ticketUrl.trim() || null,
    description: form.description.trim() || null,
    image_url: form.imageUrl.trim() || null,
  };
}

function ShowFormFields({
  appId,
  prefix,
  form,
  onChange,
  onSubmit,
  onCancel,
  saving,
  submitLabel,
  placeholderTitle,
}: {
  appId: string;
  prefix: string;
  form: ShowFormState;
  onChange: (next: ShowFormState) => void;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
  saving: boolean;
  submitLabel: string;
  placeholderTitle?: string;
}) {
  return (
    <form onSubmit={onSubmit} className="space-y-3.5">
      <div>
        <label htmlFor={`${prefix}-title`} className="mb-1 block text-xs font-medium text-neutral-600">
          Show title
        </label>
        <input
          id={`${prefix}-title`}
          required
          value={form.title}
          onChange={(e) => onChange({ ...form, title: e.target.value })}
          placeholder={placeholderTitle ?? "Show title"}
          className="min-h-11 w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-base text-neutral-950 outline-none focus:border-neutral-950"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`${prefix}-starts`} className="mb-1 block text-xs font-medium text-neutral-600">
            Starts
          </label>
          <input
            id={`${prefix}-starts`}
            type="datetime-local"
            required
            value={form.startsAt}
            onChange={(e) => onChange({ ...form, startsAt: e.target.value })}
            className="min-h-11 w-full rounded-xl border border-neutral-300 bg-white px-3 text-base text-neutral-950 outline-none focus:border-neutral-950"
          />
        </div>
        <div>
          <label htmlFor={`${prefix}-ends`} className="mb-1 block text-xs font-medium text-neutral-600">
            Ends (optional)
          </label>
          <input
            id={`${prefix}-ends`}
            type="datetime-local"
            value={form.endsAt}
            onChange={(e) => onChange({ ...form, endsAt: e.target.value })}
            className="min-h-11 w-full rounded-xl border border-neutral-300 bg-white px-3 text-base text-neutral-950 outline-none focus:border-neutral-950"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`${prefix}-location`} className="mb-1 block text-xs font-medium text-neutral-600">
            Location (optional)
          </label>
          <input
            id={`${prefix}-location`}
            value={form.location}
            onChange={(e) => onChange({ ...form, location: e.target.value })}
            placeholder="e.g. Rickshaw Restaurant & Lounge"
            className="min-h-11 w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-base text-neutral-950 outline-none focus:border-neutral-950"
          />
        </div>
        <div>
          <label htmlFor={`${prefix}-capacity`} className="mb-1 block text-xs font-medium text-neutral-600">
            Capacity (optional)
          </label>
          <input
            id={`${prefix}-capacity`}
            type="number"
            min="1"
            value={form.capacity}
            onChange={(e) => onChange({ ...form, capacity: e.target.value })}
            placeholder="Leave blank if unlimited"
            className="min-h-11 w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-base text-neutral-950 outline-none focus:border-neutral-950"
          />
        </div>
      </div>

      <div>
        <label htmlFor={`${prefix}-ticket`} className="mb-1 block text-xs font-medium text-neutral-600">
          Ticket link (optional)
        </label>
        <input
          id={`${prefix}-ticket`}
          type="url"
          value={form.ticketUrl}
          onChange={(e) => onChange({ ...form, ticketUrl: e.target.value })}
          placeholder="https://…"
          className="min-h-11 w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-base text-neutral-950 outline-none focus:border-neutral-950"
        />
      </div>

      <div>
        <label htmlFor={`${prefix}-desc`} className="mb-1 block text-xs font-medium text-neutral-600">
          Description (optional)
        </label>
        <textarea
          id={`${prefix}-desc`}
          rows={3}
          value={form.description}
          onChange={(e) => onChange({ ...form, description: e.target.value })}
          placeholder="Add details now or update later…"
          className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-base text-neutral-950 outline-none focus:border-neutral-950"
        />
      </div>

      <ImageUploadControl
        appId={appId}
        kind="flyer"
        label="Flyer (optional)"
        value={form.imageUrl}
        onChange={(url) => onChange({ ...form, imageUrl: url })}
      />

      <div className="flex flex-wrap gap-2 pt-1">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-neutral-950 px-5 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-50 sm:flex-none"
        >
          {saving ? "Saving…" : submitLabel}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex min-h-11 items-center justify-center rounded-full border border-neutral-300 px-5 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

/**
 * Shared phone-first Shows & Comedians manager used by both the owner dashboard
 * (`/dashboard/apps/[appId]/events`) and a show manager's restricted login (`/shows/[appId]`).
 */
export function ShowsManager({ appId, initialShows }: { appId: string; initialShows: ShowView[] }) {
  const [shows, setShows] = useState<ShowView[]>(() => sortShows(initialShows));
  const [filter, setFilter] = useState<"upcoming" | "past">("upcoming");
  const [adding, setAdding] = useState(initialShows.length === 0);
  const [addForm, setAddForm] = useState<ShowFormState>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<ShowFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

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

  function openEdit(show: ShowView) {
    if (editingId === show.id) {
      setEditingId(null);
      return;
    }
    setAdding(false);
    setEditingId(show.id);
    setEditForm(formFromShow(show));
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
        body: JSON.stringify(toPayload(addForm)),
      });
      const body = (await res.json().catch(() => null)) as { show?: ShowView; error?: string } | null;
      if (!res.ok || !body?.show) {
        toast.error(body?.error ?? "Couldn't add show.");
        return;
      }
      setShows((prev) => sortShows([...prev, body.show!]));
      setAddForm(EMPTY_FORM);
      setAdding(false);
      setEditingId(body.show.id);
      setEditForm(formFromShow(body.show));
      toast.success("Show added");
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
        body: JSON.stringify(toPayload(editForm)),
      });
      const body = (await res.json().catch(() => null)) as { show?: ShowView; error?: string } | null;
      if (!res.ok || !body?.show) {
        toast.error(body?.error ?? "Couldn't save changes.");
        return;
      }
      setShows((prev) => sortShows(prev.map((s) => (s.id === body.show!.id ? body.show! : s))));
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
      if (editingId === show.id) setEditingId(null);
      toast.success("Show deleted");
    } finally {
      setSaving(false);
    }
  }

  function updatePerformers(showId: string, performers: ShowPerformerView[]) {
    setShows((prev) => prev.map((s) => (s.id === showId ? { ...s, performers } : s)));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-full bg-neutral-200/70 p-1">
          <button
            type="button"
            onClick={() => setFilter("upcoming")}
            className={`min-h-11 rounded-full px-4 text-sm font-medium transition ${
              filter === "upcoming" ? "bg-white text-neutral-950 shadow-sm" : "text-neutral-600"
            }`}
          >
            Upcoming ({upcomingShows.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("past")}
            className={`min-h-11 rounded-full px-4 text-sm font-medium transition ${
              filter === "past" ? "bg-white text-neutral-950 shadow-sm" : "text-neutral-600"
            }`}
          >
            Past ({pastShows.length})
          </button>
        </div>

        {!adding && (
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setAdding(true);
            }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-neutral-950 px-5 text-sm font-semibold text-white transition hover:bg-neutral-800"
          >
            <Plus className="h-4 w-4" /> Add show
          </button>
        )}
      </div>

      {adding && (
        <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5 sm:p-5">
          <h2 className="mb-1 text-base font-semibold text-neutral-950">Add a show</h2>
          <p className="mb-4 text-sm text-neutral-500">
            Start with just a title and date — you can add the flyer and comedians later.
          </p>
          <ShowFormFields
            appId={appId}
            prefix="new-show"
            form={addForm}
            onChange={setAddForm}
            onSubmit={createShow}
            onCancel={() => setAdding(false)}
            saving={saving}
            submitLabel="Add show"
            placeholderTitle="e.g. January show"
          />
        </section>
      )}

      {visible.length === 0 ? (
        <p className="rounded-2xl bg-white p-6 text-center text-sm text-neutral-500 ring-1 ring-black/5">
          {filter === "upcoming" ? "No upcoming shows yet." : "No past shows yet."}
        </p>
      ) : (
        <div className="space-y-3">
          {visible.map((show) => {
            const expanded = editingId === show.id;
            const comedianCount = show.performers.length;
            return (
              <article key={show.id} className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5">
                <div className="flex items-center gap-3 p-4">
                  {show.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={show.imageUrl}
                      alt={`${show.title} flyer`}
                      className="h-16 w-14 shrink-0 rounded-lg bg-neutral-100 object-contain ring-1 ring-black/5"
                    />
                  ) : (
                    <div className="grid h-16 w-14 shrink-0 place-items-center rounded-lg bg-neutral-100 text-neutral-400">
                      <CalendarDays className="h-5 w-5" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-base font-semibold text-neutral-950">{show.title}</h3>
                    <p className="truncate text-xs text-neutral-500">{formatShowDate(show.startsAt)}</p>
                    <p className="mt-1 inline-flex items-center gap-1 text-xs text-neutral-600">
                      <Users className="h-3.5 w-3.5" />
                      {comedianCount === 0
                        ? "No comedians yet"
                        : `${comedianCount} ${comedianCount === 1 ? "comedian" : "comedians"}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEdit(show)}
                    className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full border border-neutral-300 px-4 text-sm font-medium text-neutral-800 hover:bg-neutral-50"
                  >
                    {expanded ? "Close" : "Edit"}
                    {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </button>
                </div>

                {expanded && (
                  <div className="space-y-6 border-t border-neutral-100 p-4 sm:p-5">
                    <ShowFormFields
                      appId={appId}
                      prefix={`edit-${show.id}`}
                      form={editForm}
                      onChange={setEditForm}
                      onSubmit={(e) => saveShow(e, show.id)}
                      onCancel={() => setEditingId(null)}
                      saving={saving}
                      submitLabel="Save changes"
                    />

                    <div className="border-t border-neutral-100 pt-5">
                      <h4 className="mb-3 text-sm font-semibold text-neutral-950">Booked comedians</h4>
                      <PerformerEditor
                        appId={appId}
                        eventId={show.id}
                        performers={show.performers}
                        onChange={(next) => updatePerformers(show.id, next)}
                      />
                    </div>

                    <div className="border-t border-neutral-100 pt-4">
                      <button
                        type="button"
                        onClick={() => deleteShow(show)}
                        disabled={saving}
                        className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                      >
                        <Trash2 className="h-4 w-4" /> Delete show
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
