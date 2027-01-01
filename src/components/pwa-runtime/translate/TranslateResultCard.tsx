"use client";

import { useState } from "react";
import { Volume2, Loader2, Copy, Check } from "lucide-react";
import { LANG_LABELS } from "@/lib/translate/translate";
import type { TranslateLang } from "@/lib/translate/translate";

export function TranslateResultCard({
  lang,
  text,
  busy,
  onSpeak,
}: {
  lang: TranslateLang;
  text: string;
  busy: boolean;
  onSpeak: () => void;
}) {
  const [copied, setCopied] = useState(false);

  if (!busy && !text) {
    return null;
  }

  function handleCopy() {
    navigator.clipboard.writeText(text).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      },
      () => {}
    );
  }

  return (
    <div className="m-3 rounded bg-[#3b78e7] p-4 text-white">
      <div className="flex items-center justify-between">
        <button
          type="button"
          aria-label="Listen to the translation"
          onClick={onSpeak}
          disabled={!text}
          className="flex min-h-11 items-center gap-1 disabled:opacity-40"
        >
          <Volume2 className="h-5 w-5" />
          <span className="text-sm uppercase">{LANG_LABELS[lang]}</span>
        </button>
      </div>
      <div className="mt-2">
        {busy ? (
          <Loader2 className="h-8 w-8 animate-spin" />
        ) : (
          <p
            lang={lang}
            className="whitespace-pre-wrap break-words text-2xl leading-relaxed"
          >
            {text}
          </p>
        )}
      </div>
      <div className="mt-2 flex justify-end">
        <button
          type="button"
          aria-label="Copy translation"
          onClick={handleCopy}
          className="flex min-h-11 min-w-11 items-center justify-center"
        >
          {copied ? (
            <Check className="h-5 w-5" />
          ) : (
            <Copy className="h-5 w-5" />
          )}
        </button>
      </div>
    </div>
  );
}
