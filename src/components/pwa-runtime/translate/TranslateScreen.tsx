"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Volume2, X } from "lucide-react";
import { TranslateLangBar } from "@/components/pwa-runtime/translate/TranslateLangBar";
import { TranslateActions } from "@/components/pwa-runtime/translate/TranslateActions";
import { TranslateResultCard } from "@/components/pwa-runtime/translate/TranslateResultCard";
import { HandwritingPad } from "@/components/pwa-runtime/translate/HandwritingPad";
import { ConversationPanel } from "@/components/pwa-runtime/translate/ConversationPanel";
import { useTranslateMic } from "@/components/pwa-runtime/translate/useTranslateMic";
import {
  requestPhoto,
  requestTranslation,
  sayAloud,
  shrinkImage,
  unlockAudio,
} from "@/lib/translate/client";
import {
  LANG_LABELS,
  MAX_TRANSLATE_CHARS,
  otherLang,
} from "@/lib/translate/translate";
import type { TranslateLang } from "@/lib/translate/translate";
import type { VoiceChatBlockConfig } from "@/types/database";

type View = "main" | "handwriting" | "conversation";

interface Turn {
  from: TranslateLang;
  text: string;
  translation: string;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}

export function TranslateScreen({
  config,
  live,
}: {
  config: VoiceChatBlockConfig;
  live: boolean;
}) {
  const [from, setFrom] = useState<TranslateLang>("en");
  const [text, setText] = useState("");
  const [translation, setTranslation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [view, setView] = useState<View>("main");
  const [turns, setTurns] = useState<Turn[]>([]);

  const seqRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  const translate = useCallback(async (value: string, lang: TranslateLang) => {
    const seq = seqRef.current + 1;
    seqRef.current = seq;
    if (!value.trim()) {
      setTranslation("");
      setBusy(false);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await requestTranslation(value.trim(), lang);
      if (seqRef.current !== seq) return;
      setTranslation(result);
    } catch (err) {
      if (seqRef.current !== seq) return;
      setError(messageOf(err));
      setTranslation("");
    } finally {
      if (seqRef.current === seq) setBusy(false);
    }
  }, []);

  const onHeard = useCallback(
    async (heard: string, lang: TranslateLang) => {
      if (!live) return;
      if (view === "conversation") {
        let spoken = "";
        try {
          spoken = await requestTranslation(heard, lang);
        } catch (err) {
          setError(messageOf(err));
          return;
        }
        setTurns((prev) => [...prev, { from: lang, text: heard, translation: spoken }]);
        void sayAloud(spoken, otherLang(lang)).catch(() => {});
        return;
      }
      setFrom(lang);
      setText(heard);
      void translate(heard, lang);
    },
    [live, view, translate],
  );

  const mic = useTranslateMic(onHeard, setError);

  function handleType(value: string) {
    setText(value);
    setError("");
    seqRef.current += 1;
    setBusy(false);
    setTranslation("");
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (!live) return;
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      void translate(value, from);
    }, 800);
  }

  function handleClear() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    seqRef.current += 1;
    setText("");
    setTranslation("");
    setError("");
    setBusy(false);
  }

  function handleSwap() {
    if (!live) return;
    if (mic.listening || mic.busy) return;
    const next = otherLang(from);
    const nextText = translation || text;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setFrom(next);
    setText(nextText);
    setTranslation("");
    void translate(nextText, next);
  }

  function speak(value: string, lang: TranslateLang) {
    if (!live) return;
    unlockAudio();
    sayAloud(value, lang).catch((err) => {
      setError(messageOf(err));
    });
  }

  function handleVoice() {
    if (!live) return;
    setError("");
    unlockAudio();
    mic.toggle(from);
  }

  function handleConversationMic(lang: TranslateLang) {
    if (!live) return;
    setError("");
    unlockAudio();
    mic.toggle(lang);
  }

  function handleCamera() {
    if (!live) return;
    fileInputRef.current?.click();
  }

  async function readImage(image: Blob) {
    const seq = seqRef.current + 1;
    seqRef.current = seq;
    setBusy(true);
    setError("");
    try {
      const result = await requestPhoto(image, from);
      if (seqRef.current !== seq) return;
      if (!result.text) {
        setError("I couldn't find any words in that picture.");
      } else {
        setText(result.text);
        setTranslation(result.translation);
      }
    } catch (err) {
      if (seqRef.current !== seq) return;
      setError(messageOf(err));
    } finally {
      if (seqRef.current === seq) {
        setBusy(false);
      }
    }
  }

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!live) return;
    try {
      const image = await shrinkImage(file);
      await readImage(image);
    } catch (err) {
      setError(messageOf(err));
    }
  }

  function handleHandwritingDone(blob: Blob) {
    setView("main");
    void readImage(blob);
  }

  return (
    <div className="w-full overflow-hidden bg-neutral-100 text-neutral-900">
      <div className="bg-[#3b78e7] px-4 py-4 text-white">
        <h2 className="text-2xl">{config.title || "Lao Translate"}</h2>
      </div>
      <TranslateLangBar from={from} onSwap={handleSwap} />
      {view === "main" ? (
        <>
          <div className="bg-white p-4">
            <div className="flex items-center justify-between">
              <button
                type="button"
                aria-label="Listen to your text"
                disabled={!text.trim()}
                onClick={() => speak(text, from)}
                className="flex min-h-11 items-center gap-1 disabled:opacity-40"
              >
                <Volume2 className="h-5 w-5" />
                <span className="text-sm uppercase">{LANG_LABELS[from]}</span>
              </button>
              {text ? (
                <button
                  type="button"
                  aria-label="Clear text"
                  onClick={handleClear}
                  className="flex min-h-11 min-w-11 items-center justify-center"
                >
                  <X className="h-5 w-5" />
                </button>
              ) : null}
            </div>
            <textarea
              rows={3}
              maxLength={MAX_TRANSLATE_CHARS}
              value={text}
              onChange={(e) => handleType(e.target.value)}
              className="w-full resize-none text-2xl outline-none"
              aria-label="Text to translate"
              placeholder={from === "en" ? "Enter text" : "ພິມຂໍ້ຄວາມ"}
              lang={from}
            />
            <TranslateActions
              listening={mic.listening !== null}
              busy={busy}
              onCamera={handleCamera}
              onHandwriting={() => setView("handwriting")}
              onConversation={() => setView("conversation")}
              onVoice={handleVoice}
            />
          </div>
          {error ? (
            <p role="alert" className="p-3 text-red-600">
              {error}
            </p>
          ) : null}
          <TranslateResultCard
            lang={otherLang(from)}
            text={translation}
            busy={busy}
            onSpeak={() => speak(translation, otherLang(from))}
          />
        </>
      ) : view === "handwriting" ? (
        <HandwritingPad onDone={handleHandwritingDone} onClose={() => setView("main")} />
      ) : (
        <>
          <ConversationPanel
            turns={turns}
            listening={mic.listening}
            busy={mic.busy}
            onMic={handleConversationMic}
            onClose={() => setView("main")}
          />
          {error ? (
            <p role="alert" className="p-3 text-red-600">
              {error}
            </p>
          ) : null}
        </>
      )}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleFileChange}
      />
    </div>
  );
}
