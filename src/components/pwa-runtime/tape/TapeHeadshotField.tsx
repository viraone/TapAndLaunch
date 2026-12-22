"use client";

import { useState } from "react";
import { ImagePlus } from "lucide-react";
import { TAPE_HEADSHOT_TYPES, checkHeadshot } from "@/lib/tape-submissions/validation";

/** The photo picker: a big tap target that shows the chosen photo and refuses a wrong type or size at once. */
export function TapeHeadshotField() {
  const [name, setName] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function pick(file: File | null) {
    const problem = file ? checkHeadshot(file) : null;
    if (preview) URL.revokeObjectURL(preview);
    setName(file?.name ?? "");
    setError(problem);
    setPreview(file && !problem ? URL.createObjectURL(file) : null);
  }

  return (
    <div className="space-y-2">
      <p className="text-base font-medium">
        Headshot <span className="text-primary">*</span>
      </p>
      <label className="flex min-h-32 cursor-pointer items-center gap-4 rounded-2xl border-2 border-dashed border-foreground/20 bg-foreground/[0.03] p-5 transition hover:border-primary/60 has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary/30">
        <input
          type="file"
          name="headshot"
          required
          accept={TAPE_HEADSHOT_TYPES.join(",")}
          className="sr-only"
          onChange={(e) => pick(e.target.files?.[0] ?? null)}
        />
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- a local preview of the file just picked
          <img src={preview} alt="" className="size-24 shrink-0 rounded-xl object-cover" />
        ) : (
          <span aria-hidden="true" className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
            <ImagePlus className="size-6" />
          </span>
        )}
        <span className="min-w-0">
          <span className="block text-lg font-semibold">{name ? "Change photo" : "Add a photo"}</span>
          <span className="block truncate text-sm text-muted-foreground">{name || "JPG, PNG or WebP, up to 8 MB"}</span>
        </span>
      </label>
      {error && <p className="text-base text-destructive">{error}</p>}
      <p className="text-sm text-muted-foreground">{"We use it on the flyer if you're booked."}</p>
    </div>
  );
}
