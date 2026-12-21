"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { ImagePlus, RefreshCw, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  EVENT_MEDIA_BUCKET,
  EVENT_MEDIA_MAX_BYTES,
  EVENT_MEDIA_TYPES,
} from "@/lib/shows/validation";
import type { EventMediaUploadBody } from "@/lib/shows/validation";

interface ImageUploadControlProps {
  appId: string;
  kind: "flyer" | "performer";
  label: string;
  value: string;
  onChange: (url: string) => void;
  circular?: boolean;
}

interface SignedSlot {
  path: string;
  token: string;
  publicUrl?: string;
  contentType: string;
}

export function ImageUploadControl({
  appId,
  kind,
  label,
  value,
  onChange,
  circular,
}: ImageUploadControlProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    if (!EVENT_MEDIA_TYPES.includes(file.type as (typeof EVENT_MEDIA_TYPES)[number])) {
      toast.error("Unsupported file type. Use JPEG, PNG, WebP, or GIF.");
      event.target.value = "";
      return;
    }

    const payload: EventMediaUploadBody = {
      kind,
      name: file.name,
      type: file.type as EventMediaUploadBody["type"],
      size: file.size,
    };

    if (file.size > EVENT_MEDIA_MAX_BYTES) {
      toast.error("File is too large. Maximum size is 8MB.");
      event.target.value = "";
      return;
    }

    setUploading(true);
    try {
      const res = await fetch(`/api/shows/${appId}/upload`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error || "Failed to request upload URL");
      }

      const slot = (await res.json()) as SignedSlot;

      const supabase = createClient();
      const { error } = await supabase.storage
        .from(EVENT_MEDIA_BUCKET)
        .uploadToSignedUrl(slot.path, slot.token, file, {
          contentType: slot.contentType,
          upsert: false,
        });

      if (error) {
        throw error;
      }

      if (slot.publicUrl) {
        onChange(slot.publicUrl);
      } else {
        const { data } = supabase.storage
          .from(EVENT_MEDIA_BUCKET)
          .getPublicUrl(slot.path);
        onChange(data.publicUrl);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  }

  return (
    <div className="space-y-2">
      <span className="block text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</span>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="sr-only"
        onChange={handleFileChange}
      />

      {!value ? (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="min-h-24 w-full rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 p-4 text-left transition hover:border-violet-400 hover:bg-violet-50/40 disabled:opacity-50"
        >
          <div className="flex items-center gap-3.5">
            <div className="h-12 w-12 shrink-0 rounded-2xl bg-gradient-to-br from-violet-100 to-fuchsia-100 text-violet-700 grid place-items-center">
              <ImagePlus className="h-6 w-6" />
            </div>
            <div className="text-left">
              <p className="text-sm font-semibold text-slate-800">
                {uploading ? "Uploading photo…" : circular ? "Tap to add headshot" : "Tap to upload flyer"}
              </p>
              <p className="text-xs text-slate-500">JPEG, PNG, WebP or GIF · up to 8 MB</p>
            </div>
          </div>
        </button>
      ) : circular ? (
        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3">
          <div className="flex flex-wrap items-center gap-3.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={value}
              alt={label}
              className="h-16 w-16 shrink-0 rounded-full object-cover ring-2 ring-violet-200"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={uploading}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-slate-900 px-4 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {uploading ? "Uploading…" : "Replace photo"}
              </button>
              <button
                type="button"
                onClick={() => onChange("")}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 text-sm font-medium text-rose-600 transition hover:bg-rose-50 hover:border-rose-200"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 sm:flex-row sm:items-center">
          <div className="shrink-0 overflow-hidden rounded-xl bg-slate-950/95 ring-1 ring-black/5 sm:w-28">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={value}
              alt={label}
              className="mx-auto block max-h-48 w-auto object-contain sm:h-32 sm:w-28"
            />
          </div>
          <div className="flex min-w-0 flex-1 flex-col justify-center gap-2.5">
            <p className="text-sm font-semibold text-slate-900">Flyer attached</p>
            <p className="text-xs leading-relaxed text-slate-500">Shown uncropped on your live calendar. Tap Replace to swap it out.</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={uploading}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-slate-900 px-4 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {uploading ? "Uploading…" : "Replace flyer"}
              </button>
              <button
                type="button"
                onClick={() => onChange("")}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 text-xs font-semibold text-rose-600 transition hover:border-rose-200 hover:bg-rose-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
