"use client";

import { useCallback, useMemo, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import {
  CLIENT_REQUEST_BUCKET,
  CLIENT_REQUEST_MAX_FILE_BYTES,
} from "@/lib/client-requests/config";
import { AI_FILES_MAX, type AiFileRef, type AiUploadBody } from "@/lib/client-requests/ai-files";
import {
  CLIENT_REQUEST_TYPE_HINT,
  resolveClientRequestType,
} from "@/lib/client-requests/validation";

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    const mb = bytes / (1024 * 1024);
    return `${mb >= 10 ? mb.toFixed(0) : mb.toFixed(1)} MB`;
  }
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export function useAiAttachments(appId: string) {
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);

  const supabase = useMemo(
    () =>
      createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
        { auth: { persistSession: false, autoRefreshToken: false } },
      ),
    [],
  );

  const add = useCallback(
    (list: File[]) => {
      setFiles((current) => {
        if (current.length + list.length > AI_FILES_MAX) {
          setError(`You can attach up to ${AI_FILES_MAX} files.`);
          return current;
        }
        for (const file of list) {
          if (file.size <= 0) {
            setError(`"${file.name}" came through empty. Please choose it again.`);
            return current;
          }
          if (file.size > CLIENT_REQUEST_MAX_FILE_BYTES) {
            setError(
              `"${file.name}" is ${formatSize(file.size)}. Each file needs to be 50 MB or smaller.`,
            );
            return current;
          }
          if (!resolveClientRequestType(file.name, file.type)) {
            setError(
              `"${file.name}" isn't a file type we can attach (${CLIENT_REQUEST_TYPE_HINT}).`,
            );
            return current;
          }
        }
        setError(null);
        return [...current, ...list];
      });
    },
    [],
  );

  const remove = useCallback((index: number) => {
    setFiles((current) => current.filter((_, i) => i !== index));
    setError(null);
  }, []);

  const clear = useCallback(() => {
    setFiles([]);
    setError(null);
  }, []);

  const upload = useCallback(async (): Promise<AiFileRef[] | null> => {
    if (files.length === 0) return [];

    const types: string[] = [];
    for (const file of files) {
      const resolved = resolveClientRequestType(file.name, file.type);
      if (!resolved) {
        setError(
          `"${file.name}" isn't a file type we can attach (${CLIENT_REQUEST_TYPE_HINT}).`,
        );
        return null;
      }
      types.push(resolved);
    }

    const body: AiUploadBody = {
      files: files.map((file, i) => ({
        name: file.name,
        type: types[i],
        size: file.size,
      })),
    };

    let res: Response;
    try {
      res = await fetch(
        `/api/apps/${encodeURIComponent(appId)}/client-requests/deepseek/uploads`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
    } catch {
      setError("Couldn't prepare the upload. Check your connection and try again.");
      return null;
    }

    if (!res.ok) {
      const json = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(json?.error ?? "Couldn't prepare the upload. Please try again.");
      return null;
    }

    const data = (await res.json().catch(() => null)) as {
      uploads?: { path: string; token: string }[];
    } | null;

    if (!data?.uploads || data.uploads.length !== files.length) {
      setError("Couldn't prepare the upload. Please try again.");
      return null;
    }

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const slot = data.uploads[i];
      const uploadFile =
        file.type.toLowerCase() === types[i]
          ? file
          : new File([file], file.name, { type: types[i] });

      const { error: uploadError } = await supabase.storage
        .from(CLIENT_REQUEST_BUCKET)
        .uploadToSignedUrl(slot.path, slot.token, uploadFile, {
          contentType: types[i],
          upsert: false,
        });

      if (uploadError) {
        setError(
          `Couldn't upload "${file.name}". Check your connection and try again.`,
        );
        return null;
      }
    }

    return files.map((file, i) => ({
      name: file.name,
      type: types[i],
      size: file.size,
      path: data.uploads![i].path,
    }));
  }, [files, appId, supabase]);

  return { files, error, add, remove, clear, upload };
}
