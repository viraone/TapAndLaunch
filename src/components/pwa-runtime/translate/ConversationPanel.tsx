"use client";

import { Loader2, Mic, Square, X } from "lucide-react";
import type { TranslateLang } from "@/lib/translate/translate";

export function ConversationPanel({
  turns,
  listening,
  busy,
  onMic,
  onClose,
}: {
  turns: { from: TranslateLang; text: string; translation: string }[];
  listening: TranslateLang | null;
  busy: boolean;
  onMic: (lang: TranslateLang) => void;
  onClose: () => void;
}) {
  return (
    <div className="flex flex-col bg-white text-gray-900">
      <div className="flex items-center justify-between border-b p-3">
        <h2 className="text-lg font-semibold">Conversation</h2>
        <button
          type="button"
          aria-label="Close conversation"
          className="min-h-11 min-w-11 flex items-center justify-center rounded"
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </div>

      <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-3">
        {turns.length === 0 ? (
          <p className="py-8 text-center text-gray-500">
            Tap a language and speak.
          </p>
        ) : (
          turns.map((turn, i) => (
            <div
              key={i}
              className={`flex ${turn.from === "en" ? "justify-start" : "justify-end"}`}
            >
              <div
                className={`max-w-[80%] rounded-lg border p-3 ${
                  turn.from === "en" ? "bg-gray-50" : "bg-blue-50"
                }`}
              >
                <p className="text-sm text-gray-500">{turn.text}</p>
                <p className="mt-1 text-lg">{turn.translation}</p>
              </div>
            </div>
          ))
        )}
      </div>

      {busy && (
        <div className="flex justify-center py-2">
          <Loader2 className="animate-spin text-[#3b78e7]" size={24} />
        </div>
      )}

      <div className="flex gap-2 border-t p-3">
        <button
          type="button"
          className={`min-h-11 flex-1 rounded font-medium ${
            listening === "en"
              ? "bg-red-600 text-white"
              : "bg-[#3b78e7] text-white"
          } disabled:opacity-50`}
          disabled={busy || (listening !== null && listening !== "en")}
          onClick={() => onMic("en")}
        >
          {listening === "en" ? (
            <span className="flex items-center justify-center gap-2">
              <Square size={18} />
              Stop
            </span>
          ) : (
            <span className="flex items-center justify-center gap-2">
              <Mic size={18} />
              English
            </span>
          )}
        </button>
        <button
          type="button"
          className={`min-h-11 flex-1 rounded font-medium ${
            listening === "lo"
              ? "bg-red-600 text-white"
              : "bg-[#3b78e7] text-white"
          } disabled:opacity-50`}
          disabled={busy || (listening !== null && listening !== "lo")}
          onClick={() => onMic("lo")}
        >
          {listening === "lo" ? (
            <span className="flex items-center justify-center gap-2">
              <Square size={18} />
              Stop
            </span>
          ) : (
            <span className="flex items-center justify-center gap-2">
              <Mic size={18} />
              ລາວ
            </span>
          )}
        </button>
      </div>
    </div>
  );
}
