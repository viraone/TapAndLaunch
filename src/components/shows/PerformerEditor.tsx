"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import { PERFORMER_ROLES, instagramProfileUrl } from "@/lib/shows/validation";
import type { CreatePerformerBody, ReorderPerformersBody, UpdatePerformerBody } from "@/lib/shows/validation";
import { ShowPerformerView } from "@/lib/shows/types";
import { ImageUploadControl } from "./ImageUploadControl";
import { ComicSuggestList } from "./ComicSuggestList";
import type { ComicDirectoryResponse, ComicSuggestion } from "@/lib/shows/comic-directory";

interface PerformerEditorProps {
  appId: string;
  eventId: string;
  performers: ShowPerformerView[];
  onChange: (performers: ShowPerformerView[]) => void;
}

interface FormState {
  name: string;
  role: string | null;
  instagram: string;
  bio: string;
  photoUrl: string;
}

const emptyForm: FormState = {
  name: "",
  role: null,
  instagram: "",
  bio: "",
  photoUrl: "",
};

function roleBadgeClass(role: string): string {
  switch (role) {
    case "Headliner":
      return "bg-violet-100 text-violet-800 ring-1 ring-violet-200/80";
    case "Feature":
      return "bg-fuchsia-100 text-fuchsia-800 ring-1 ring-fuchsia-200/80";
    case "Host":
      return "bg-amber-100 text-amber-800 ring-1 ring-amber-200/80";
    default:
      return "bg-sky-100 text-sky-800 ring-1 ring-sky-200/80";
  }
}

