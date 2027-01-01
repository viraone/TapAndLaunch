"use client";

import { Mic, Square, Loader2 } from "lucide-react";
import type { TranslateLang } from "@/lib/translate/translate";

export function SpeakButton({ lang, state, disabled, onTap }: { lang: TranslateLang; state: "idle" | "listening" | "working"; disabled: boolean; onTap: () => void }) {
  const bg =
    state === "listening"
      ? "bg-red-600"
      : lang === "en"
        ? "bg-[#3b78e7]"
        : "bg-[#0f766e]";

  const dimmed = disabled && state !== "working" ? " opacity-40" : "";

  return (
    <button
      type="button"
      onClick={onTap}
      disabled={disabled}
      className={`flex h-36 w-full flex-col items-center justify-center gap-1 rounded-3xl text-white ${bg}${dimmed}`}
    >
      {state === "working" ? (
        <>
          <Loader2 className="h-9 w-9 animate-spin" />
          <span className="text-3xl leading-relaxed">
            {lang === "en" ? "Translating…" : "ກຳລັງແປ…"}
          </span>
        </>
      ) : state === "listening" ? (
        <>
          <Square className="h-9 w-9" />
          <span className="text-3xl leading-relaxed">
            {lang === "en" ? "Stop" : "ຢຸດ"}
          </span>
        </>
      ) : (
        <>
          <Mic className="h-9 w-9" />
          <span className="text-3xl leading-relaxed">
            {lang === "en" ? "Speak English" : "ເວົ້າລາວ"}
          </span>
          <span className="text-lg">
            {lang === "en" ? "ເວົ້າອັງກິດ" : "Speak Lao"}
          </span>
        </>
      )}
    </button>
  );
}
