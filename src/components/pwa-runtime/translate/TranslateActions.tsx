"use client";

import { Camera, PenLine, Users, Mic, Square } from "lucide-react";

export function TranslateActions({
  listening,
  busy,
  onCamera,
  onHandwriting,
  onConversation,
  onVoice,
}: {
  listening: boolean;
  busy: boolean;
  onCamera: () => void;
  onHandwriting: () => void;
  onConversation: () => void;
  onVoice: () => void;
}) {
  return (
    <div className="grid grid-cols-4 bg-white">
      <button
        type="button"
        onClick={onCamera}
        disabled={listening || busy}
        className="flex min-h-11 flex-col items-center justify-center gap-1 py-3 disabled:opacity-40"
      >
        <Camera className="h-7 w-7 text-[#3949ab]" />
        <span className="text-[13px] text-neutral-800">Camera</span>
      </button>
      <button
        type="button"
        onClick={onHandwriting}
        disabled={listening || busy}
        className="flex min-h-11 flex-col items-center justify-center gap-1 py-3 disabled:opacity-40"
      >
        <PenLine className="h-7 w-7 text-[#3949ab]" />
        <span className="text-[13px] text-neutral-800">Handwriting</span>
      </button>
      <button
        type="button"
        onClick={onConversation}
        disabled={listening || busy}
        className="flex min-h-11 flex-col items-center justify-center gap-1 py-3 disabled:opacity-40"
      >
        <Users className="h-7 w-7 text-[#3949ab]" />
        <span className="text-[13px] text-neutral-800">Conversation</span>
      </button>
      <button
        type="button"
        onClick={onVoice}
        disabled={busy}
        className="flex min-h-11 flex-col items-center justify-center gap-1 py-3 disabled:opacity-40"
      >
        {listening ? (
          <Square className="h-7 w-7 text-red-600" />
        ) : (
          <Mic className="h-7 w-7 text-[#3949ab]" />
        )}
        <span className="text-[13px] text-neutral-800">
          {listening ? "Stop" : "Voice"}
        </span>
      </button>
    </div>
  );
}
