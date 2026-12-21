"use client";

import { useState } from "react";
import { Check, ChevronDown, ChevronUp, Clock, MapPin, SlidersHorizontal, Ticket, Trash2, Users } from "lucide-react";
import { ImageUploadControl } from "@/components/shows/ImageUploadControl";
import type { ShowView } from "@/lib/shows/types";
import type { CreateShowBody, UpdateShowBody } from "@/lib/shows/validation";

export interface ShowFormState {
  title: string;
  startsAt: string;
  endsAt: string;
  location: string;
  capacity: string;
  ticketUrl: string;
  description: string;
  imageUrl: string;
}

export const EMPTY_FORM: ShowFormState = {
  title: "",
  startsAt: "",
  endsAt: "",
  location: "",
  capacity: "",
  ticketUrl: "",
  description: "",
  imageUrl: "",
};

export function toDatetimeLocal(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export function formFromShow(show: ShowView): ShowFormState {
  return {
    title: show.title,
    startsAt: toDatetimeLocal(show.startsAt),
    endsAt: toDatetimeLocal(show.endsAt),
    location: show.location ?? "",
    capacity: show.capacity != null ? String(show.capacity) : "",
    ticketUrl: show.ticketUrl ?? "",
    description: show.description ?? "",
    imageUrl: show.imageUrl ?? "",
  };
}

export function toShowPayload(form: ShowFormState): CreateShowBody & UpdateShowBody {
  const title = form.title.trim();
  const startsAt = form.startsAt ? new Date(form.startsAt).toISOString() : "";
  const endsAt = form.endsAt ? new Date(form.endsAt).toISOString() : null;
  const location = form.location.trim() || null;
  const ticketUrl = form.ticketUrl.trim() || null;
  const description = form.description.trim() || null;
  const imageUrl = form.imageUrl.trim() || null;

  let capacity: number | null = null;
  if (form.capacity.trim() !== "") {
    const parsed = Number.parseInt(form.capacity.trim(), 10);
    if (Number.isFinite(parsed)) {
      capacity = parsed;
    }
  }

  return {
    title,
    starts_at: startsAt,
    ends_at: endsAt,
    location,
    capacity,
    ticket_url: ticketUrl,
    description,
    image_url: imageUrl,
  };
}

const inputClass =
  "min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-violet-500 focus:bg-white focus:ring-2 focus:ring-violet-500/15";
const labelClass = "mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500";
const sectionClass = "space-y-3.5 rounded-2xl bg-white p-4 shadow-[0_1px_4px_rgba(15,23,42,0.04)] ring-1 ring-slate-200/75";

export function ShowFormFields(props: {
  appId: string;
  prefix: string;
  form: ShowFormState;
  onChange: (next: ShowFormState) => void;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
  saving: boolean;
  submitLabel: string;
  placeholderTitle?: string;
  onDelete?: () => void;
}) {
  const { appId, prefix, form, onChange, onSubmit, onCancel, saving, submitLabel, placeholderTitle, onDelete } = props;
  const [showMore, setShowMore] = useState(() =>
    Boolean(form.location || form.capacity || form.ticketUrl || form.description)
  );

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className={sectionClass}>
        <div>
          <label htmlFor={`${prefix}-title`} className={labelClass}>
            Show title
          </label>
          <input
            id={`${prefix}-title`}
            type="text"
            required
            value={form.title}
            onChange={(e) => onChange({ ...form, title: e.target.value })}
            placeholder={placeholderTitle ?? "e.g. January show"}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor={`${prefix}-starts`} className={labelClass}>
            <Clock className="h-3.5 w-3.5 text-violet-500" />
            Starts
          </label>
          <input
            id={`${prefix}-starts`}
            type="datetime-local"
            required
            value={form.startsAt}
            onChange={(e) => onChange({ ...form, startsAt: e.target.value })}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor={`${prefix}-ends`} className={labelClass}>
            Ends (optional)
          </label>
          <input
            id={`${prefix}-ends`}
            type="datetime-local"
            value={form.endsAt}
            onChange={(e) => onChange({ ...form, endsAt: e.target.value })}
            className={inputClass}
          />
        </div>
      </div>

      <div className={sectionClass}>
        <ImageUploadControl
          appId={appId}
          kind="flyer"
          label="Show flyer (optional)"
          value={form.imageUrl}
          onChange={(url) => onChange({ ...form, imageUrl: url })}
        />
      </div>

      <div className="overflow-hidden rounded-2xl bg-white shadow-[0_1px_4px_rgba(15,23,42,0.04)] ring-1 ring-slate-200/75">
        <button
          type="button"
          onClick={() => setShowMore((v) => !v)}
          className="flex min-h-12 w-full items-center justify-between gap-2 px-4 text-left text-sm font-semibold text-slate-800 transition hover:bg-slate-50/80"
        >
          <span className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-violet-600" />
            Venue, tickets & notes
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Optional
            </span>
          </span>
          {showMore ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>

        {showMore && (
          <div className="space-y-3.5 border-t border-slate-100 p-4">
            <div>
              <label htmlFor={`${prefix}-location`} className={labelClass}>
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                Location
              </label>
              <input
                id={`${prefix}-location`}
                type="text"
                value={form.location}
                onChange={(e) => onChange({ ...form, location: e.target.value })}
                placeholder="e.g. Rickshaw Restaurant & Lounge"
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-[minmax(0,1fr)_8rem]">
              <div>
                <label htmlFor={`${prefix}-ticket`} className={labelClass}>
                  <Ticket className="h-3.5 w-3.5 text-slate-400" />
                  Ticket link
                </label>
                <input
                  id={`${prefix}-ticket`}
                  type="url"
                  value={form.ticketUrl}
                  onChange={(e) => onChange({ ...form, ticketUrl: e.target.value })}
                  placeholder="https://…"
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor={`${prefix}-capacity`} className={labelClass}>
                  <Users className="h-3.5 w-3.5 text-slate-400" />
                  Capacity
                </label>
                <input
                  id={`${prefix}-capacity`}
                  type="number"
                  min="1"
                  value={form.capacity}
                  onChange={(e) => onChange({ ...form, capacity: e.target.value })}
                  placeholder="Unlimited"
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label htmlFor={`${prefix}-description`} className={labelClass}>
                Description
              </label>
              <textarea
                id={`${prefix}-description`}
                rows={4}
                value={form.description}
                onChange={(e) => onChange({ ...form, description: e.target.value })}
                placeholder="Add show details, door info, or notes for fans…"
                className={`${inputClass} py-2.5 resize-y`}
              />
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-6 text-sm font-semibold text-white shadow-md shadow-violet-500/20 transition hover:brightness-105 disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
            {saving ? "Saving…" : submitLabel}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Cancel
          </button>
        </div>

        {onDelete && (
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
            Delete
          </button>
        )}
      </div>
    </form>
  );
}
