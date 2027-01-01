"use client";

import { Mic, Square, Loader2 } from "lucide-react";
import type { TranslateLang } from "@/lib/translate/translate";

export function SpeakButton({ lang, state, disabled, onTap }: { lang: TranslateLang; state: "idle" | "listening" | "working"; disabled: boolean; onTap: () => void }) {
  const bg =
    state === "listening"
      ? "bg-gradient-to-br from-[#ff5a6e] to-[#d6336c] shadow-rose-500/40"
      : lang === "en"
        ? "bg-gradient-to-br from-[#4f8cff] to-[#3b49c9] shadow-blue-500/30"
        : "bg-gradient-to-br from-[#17c3a8] to-[#0c6b63] shadow-teal-500/30";

  const dimmed = disabled && state !== "working" ? " opacity-40" : "";

  return (
    <button
      type="button"
      onClick={onTap}
      disabled={disabled}
      className={`flex h-44 w-full min-w-0 flex-col items-center justify-start gap-2 rounded-[2rem] px-2 pt-5 text-white shadow-lg transition active:scale-95 ${bg}${dimmed}`}
    >
      <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-white/20">
        {state === "listening" && (
          <span className="absolute inset-0 animate-ping rounded-full bg-white/30" />
        )}
        {state === "working" ? (
          <Loader2 className="relative h-8 w-8 animate-spin" />
        ) : state === "listening" ? (
          <Square className="relative h-8 w-8" />
        ) : (
          <Mic className="relative h-8 w-8" />
        )}
      </span>
      <span className={`font-semibold leading-relaxed ${lang === "lo" ? "text-2xl" : "text-lg"}`}>
        {state === "working"
          ? lang === "en" ? "Translating…" : "ກຳລັງແປ…"
          : state === "listening"
            ? lang === "en" ? "Stop" : "ຢຸດ"
            : lang === "en" ? "Speak English" : "ເວົ້າລາວ"}
      </span>
      {state === "idle" && (
        <span className="text-base leading-relaxed text-white/90">
          {lang === "en" ? "ເວົ້າອັງກິດ" : "Speak Lao"}
        </span>
      )}
    </button>
  );
}
