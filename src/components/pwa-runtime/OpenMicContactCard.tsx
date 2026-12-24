"use client";

import { useState } from "react";
import { Minus, Plus, Pencil, Trash2, Mail, AtSign, CalendarCheck } from "lucide-react";
import { stepSet, submittedLabel, type ContactRow } from "@/lib/openmic/contacts-sheet";

export function OpenMicContactCard(props: {
  row: ContactRow;
  position: number;
  disabled: boolean;
  onEdit: () => void;
  onDelete: (row: ContactRow) => void;
  onSetMinutes: (set: string) => void;
}) {
  const { row, disabled } = props;
  const [asking, setAsking] = useState<ContactRow | null>(null);
  const [open, setOpen] = useState(false);
  const hasDetails = Boolean(row.slotType || row.email || row.instagram || row.submitted);

  const minusNext = stepSet(row.set, -1);
  const plusNext = stepSet(row.set, 1);

  return (
    <div className="w-full rounded-[22px] bg-muted p-4">
      <div className="flex items-center gap-2.5">
        <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-primary text-[17px] font-black text-primary-foreground">{props.position}</span>
        <span className="min-w-0 flex-1 break-words text-[23px] font-extrabold leading-tight">{row.name}</span>
        <span className="shrink-0 whitespace-nowrap text-[22px] font-black text-amber-400">{row.time}</span>
      </div>
      {asking === null ? (
        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 rounded-full bg-white/10 p-1">
            <button
              type="button"
              className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 disabled:opacity-40"
              disabled={disabled || minusNext === null}
              onClick={() => {
                if (minusNext !== null) props.onSetMinutes(minusNext);
              }}
              aria-label={`One minute less for ${row.name}`}
            >
              <Minus className="h-5 w-5" />
            </button>
            <span className="min-w-16 text-center text-[19px] font-extrabold">{row.set === "" ? "– min" : `${row.set} min`}</span>
            <button
              type="button"
              className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 disabled:opacity-40"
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
              className="flex h-12 w-12 items-center justify-center rounded-full border disabled:opacity-40"
              disabled={disabled}
              onClick={props.onEdit}
              aria-label={`Edit ${row.name}`}
            >
              <Pencil className="h-5 w-5" />
            </button>
            <button
              type="button"
              className="flex h-12 w-12 items-center justify-center rounded-full bg-red-500/15 text-red-500 disabled:opacity-40"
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
          <p className="mt-3 text-lg font-bold">Delete {asking.name} from the sheet?</p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              className="h-12 rounded-full bg-red-600 px-5 text-[17px] font-bold text-white disabled:opacity-40"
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
              className="h-12 rounded-full border px-5 text-[17px] font-bold"
              onClick={() => setAsking(null)}
            >
              Keep
            </button>
          </div>
        </div>
      )}
      {hasDetails && (
        <button type="button" className="min-h-11 pt-2.5 text-[17px] font-bold text-sky-300" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Hide contact" : "Show contact"}
        </button>
      )}
      {open && (
        <div className="mt-1.5 space-y-1.5">
          {row.slotType && <p className="text-[17px] text-muted-foreground">{row.slotType}</p>}
          {row.email && (
            <p className="flex items-center gap-2 text-[17px] text-muted-foreground">
              <Mail className="h-5 w-5 shrink-0" />
              <span className="break-all">{row.email}</span>
            </p>
          )}
          {row.instagram && (
            <p className="flex items-center gap-2 text-[17px] text-muted-foreground">
              <AtSign className="h-5 w-5 shrink-0" />
              <span className="break-all">{row.instagram}</span>
            </p>
          )}
          {row.submitted && (
            <p className="flex items-center gap-2 text-[17px] text-muted-foreground">
              <CalendarCheck className="h-5 w-5 shrink-0" />
              <span>Signed up {submittedLabel(row.submitted)}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
