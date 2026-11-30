"use client";

import { useState } from "react";
import type { ContactValues } from "@/lib/openmic/contacts-sheet";

export function OpenMicContactForm(props: {
  initial: ContactValues;
  existing: boolean;
  busy: boolean;
  error: string | null;
  onSave: (values: ContactValues) => void;
  onCancel: () => void;
  onDelete: () => void;
}) {
  const [values, setValues] = useState(props.initial);
  const [asking, setAsking] = useState(false);

  const fields: Array<{ key: keyof ContactValues; label: string; inputMode?: "decimal" | "email" }> = [
    { key: "name", label: "Name" },
    { key: "set", label: "Set (minutes)", inputMode: "decimal" },
    { key: "email", label: "Email", inputMode: "email" },
    { key: "instagram", label: "Instagram" },
    { key: "slotType", label: "Slot type" },
  ];

  return (
    <div className="rounded-xl bg-muted p-3">
      {fields.map((field) => (
        <label key={field.key} className="mb-2 block text-sm">
          {field.label}
          <input
            className="mt-1 h-11 w-full rounded-lg border bg-background px-3 text-base"
            value={values[field.key]}
            inputMode={field.inputMode}
            onChange={(e) => setValues({ ...values, [field.key]: e.target.value })}
          />
        </label>
      ))}
      <p className="text-sm text-muted-foreground">The sheet works out the time.</p>
      {props.error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-red-500">
          {props.error}
        </p>
      )}
      {!asking && (
        <>
          <button
            type="button"
            className="mr-2 mt-3 h-11 rounded-lg bg-primary px-4 font-semibold text-primary-foreground disabled:opacity-50"
            disabled={props.busy || values.name.trim() === ""}
            onClick={() => props.onSave(values)}
          >
            Save
          </button>
          <button
            type="button"
            className="mr-2 h-11 rounded-lg border px-4 font-semibold"
            disabled={props.busy}
            onClick={props.onCancel}
          >
            Cancel
          </button>
          {props.existing && (
            <button
              type="button"
              className="h-11 rounded-lg px-4 font-semibold text-red-500"
              disabled={props.busy}
              onClick={() => setAsking(true)}
            >
              Delete
            </button>
          )}
        </>
      )}
      {asking && (
        <>
          <p>Delete {props.initial.name} from the sheet? This removes the row.</p>
          <button
            type="button"
            className="h-11 rounded-lg px-4 font-semibold bg-red-600 text-white"
            disabled={props.busy}
            onClick={props.onDelete}
          >
            Yes, delete
          </button>
          <button
            type="button"
            className="h-11 rounded-lg px-4 font-semibold"
            disabled={props.busy}
            onClick={() => setAsking(false)}
          >
            Keep
          </button>
        </>
      )}
    </div>
  );
}
