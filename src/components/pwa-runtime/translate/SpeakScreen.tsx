"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square, Loader2 } from "lucide-react";
import type { VoiceChatBlockConfig } from "@/types/database";
import { otherLang } from "@/lib/translate/translate";
import type { TranslateLang } from "@/lib/translate/translate";
import { requestTranslation, requestSpeech } from "@/lib/translate/client";
import { createClipQueue, splitForSpeech } from "@/lib/voice/stream";
import { sayPieces } from "@/lib/translate/say-pieces";
import { encodeWav } from "@/lib/voice/wav";
import { useTranslateMic } from "./useTranslateMic";
import { TranslateLangBar } from "./TranslateLangBar";
import { TranslateResultCard } from "./TranslateResultCard";

export function SpeakScreen({
  config,
  live,
}: {
  config: VoiceChatBlockConfig;
  live: boolean;
}) {
  const [from, setFrom] = useState<TranslateLang>("en");
  const [heard, setHeard] = useState("");
  const [translation, setTranslation] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");

  const player = useRef<HTMLAudioElement | null>(null);
  const speaking = useRef<ReturnType<typeof createClipQueue> | null>(null);

  const mic = useTranslateMic(onHeard, setError);

  function unlock() {
    if (player.current === null) {
      const audio = new Audio(
        URL.createObjectURL(
          new Blob([encodeWav(new Float32Array(1600))], {
            type: "audio/wav",
          }),
        ),
      );
      void audio.play().catch(() => undefined);
      player.current = audio;
    }
    window.speechSynthesis?.speak(new SpeechSynthesisUtterance(""));
  }

  function stopSound() {
    speaking.current?.stop();
    speaking.current = null;
    player.current?.pause();
    window.speechSynthesis?.cancel();
  }

  function showError(e: unknown) {
    setError(e instanceof Error ? e.message : "Something went wrong.");
  }

  async function play(value: string, lang: TranslateLang) {
    try {
      stopSound();
      if (lang === "en") {
        const u = new SpeechSynthesisUtterance(value);
        u.lang = "en-US";
        window.speechSynthesis.speak(u);
      } else {
        const audio = player.current;
        if (!audio) return;
        const queue = createClipQueue((clip, ended) => {
          audio.src = `data:audio/mpeg;base64,${clip}`;
          audio.onended = ended;
          audio.onerror = ended;
          audio.play().catch(showError);
        }, () => {});
        speaking.current = queue;
        await sayPieces({ pieces: splitForSpeech(value), fetchClip: requestSpeech, queue, stale: () => speaking.current !== queue, onError: showError });
      }
    } catch (e) {
      showError(e);
    }
  }

  async function onHeard(text: string, lang: TranslateLang) {
    setHeard(text);
    setTranslation("");
    setWorking(true);
    try {
      const result = await requestTranslation(text, lang);
      setTranslation(result);
      await play(result, otherLang(lang));
    } catch (e) {
      showError(e);
    } finally {
      setWorking(false);
    }
  }

  function tap() {
    if (!live) return;
    setError("");
    stopSound();
    unlock();
    if (!mic.listening) {
      setHeard("");
      setTranslation("");
    }
    mic.toggle(from);
  }

  function swap() {
    if (mic.listening || mic.busy || working) return;
    stopSound();
    setFrom(otherLang(from));
    setHeard("");
    setTranslation("");
    setError("");
  }

  useEffect(() => {
    return () => {
      speaking.current?.stop();
      speaking.current = null;
      player.current?.pause();
      window.speechSynthesis?.cancel();
    };
  }, []);

  return (
    <div className="w-full bg-white text-neutral-900">
      <div className="bg-[#3b78e7] px-4 py-4 text-white">
        <h2 className="text-2xl">{config.title || "Lao Translate"}</h2>
      </div>

      <TranslateLangBar from={from} onSwap={swap} />

      <div className="flex flex-col items-center gap-4 p-6">
        <button
          type="button"
          onClick={tap}
          disabled={mic.busy || working}
          className={`flex h-44 w-44 flex-col items-center justify-center gap-1 rounded-full text-white ${
            mic.listening
              ? "bg-red-600"
              : mic.busy || working
                ? "bg-[#3b78e7] opacity-70"
                : "bg-[#3b78e7]"
          }`}
        >
          {mic.busy || working ? (
            <>
              <Loader2 className="h-12 w-12 animate-spin" />
              <span className="text-2xl">Translating…</span>
            </>
          ) : mic.listening ? (
            <>
              <Square className="h-12 w-12" />
              <span className="text-2xl">Stop</span>
            </>
          ) : (
            <>
              <Mic className="h-12 w-12" />
              <span className="text-2xl">Speak</span>
              <span className="text-sm">
                {from === "en" ? "in English" : "ເປັນພາສາລາວ"}
              </span>
            </>
          )}
        </button>

        <p className="text-neutral-500" aria-live="polite">
          {mic.listening ? "Listening… pause when you're done" : ""}
        </p>

        {error && (
          <p role="alert" className="text-red-600">
            {error}
          </p>
        )}

        {heard && (
          <p lang={from} className="text-center text-lg text-neutral-500">
            {heard}
          </p>
        )}
      </div>

      <TranslateResultCard
        lang={otherLang(from)}
        text={translation}
        busy={false}
        onSpeak={() => {
          unlock();
          void play(translation, otherLang(from));
        }}
      />
    </div>
  );
}
