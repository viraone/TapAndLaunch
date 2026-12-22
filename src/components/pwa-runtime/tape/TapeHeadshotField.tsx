"use client";

import { useState } from "react";
import { TAPE_HEADSHOT_TYPES, checkHeadshot } from "@/lib/tape-submissions/validation";

/** The photo picker: a big tap target that shows the chosen file's name and refuses a wrong type or size at once. */
export function TapeHeadshotField() {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="space-y-1">
      <p className="text-sm font-medium">
        Headshot <span className="text-destructive">*</span>
      </p>
      <label className="flex min-h-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed border-foreground/25 px-3 py-3 text-center text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary">
        <input
          type="file"
          name="headshot"
          required
          accept={TAPE_HEADSHOT_TYPES.join(",")}
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0] ?? null;
            setName(file?.name ?? "");
            setError(file ? checkHeadshot(file) : null);
          }}
        />
        <span className="font-medium">{name ? "Change photo" : "Add a photo"}</span>
        <span className="max-w-full truncate text-xs text-muted-foreground">{name || "JPG, PNG or WebP, up to 8 MB"}</span>
      </label>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <p className="text-xs text-muted-foreground">{"We use it on the flyer if you're booked."}</p>
    </div>
  );
}
