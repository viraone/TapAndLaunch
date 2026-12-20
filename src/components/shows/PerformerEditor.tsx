"use client";

import { useState } from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import { PERFORMER_ROLES, instagramProfileUrl } from "@/lib/shows/validation";
import type { CreatePerformerBody, ReorderPerformersBody, UpdatePerformerBody } from "@/lib/shows/validation";
import { ShowPerformerView } from "@/lib/shows/types";
import { ImageUploadControl } from "./ImageUploadControl";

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
        throw new Error("Failed to reorder");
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
        throw new Error("Failed to remove");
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
        throw new Error(isEdit ? "Failed to save" : "Failed to add");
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
      <div className="space-y-3 rounded-xl border border-neutral-200 bg-neutral-50 p-4">
        <input
          value={form.name}
          onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          placeholder="Name"
          className="min-h-11 w-full rounded-lg border border-neutral-300 px-3 text-sm"
        />
        <div className="flex flex-wrap gap-2">
          {PERFORMER_ROLES.map((role) => (
            <button
              key={role}
              type="button"
              onClick={() => toggleRole(role)}
              className={
                "min-h-11 rounded-full border px-3 text-sm font-medium " +
                (form.role === role
                  ? "border-neutral-900 bg-neutral-900 text-white"
                  : "border-neutral-300 text-neutral-700")
              }
            >
              {role}
            </button>
          ))}
        </div>
        <input
          value={form.instagram}
          onChange={(e) => setForm((f) => ({ ...f, instagram: e.target.value }))}
          placeholder="@handle"
          className="min-h-11 w-full rounded-lg border border-neutral-300 px-3 text-sm"
        />
        <textarea
          value={form.bio}
          onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))}
          placeholder="Short bio"
          rows={2}
          className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
        />
        <ImageUploadControl
          appId={appId}
          kind="performer"
          label="Headshot"
          value={form.photoUrl}
          onChange={(url) => setForm((f) => ({ ...f, photoUrl: url }))}
          circular
        />
        <div className="flex gap-2">
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="min-h-11 rounded-lg bg-neutral-900 px-4 text-sm font-medium text-white disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save"}
          </button>
          <button
            type="button"
            onClick={cancel}
            className="min-h-11 rounded-lg border border-neutral-300 px-4 text-sm font-medium text-neutral-700"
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
            className="flex flex-col gap-3 rounded-xl border border-neutral-200 p-3 sm:flex-row sm:items-center"
          >
            <div className="flex min-w-0 flex-1 items-center gap-3">
              {p.photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={p.photoUrl}
                  alt={p.name}
                  className="h-12 w-12 shrink-0 rounded-full object-cover"
                />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-neutral-200 text-sm font-medium text-neutral-600">
                  {p.name.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-medium text-neutral-900">{p.name}</span>
                  {p.role ? (
                    <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs text-neutral-600">
                      {p.role}
                    </span>
                  ) : null}
                </div>
                {p.bio ? (
                  <p className="truncate text-sm text-neutral-500">{p.bio}</p>
                ) : null}
                {p.instagram ? (
                  <a
                    href={instagramProfileUrl(p.instagram) ?? undefined}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm text-neutral-600 underline"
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
                className="min-h-11 min-w-11 rounded-lg border border-neutral-300 text-neutral-700 disabled:opacity-40"
              >
                <ArrowUp className="mx-auto h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => move(index, 1)}
                disabled={index === performers.length - 1}
                className="min-h-11 min-w-11 rounded-lg border border-neutral-300 text-neutral-700 disabled:opacity-40"
              >
                <ArrowDown className="mx-auto h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => startEdit(p)}
                className="min-h-11 min-w-11 rounded-lg border border-neutral-300 text-neutral-700"
              >
                <Pencil className="mx-auto h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => remove(p)}
                className="min-h-11 min-w-11 rounded-lg border border-neutral-300 text-neutral-700"
              >
                <Trash2 className="mx-auto h-4 w-4" />
              </button>
            </div>
          </div>
        ),
      )}
      {adding ? (
        renderForm()
      ) : (
        <button
          type="button"
          onClick={() => {
            setEditingId(null);
            setForm(emptyForm);
            setAdding(true);
          }}
          className="min-h-11 flex items-center gap-2 rounded-lg border border-neutral-300 px-4 text-sm font-medium text-neutral-700"
        >
          <Plus className="h-4 w-4" /> Add comedian
        </button>
      )}
    </div>
  );
}
