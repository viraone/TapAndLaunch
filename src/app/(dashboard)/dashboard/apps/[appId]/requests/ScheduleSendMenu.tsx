"use client";

import { Clock } from "lucide-react";
import { computeScheduleOptions, formatScheduledTime, type ScheduleChoice } from "@/lib/client-requests/reply-polish";

export interface ScheduleSendMenuProps {
  value: ScheduleChoice;
  onChange: (choice: ScheduleChoice) => void;
  disabled?: boolean;
}

/** Picks when the reply goes out. The real time is worked out again at the moment of sending. */
export function ScheduleSendMenu({ value, onChange, disabled }: ScheduleSendMenuProps) {
  const options = computeScheduleOptions();
  const picked = options.find((option) => option.id === value);

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white/[0.08] pl-3 pr-2 text-sm font-medium text-white ring-1 ring-white/[0.16]">
        <Clock className="h-4 w-4 shrink-0" />
        <span className="sr-only">When to send</span>
        <select
          value={value}
          onChange={(event) => onChange(event.target.value as ScheduleChoice)}
          disabled={disabled}
          className="min-h-11 min-w-0 flex-1 bg-transparent text-sm font-medium text-white outline-none disabled:opacity-40"
        >
          <option value="now" className="text-neutral-900">
            Send now
          </option>
          {options.map((option) => (
            <option key={option.id} value={option.id} className="text-neutral-900">
              {option.label}
            </option>
          ))}
        </select>
      </label>
      {picked && <span className="px-1 text-xs text-fuchsia-200">Sends {formatScheduledTime(picked.iso)}</span>}
    </div>
  );
}
