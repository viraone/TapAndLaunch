"use client";

import { useEffect, useRef, useState } from "react";
import type { VoiceChatBlockConfig } from "@/types/database";
import { otherLang } from "@/lib/translate/translate";
import type { TranslateLang } from "@/lib/translate/translate";
import { requestTranslation, requestSpeech } from "@/lib/translate/client";
import { createClipQueue, splitForSpeech } from "@/lib/voice/stream";
import { sayPieces } from "@/lib/translate/say-pieces";
import { encodeWav } from "@/lib/voice/wav";
import { useTranslateMic } from "./useTranslateMic";
import { TranslateResultCard } from "./TranslateResultCard";
import { SpeakButton } from "./SpeakButton";
import { MESSAGES, errorMessage } from "@/lib/translate/messages";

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
          audio.play().catch(() => showError(new Error("Couldn't play the sound.")));
        }, () => {});
        speaking.current = queue;
        await sayPieces({ pieces: splitForSpeech(value), fetchClip: requestSpeech, queue, stale: () => speaking.current !== queue, onError: showError });
      }
    } catch (e) {
      showError(e);
    }
  }

  async function onHeard(text: string, lang: TranslateLang) {
    setFrom(lang);
    setError("");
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

  function tap(lang: TranslateLang) {
    if (!live) return;
    setError("");
    stopSound();
    unlock();
    if (!mic.listening) {
      setFrom(lang);
      setHeard("");
      setTranslation("");
    }
    mic.toggle(mic.listening ?? lang);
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

      <div className="flex flex-col gap-3 p-4">
        {(["en", "lo"] as const).map((lang) => (
          <SpeakButton
            key={lang}
            lang={lang}
            state={
              mic.listening === lang
                ? "listening"
                : (mic.busy || working) && from === lang
                  ? "working"
                  : "idle"
            }
            disabled={
              mic.busy || working || (mic.listening !== null && mic.listening !== lang)
            }
            onTap={() => tap(lang)}
          />
        ))}

        {mic.listening && (
          <div aria-live="polite" className="text-center text-neutral-500">
            <p>{MESSAGES.listening.en}</p>
            <p lang="lo">{MESSAGES.listening.lo}</p>
          </div>
        )}

        {error && (
          <div role="alert" className="text-center text-red-600">
            <p>{errorMessage(error).en}</p>
            <p lang="lo">{errorMessage(error).lo}</p>
          </div>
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
          setError("");
          unlock();
          void play(translation, otherLang(from));
        }}
      />
    </div>
  );
}
