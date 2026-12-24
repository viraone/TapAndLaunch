"use client";

import { ShowFormFields, ShowFormState } from "@/components/shows/ShowFormFields";
import { PerformerEditor } from "@/components/shows/PerformerEditor";
import { ShowSummary } from "./ShowSummary";
import type { ShowCardTab } from "./ShowSummary";
import type { ShowPerformerView, ShowView } from "@/lib/shows/types";

export interface ShowTileProps {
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
  isNext: boolean;
}

export function ShowTile(props: ShowTileProps) {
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
    isNext,
  } = props;

  return (
    <div
      className={
        "overflow-hidden rounded-[28px] bg-white transition " +
        (expandedTab
          ? "ring-2 ring-violet-300 shadow-[0_14px_34px_rgba(56,30,110,0.16)]"
          : "ring-1 ring-slate-200/60 shadow-[0_14px_34px_rgba(56,30,110,0.10)]")
      }
    >
      <ShowSummary
        show={show}
        expandedTab={expandedTab}
        isNext={isNext}
        onOpenTab={onOpenTab}
      />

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
