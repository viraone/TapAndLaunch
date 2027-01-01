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
import { SpeakResult } from "./SpeakResult";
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

  const idle = !heard && !translation && !error && !mic.listening && !mic.busy && !working;

  return (
    <div className={`flex w-full flex-col bg-[#0b1020] bg-[radial-gradient(ellipse_70%_40%_at_50%_40%,rgba(59,120,231,0.22),transparent)] text-white ${live ? "h-dvh" : "min-h-[640px]"}`}>
      <h2 className="px-5 pt-[calc(env(safe-area-inset-top)+1.25rem)] pb-2 text-center text-lg font-bold uppercase tracking-[0.25em] text-white/60">{config.title || "Lao Translate"}</h2>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 py-3">
        <div className="my-auto flex flex-col items-center gap-5">
          {idle && (
            <div className="text-center">
              <p className="text-[1.75rem] font-bold leading-snug text-white/85">Tap a button and talk</p>
              <p lang="lo" className="mt-2 text-2xl font-bold leading-relaxed text-white/50">ກົດປຸ່ມແລ້ວເວົ້າ</p>
            </div>
          )}
          {mic.listening && (
            <div aria-live="polite" className="flex flex-col items-center gap-4 text-center">
              <div aria-hidden="true" className="flex h-14 items-center gap-1.5">
                {(["40%", "70%", "100%", "70%", "40%"] as const).map((height, i) => (
                  <span
                    key={i}
                    className="w-2 animate-pulse rounded-full bg-white/80"
                    style={{ height, animationDelay: `${i * 150}ms` }}
                  />
                ))}
              </div>
              <p className="text-lg text-white/85">{MESSAGES.listening.en}</p>
              <p lang="lo" className="text-lg leading-relaxed text-white/50">{MESSAGES.listening.lo}</p>
            </div>
          )}
          {error && (
            <div role="alert" className="w-full rounded-2xl bg-red-500/15 p-4 text-center text-red-200">
              <p>{errorMessage(error).en}</p>
              <p lang="lo" className="mt-1 leading-relaxed">{errorMessage(error).lo}</p>
            </div>
          )}
          <SpeakResult
            heard={heard}
            heardLang={from}
            translation={translation}
            lang={otherLang(from)}
            onSpeak={() => {
              setError("");
              unlock();
              void play(translation, otherLang(from));
            }}
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 px-4 pt-2 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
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
      </div>
    </div>
  );
}
