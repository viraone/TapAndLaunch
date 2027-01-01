"use client";

import { ArrowLeftRight } from "lucide-react";
import { LANG_LABELS, otherLang } from "@/lib/translate/translate";
import type { TranslateLang } from "@/lib/translate/translate";

export function TranslateLangBar({
  from,
  onSwap,
}: {
  from: TranslateLang;
  onSwap: () => void;
}) {
  return (
    <div className="flex items-center border-b border-neutral-200 bg-white">
      <div className="flex-1 text-center text-xl text-[#3b78e7]">
        {LANG_LABELS[from]}
      </div>
      <button
        type="button"
        aria-label="Swap languages"
        onClick={onSwap}
        className="min-h-11 min-w-11 flex items-center justify-center text-[#3949ab]"
      >
        <ArrowLeftRight className="h-6 w-6" />
      </button>
      <div className="flex-1 text-center text-xl text-[#3b78e7]">
        {LANG_LABELS[otherLang(from)]}
      </div>
    </div>
  );
}
