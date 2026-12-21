"use client";

import { CalendarDays, CheckCircle2, ChevronRight, ChevronUp, ImagePlus, MapPin, Pencil, Ticket, Users } from "lucide-react";
import { ShowFormFields, ShowFormState } from "@/components/shows/ShowFormFields";
import { PerformerEditor } from "@/components/shows/PerformerEditor";
import type { ShowPerformerView, ShowView } from "@/lib/shows/types";

export type ShowCardTab = "details" | "lineup";

export interface ShowCardProps {
  appId: string;
  show: ShowView;
  expandedTab: ShowCardTab | null;
  editForm: ShowFormState;
  saving: boolean;
  onOpenTab: (tab: ShowCardTab | null) => void;
  onChangeForm: (next: ShowFormState) => void;
  onSave: (e: React.FormEvent) => void;
  onDelete: () => void;
  onPerformersChange: (next: ShowPerformerView[]) => void;
}

function formatShowDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function getMonthDay(iso: string): { month: string; day: string } {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return { month: "TBD", day: "—" };
  }
  const month = new Intl.DateTimeFormat("en-US", { month: "short" }).format(date).toUpperCase();
  const day = new Intl.DateTimeFormat("en-US", { day: "numeric" }).format(date);
  return { month, day };
}

export function ShowCard(props: ShowCardProps) {
  const {
    appId,
    show,
    expandedTab,
    editForm,
    saving,
    onOpenTab,
    onChangeForm,
    onSave,
    onDelete,
    onPerformersChange,
  } = props;

  const { month, day } = getMonthDay(show.startsAt);
  const formattedDate = formatShowDate(show.startsAt);

  const names = show.performers
    .slice(0, 2)
    .map((p) => p.name)
    .join(", ");
  const namesSuffix = show.performers.length > 2 ? ` +${show.performers.length - 2}` : "";

  return (
    <div
      className={
        "overflow-hidden rounded-3xl bg-white transition ring-1 " +
        (expandedTab
          ? "ring-violet-300 shadow-[0_8px_30px_-8px_rgba(124,58,237,0.16)]"
          : "ring-slate-200/80 shadow-[0_2px_18px_-4px_rgba(15,23,42,0.08)] hover:ring-violet-200")
      }
    >
      <div className="p-4 sm:p-5">
        <button
          type="button"
          onClick={() => onOpenTab(expandedTab === "details" ? null : "details")}
          className="group flex w-full items-start gap-4 text-left transition"
        >
          {show.imageUrl ? (
            <div className="relative h-24 w-20 shrink-0 overflow-hidden rounded-2xl bg-slate-950/90 ring-1 ring-slate-200/80 sm:h-28 sm:w-22">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={show.imageUrl}
                alt={`${show.title} flyer`}
                className="h-full w-full object-contain"
              />
              <span className="pointer-events-none absolute inset-x-1 bottom-1 rounded-full bg-black/70 px-1.5 py-0.5 text-center text-[10px] font-semibold text-white opacity-0 transition group-hover:opacity-100">
                Change
              </span>
            </div>
          ) : (
            <div className="flex h-24 w-20 shrink-0 flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-violet-50 via-fuchsia-50/70 to-white text-center ring-1 ring-dashed ring-violet-300 sm:h-28 sm:w-22">
              <span className="text-[11px] font-bold uppercase tracking-wider text-violet-600">{month}</span>
              <span className="mt-0.5 text-2xl font-extrabold leading-none text-slate-900 sm:text-3xl">{day}</span>
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <h3 className="line-clamp-2 text-base font-bold leading-snug tracking-tight text-slate-900 transition group-hover:text-violet-700 sm:text-lg">
                {show.title}
              </h3>
              {!expandedTab ? (
                <ChevronRight className="mt-1 h-5 w-5 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-violet-500" />
              ) : null}
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 sm:text-sm">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5 shrink-0 text-violet-500" />
                {formattedDate}
              </span>
              {show.location ? (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  {show.location}
                </span>
              ) : null}
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              {show.performers.length > 0 ? (
                <>
                  <div className="flex -space-x-2">
                    {show.performers.slice(0, 3).map((p) =>
                      p.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          key={p.id}
                          src={p.photoUrl}
                          alt={p.name}
                          className="h-6 w-6 rounded-full ring-2 ring-white object-cover"
                        />
                      ) : (
                        <div
                          key={p.id}
                          className="grid h-6 w-6 place-items-center rounded-full bg-gradient-to-br from-violet-100 to-fuchsia-100 text-[10px] font-bold text-violet-800 ring-2 ring-white"
                        >
                          {p.name.slice(0, 2).toUpperCase()}
                        </div>
                      ),
                    )}
                  </div>
                  <span className="text-xs font-medium text-slate-700">
                    {names}
                    {namesSuffix}
                  </span>
                </>
              ) : null}
            </div>
          </div>
        </button>

        <div className="mt-3.5 flex flex-wrap gap-2">
          {show.imageUrl ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200/80">
              <CheckCircle2 className="h-3.5 w-3.5" /> Flyer
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onOpenTab("details")}
              className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-200/70 transition hover:bg-amber-100"
            >
              <ImagePlus className="h-3.5 w-3.5" /> Add flyer
            </button>
          )}

          {show.ticketUrl ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200/80">
              <CheckCircle2 className="h-3.5 w-3.5" /> Tickets linked
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onOpenTab("details")}
              className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-200/70 transition hover:bg-amber-100"
            >
              <Ticket className="h-3.5 w-3.5" /> Add ticket link
            </button>
          )}

          {show.performers.length > 0 ? (
            <button
              type="button"
              onClick={() => onOpenTab("lineup")}
              className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200/80 transition hover:bg-emerald-100"
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> {show.performers.length} booked
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenTab("lineup")}
              className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700 ring-1 ring-violet-200/80 transition hover:bg-violet-100"
            >
              <Users className="h-3.5 w-3.5" /> Add comedians
            </button>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 border-t border-slate-100 pt-4 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => (expandedTab === "details" ? onOpenTab(null) : onOpenTab("details"))}
            className={`group flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-left transition ${
              expandedTab === "details"
                ? "bg-slate-900 text-white shadow-sm"
                : "bg-slate-100/90 text-slate-900 ring-1 ring-slate-200/80 hover:bg-slate-900 hover:text-white hover:ring-transparent"
            }`}
          >
            <span
              className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl transition ${
                expandedTab === "details"
                  ? "bg-white/15 text-white"
                  : "bg-white text-slate-700 ring-1 ring-slate-200/70 group-hover:bg-white/15 group-hover:text-white group-hover:ring-transparent"
              }`}
            >
              {expandedTab === "details" ? <ChevronUp className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold leading-tight">
                {expandedTab === "details" ? "Close details" : "Edit show"}
              </span>
              <span className="mt-0.5 block text-[11px] opacity-75">
                Date, flyer, tickets, info
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => (expandedTab === "lineup" ? onOpenTab(null) : onOpenTab("lineup"))}
            className={`group flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-left transition ${
              expandedTab === "lineup"
                ? "bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-md shadow-violet-500/20"
                : "bg-violet-50/90 text-violet-950 ring-1 ring-violet-200/90 hover:bg-gradient-to-r hover:from-violet-600 hover:to-fuchsia-600 hover:text-white hover:ring-transparent"
            }`}
          >
            <span
              className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl transition ${
                expandedTab === "lineup"
                  ? "bg-white/20 text-white"
                  : "bg-white text-violet-700 ring-1 ring-violet-200/80 group-hover:bg-white/20 group-hover:text-white group-hover:ring-transparent"
              }`}
            >
              {expandedTab === "lineup" ? <ChevronUp className="h-4 w-4" /> : <Users className="h-4 w-4" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold leading-tight">
                {expandedTab === "lineup"
                  ? "Close lineup"
                  : show.performers.length > 0
                    ? `Lineup (${show.performers.length})`
                    : "Add comedians"}
              </span>
              <span className="mt-0.5 block text-[11px] opacity-75">
                Name, role, IG, headshot
              </span>
            </span>
          </button>
        </div>
      </div>

      {expandedTab !== null ? (
        <div className="border-t border-slate-200/70 bg-slate-100/70 p-4 sm:p-5">
          {expandedTab === "details" ? (
            <>
              <ShowFormFields
                appId={appId}
                prefix={`edit-${show.id}`}
                form={editForm}
                onChange={onChangeForm}
                onSubmit={onSave}
                onCancel={() => onOpenTab(null)}
                saving={saving}
                submitLabel="Save changes"
                onDelete={onDelete}
              />
            </>
          ) : (
            <>
              <div className="mb-3.5">
                <h4 className="text-sm font-bold text-slate-900">Booked comedians</h4>
                <p className="text-xs text-slate-500">Shown on your public calendar in this order.</p>
              </div>
              <PerformerEditor
                appId={appId}
                eventId={show.id}
                performers={show.performers}
                onChange={onPerformersChange}
              />
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