export function PerformerEditor({
  appId,
  eventId,
  performers,
  onChange,
}: PerformerEditorProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [comics, setComics] = useState<ComicSuggestion[]>([]);
  const [comicsError, setComicsError] = useState<string | null>(null);
  const [suggestFor, setSuggestFor] = useState<"name" | "instagram" | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/shows/${appId}/comic-directory`, { cache: "no-store" });
        const body = (await res.json().catch(() => null)) as ComicDirectoryResponse | null;
        if (cancelled) return;
        if (!res.ok) { setComicsError(body?.error ?? "Couldn't load saved comics."); return; }
        setComics(body?.comics ?? []);
      } catch {
        if (!cancelled) setComicsError("Couldn't load saved comics.");
      }
    })();
    return () => { cancelled = true; };
  }, [appId]);

  function pickComic(comic: ComicSuggestion, from: "name" | "instagram") {
    setForm((f) => ({ ...f, name: from === "name" || !f.name.trim() ? comic.name : f.name, instagram: `@${comic.instagram}` }));
    setSuggestFor(null);
  }

  function startEdit(p: ShowPerformerView) {
    setAdding(false);
    setEditingId(p.id);
    setForm({
      name: p.name,
      role: p.role,
      instagram: p.instagram ?? "",
      bio: p.bio ?? "",
      photoUrl: p.photoUrl ?? "",
    });
  }

  function cancel() {
    setEditingId(null);
    setAdding(false);
    setForm(emptyForm);
  }

  function toggleRole(role: string) {
    setForm((f) => ({ ...f, role: f.role === role ? null : role }));
  }

  async function move(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= performers.length) {
      return;
    }
    const next = [...performers];
    [next[index], next[target]] = [next[target], next[index]];
    const orderedIds = next.map((p) => p.id);
    const payload: ReorderPerformersBody = { orderedIds };
    try {
      const res = await fetch(`/api/shows/${appId}/events/${eventId}/performers`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error || "Failed to reorder");
      }
      onChange(next);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reorder failed");
    }
  }

  async function remove(p: ShowPerformerView) {
    if (!window.confirm(`Remove ${p.name}?`)) {
      return;
    }
    try {
      const res = await fetch(
        `/api/shows/${appId}/events/${eventId}/performers/${p.id}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error || "Failed to remove");
      }
      onChange(performers.filter((x) => x.id !== p.id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Remove failed");
    }
  }

  async function save() {
    if (!form.name.trim()) {
      toast.error("Name is required");
      return;
    }
    setSaving(true);
    try {
      const isEdit = editingId !== null;
      const url = isEdit
        ? `/api/shows/${appId}/events/${eventId}/performers/${editingId}`
        : `/api/shows/${appId}/events/${eventId}/performers`;
      const payload: CreatePerformerBody & UpdatePerformerBody = {
        name: form.name.trim(),
        role: form.role,
        instagram: form.instagram.trim() || null,
        bio: form.bio.trim() || null,
        photo_url: form.photoUrl || null,
      };
      const res = await fetch(url, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error || (isEdit ? "Failed to save" : "Failed to add"));
      }
      const { performer } = (await res.json()) as { performer: ShowPerformerView };
      if (isEdit) {
        onChange(performers.map((p) => (p.id === performer.id ? performer : p)));
      } else {
        onChange([...performers, performer]);
      }
      cancel();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  function renderForm() {
    return (
      <div className="space-y-3.5 rounded-2xl border border-violet-200/80 bg-gradient-to-b from-violet-50/40 to-white p-4 shadow-sm">
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Comedian name
          </label>
          <input
            value={form.name}
            onChange={(e) => { setForm((f) => ({ ...f, name: e.target.value })); setSuggestFor("name"); }}
            placeholder="Name"
            className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-base text-slate-900 placeholder:text-slate-400 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/15"
          />
          {suggestFor === "name" && <ComicSuggestList comics={comics} query={form.name} onPick={(c) => pickComic(c, "name")} />}
          {comics.length > 0 && !form.name.trim() && <p className="mt-1.5 text-xs text-slate-500">Start typing to pick from {comics.length} comics who signed up. Their Instagram fills in for you.</p>}
          {comicsError && <p className="mt-1.5 text-xs text-amber-700">{comicsError} You can still type the name.</p>}
        </div>
        <div>
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Role (optional)
          </span>
          <div className="flex flex-wrap gap-2">
            {PERFORMER_ROLES.map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => toggleRole(role)}
                className={
                  "min-h-11 rounded-full px-4 text-sm font-medium transition " +
                  (form.role === role
                    ? "bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-sm"
                    : "border border-slate-200 bg-white text-slate-700 hover:border-violet-300")
                }
              >
                {role}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Instagram (optional)
          </label>
          <input
            value={form.instagram}
            onChange={(e) => { setForm((f) => ({ ...f, instagram: e.target.value })); setSuggestFor("instagram"); }}
            placeholder="@comedianhandle"
            className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-base text-slate-900 placeholder:text-slate-400 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/15"
          />
          {suggestFor === "instagram" && <ComicSuggestList comics={comics} query={form.instagram} onPick={(c) => pickComic(c, "instagram")} />}
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Short bio (optional)
          </label>
          <textarea
            value={form.bio}
            onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))}
            placeholder="Credits, club regulars, fun fact…"
            rows={2}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/15"
          />
        </div>
        <ImageUploadControl
          appId={appId}
          kind="performer"
          label="Headshot (optional)"
          value={form.photoUrl}
          onChange={(url) => setForm((f) => ({ ...f, photoUrl: url }))}
          circular
        />
        <div className="flex gap-2">
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 text-sm font-semibold text-white shadow-sm shadow-violet-500/20 transition hover:brightness-105 disabled:opacity-50"
          >
            {saving ? "Saving…" : editingId ? "Save comedian" : "Add to lineup"}
          </button>
          <button
            type="button"
            onClick={cancel}
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-slate-200 bg-white px-5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {performers.map((p, index) =>
        editingId === p.id ? (
          <div key={p.id}>{renderForm()}</div>
        ) : (
          <div
            key={p.id}
            className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-[0_1px_4px_rgba(15,23,42,0.04)] transition hover:border-slate-300 sm:flex-row sm:items-center"
          >
            <div className="flex min-w-0 flex-1 items-center gap-3">
              {p.photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={p.photoUrl}
                  alt={p.name}
                  className="h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-slate-100"
                />
              ) : (
                <div className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet-100 to-fuchsia-100 text-sm font-bold text-violet-800">
                  {p.name.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-semibold text-slate-900">{p.name}</span>
                  {p.role ? (
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${roleBadgeClass(p.role)}`}>
                      {p.role}
                    </span>
                  ) : null}
                </div>
                {p.bio ? (
                  <p className="line-clamp-2 text-sm text-slate-500">{p.bio}</p>
                ) : null}
                {p.instagram ? (
                  <a
                    href={instagramProfileUrl(p.instagram) ?? undefined}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-medium text-violet-700 hover:underline"
                  >
                    @{p.instagram}
                  </a>
                ) : null}
              </div>
            </div>
            <div className="flex gap-1.5 sm:shrink-0">
              <button
                type="button"
                onClick={() => move(index, -1)}
                disabled={index === 0}
                aria-label="Move up"
                title="Move up"
                className="min-h-11 min-w-11 rounded-xl border border-slate-200 bg-slate-50/60 text-slate-600 transition hover:bg-white hover:text-slate-900 disabled:opacity-40"
              >
                <ArrowUp className="mx-auto h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => move(index, 1)}
                disabled={index === performers.length - 1}
                aria-label="Move down"
                title="Move down"
                className="min-h-11 min-w-11 rounded-xl border border-slate-200 bg-slate-50/60 text-slate-600 transition hover:bg-white hover:text-slate-900 disabled:opacity-40"
              >
                <ArrowDown className="mx-auto h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => startEdit(p)}
                aria-label={`Edit ${p.name}`}
                title={`Edit ${p.name}`}
                className="min-h-11 min-w-11 rounded-xl border border-slate-200 bg-slate-50/60 text-slate-600 transition hover:bg-white hover:text-slate-900"
              >
                <Pencil className="mx-auto h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => remove(p)}
                aria-label={`Remove ${p.name}`}
                title={`Remove ${p.name}`}
                className="min-h-11 min-w-11 rounded-xl border border-slate-200 bg-slate-50/60 text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 className="mx-auto h-4 w-4" />
              </button>
            </div>
          </div>
        ),
      )}
      {adding ? (
        renderForm()
      ) : performers.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50 p-5 text-center">
          <p className="text-sm font-semibold text-slate-800">No comedians on the lineup yet</p>
          <p className="mt-1 text-xs text-slate-500">
            Add your headliner, feature, or host with their IG and headshot.
          </p>
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setForm(emptyForm);
              setAdding(true);
            }}
            className="mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 text-sm font-semibold text-white shadow-sm shadow-violet-500/20 transition hover:brightness-105"
          >
            <Plus className="h-4 w-4" /> Add comedian
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            setEditingId(null);
            setForm(emptyForm);
            setAdding(true);
          }}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-violet-200 bg-violet-50/60 px-4 text-sm font-semibold text-violet-700 transition hover:bg-violet-100/70"
        >
          <Plus className="h-4 w-4" /> Add another comedian
        </button>
      )}
    </div>
  );
}
