"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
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
      <span className="block text-sm font-medium text-neutral-700">{label}</span>

      {value ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={value}
          alt={label}
          className={
            circular
              ? "h-16 w-16 rounded-full object-cover"
              : "max-h-48 rounded-xl object-contain bg-neutral-100"
          }
        />
      ) : null}

      <div className="flex flex-wrap gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="sr-only"
          onChange={handleFileChange}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="min-h-11 rounded-lg bg-neutral-900 px-4 text-sm font-medium text-white disabled:opacity-50"
        >
          {uploading ? "Uploading..." : value ? "Replace" : "Upload"}
        </button>
        {value ? (
          <button
            type="button"
            onClick={() => onChange("")}
            className="min-h-11 rounded-lg border border-neutral-300 px-4 text-sm font-medium text-neutral-700"
          >
            Remove
          </button>
        ) : null}
      </div>
    </div>
  );
}
