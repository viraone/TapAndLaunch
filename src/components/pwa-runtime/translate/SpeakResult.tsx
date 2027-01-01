"use client";

import { useState } from "react";
import { Volume2, Copy, Check } from "lucide-react";
import type { TranslateLang } from "@/lib/translate/translate";

export function SpeakResult({
  heard,
  heardLang,
  translation,
  lang,
  onSpeak,
}: {
  heard: string;
  heardLang: TranslateLang;
  translation: string;
  lang: TranslateLang;
  onSpeak: () => void;
}) {
  const [copied, setCopied] = useState(false);

  function handleCopy() {
    navigator.clipboard.writeText(translation).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      },
      () => {},
    );
  }

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      {heard && (
        <p lang={heardLang} className="text-lg leading-relaxed text-white/55">
          {heard}
        </p>
      )}
      {translation && (
        <>
          <p
            lang={lang}
            className={`w-full break-words font-semibold leading-relaxed text-white ${translation.length > 60 ? "text-2xl" : "text-4xl"}`}
          >
            {translation}
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              aria-label="Play again"
              onClick={onSpeak}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white transition active:scale-95"
            >
              <Volume2 className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label="Copy"
              onClick={handleCopy}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white transition active:scale-95"
            >
              {copied ? (
                <Check className="h-5 w-5" />
              ) : (
                <Copy className="h-5 w-5" />
              )}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
