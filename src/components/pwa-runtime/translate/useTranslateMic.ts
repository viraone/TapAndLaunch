"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { startRecording, type Recording } from "@/lib/voice/recorder";
import { requestHeard } from "@/lib/translate/client";
import type { TranslateLang } from "@/lib/translate/translate";

export function useTranslateMic(
  onHeard: (text: string, lang: TranslateLang) => void,
  onError: (message: string) => void,
): { listening: TranslateLang | null; busy: boolean; toggle: (lang: TranslateLang) => void } {
  const [listening, setListening] = useState<TranslateLang | null>(null);
  const [busy, setBusy] = useState(false);

  const recordingRef = useRef<Recording | null>(null);
  const startingRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  const onHeardRef = useRef(onHeard);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onHeardRef.current = onHeard;
    onErrorRef.current = onError;
  }, [onHeard, onError]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (recordingRef.current) {
        recordingRef.current.cancel();
        recordingRef.current = null;
      }
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  const finish = useCallback(async (lang: TranslateLang) => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const recording = recordingRef.current;
    recordingRef.current = null;
    if (!recording) return;
    setListening(null);
    setBusy(true);
    try {
      const wav = await recording.stop();
      const text = await requestHeard(wav, lang);
      if (text) {
        onHeardRef.current(text, lang);
      } else {
        onErrorRef.current("I didn't catch that. Try again.");
      }
    } catch (error) {
      onErrorRef.current(
        error instanceof Error ? error.message : "Something went wrong.",
      );
    } finally {
      if (mountedRef.current) {
        setBusy(false);
      }
    }
  }, []);

  const toggle = useCallback(
    (lang: TranslateLang) => {
      if (busy) return;

      if (listening) {
        const recording = recordingRef.current;
        if (recording) {
          if (recording.heard()) {
            void finish(lang);
          } else {
            recording.cancel();
            recordingRef.current = null;
            setListening(null);
            onErrorRef.current("I didn't catch that. Try again.");
          }
        }
        return;
      }

      if (startingRef.current) return;
      startingRef.current = true;

      startRecording((verdict) => {
        if (verdict === "end") {
          void finish(lang);
        } else {
          if (timerRef.current) {
            clearTimeout(timerRef.current);
            timerRef.current = null;
          }
          recordingRef.current?.cancel();
          recordingRef.current = null;
          if (mountedRef.current) {
            setListening(null);
            onErrorRef.current("I didn't catch that. Try again.");
          }
        }
      })
        .then((recording) => {
          startingRef.current = false;
          if (!mountedRef.current) {
            recording.cancel();
            return;
          }
          recordingRef.current = recording;
          setListening(lang);
          timerRef.current = setTimeout(() => {
            timerRef.current = null;
            void finish(lang);
          }, 30_000);
        })
        .catch(() => {
          startingRef.current = false;
          onErrorRef.current("Allow the microphone to use Voice.");
        });
    },
    [listening, busy, finish],
  );

  return { listening, busy, toggle };
}
