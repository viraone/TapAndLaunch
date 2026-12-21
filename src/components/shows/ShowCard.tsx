"use client";

import { CalendarDays, ChevronUp, MapPin, Pencil, Trash2, Users } from "lucide-react";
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
        <div className="flex items-start gap-4">
          {show.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={show.imageUrl}
              alt={`${show.title} flyer`}
              className="h-24 w-20 shrink-0 rounded-2xl bg-slate-100 object-contain ring-1 ring-slate-200/80 sm:h-28 sm:w-22"
            />
          ) : (
            <div className="flex h-24 w-20 shrink-0 flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-violet-50 via-fuchsia-50/70 to-white text-center ring-1 ring-violet-200/70 sm:h-28 sm:w-22">
              <span className="text-[11px] font-bold uppercase tracking-wider text-violet-600">{month}</span>
              <span className="mt-0.5 text-2xl font-extrabold leading-none text-slate-900 sm:text-3xl">{day}</span>
            </div>
          )}

          <div className="min-w-0 flex-1">
            <h3 className="line-clamp-2 text-base font-bold leading-snug tracking-tight text-slate-900 sm:text-lg">
              {show.title}
            </h3>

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
              ) : (
                <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                  No comedians yet
                </span>
              )}
              {!show.imageUrl ? (
                <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-200/70">
                  Needs flyer
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3.5">
          <button
            type="button"
            onClick={() => (expandedTab === "details" ? onOpenTab(null) : onOpenTab("details"))}
            className={
              "min-h-11 flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold transition " +
              (expandedTab === "details"
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-800 hover:border-violet-300 hover:bg-violet-50/40")
            }
          >
            {expandedTab === "details" ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <Pencil className="h-4 w-4" />
            )}
            {expandedTab === "details" ? "Close details" : "Edit details"}
          </button>

          <button
            type="button"
            onClick={() => (expandedTab === "lineup" ? onOpenTab(null) : onOpenTab("lineup"))}
            className={
              "min-h-11 flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold transition " +
              (expandedTab === "lineup"
                ? "bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-sm"
                : "border border-violet-200/80 bg-violet-50/60 text-violet-800 hover:bg-violet-100/80")
            }
          >
            {expandedTab === "lineup" ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <Users className="h-4 w-4" />
            )}
            {expandedTab === "lineup"
              ? "Close lineup"
              : show.performers.length > 0
                ? `Lineup (${show.performers.length})`
                : "Add lineup"}
          </button>
        </div>
      </div>

      {expandedTab !== null ? (
        <div className="border-t border-slate-100 bg-slate-50/50 p-4 sm:p-5">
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
              />
              <div className="mt-5 flex justify-end border-t border-slate-200/70 pt-4">
                <button
                  type="button"
                  onClick={onDelete}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-medium text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" /> Delete show
                </button>
              </div>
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
