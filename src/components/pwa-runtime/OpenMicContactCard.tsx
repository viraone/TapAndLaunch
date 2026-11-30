"use client";

import { useState } from "react";
import { Minus, Plus, Pencil, Trash2, Mail, AtSign, CalendarCheck } from "lucide-react";
import { stepSet, submittedLabel, type ContactRow } from "@/lib/openmic/contacts-sheet";

export function OpenMicContactCard(props: {
  row: ContactRow;
  disabled: boolean;
  onEdit: () => void;
  onDelete: (row: ContactRow) => void;
  onSetMinutes: (set: string) => void;
}) {
  const { row, disabled } = props;
  const [asking, setAsking] = useState<ContactRow | null>(null);

  const minusNext = stepSet(row.set, -1);
  const plusNext = stepSet(row.set, 1);

  return (
    <div className="w-full rounded-xl bg-muted p-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-semibold">{row.name}</span>
        <span className="shrink-0 text-sm text-muted-foreground">{row.time}</span>
      </div>
      {row.slotType && <p className="text-sm text-muted-foreground">{row.slotType}</p>}
      {row.email && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Mail className="h-4 w-4 shrink-0" />
          <span className="break-all">{row.email}</span>
        </p>
      )}
      {row.instagram && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <AtSign className="h-4 w-4 shrink-0" />
          <span className="break-all">{row.instagram}</span>
        </p>
      )}
      {row.submitted && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <CalendarCheck className="h-4 w-4 shrink-0" />
          <span>Signed up {submittedLabel(row.submitted)}</span>
        </p>
      )}
      {asking === null ? (
        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              className="flex h-11 w-11 items-center justify-center rounded-lg border disabled:opacity-40"
              disabled={disabled || minusNext === null}
              onClick={() => {
                if (minusNext !== null) props.onSetMinutes(minusNext);
              }}
              aria-label={`One minute less for ${row.name}`}
            >
              <Minus className="h-5 w-5" />
            </button>
            <span className="min-w-14 text-center text-sm font-semibold">{row.set === "" ? "– min" : `${row.set} min`}</span>
            <button
              type="button"
              className="flex h-11 w-11 items-center justify-center rounded-lg border disabled:opacity-40"
              disabled={disabled || plusNext === null}
              onClick={() => {
                if (plusNext !== null) props.onSetMinutes(plusNext);
              }}
              aria-label={`One minute more for ${row.name}`}
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              className="flex h-11 w-11 items-center justify-center rounded-lg border disabled:opacity-40"
              disabled={disabled}
              onClick={props.onEdit}
              aria-label={`Edit ${row.name}`}
            >
              <Pencil className="h-5 w-5" />
            </button>
            <button
              type="button"
              className="flex h-11 w-11 items-center justify-center rounded-lg border text-red-500 disabled:opacity-40"
              disabled={disabled}
              onClick={() => setAsking(row)}
              aria-label={`Delete ${row.name}`}
            >
              <Trash2 className="h-5 w-5" />
            </button>
          </div>
        </div>
      ) : (
        <div>
          <p className="mt-3 text-sm font-semibold">Delete {asking.name} from the sheet?</p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              className="h-11 rounded-lg bg-red-600 px-4 font-semibold text-white disabled:opacity-40"
              disabled={disabled}
              onClick={() => {
                props.onDelete(asking);
                setAsking(null);
              }}
            >
              Yes, delete
            </button>
            <button
              type="button"
              className="h-11 rounded-lg border px-4 font-semibold"
              onClick={() => setAsking(null)}
            >
              Keep
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
