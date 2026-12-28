"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { VOICE_MAX_SECONDS, formatVoiceTime, pickVoiceMimeType, voiceFileName, voiceFileType } from "@/lib/client-requests/voice";

interface VoiceRecordButtonProps {
  disabled?: boolean;
  onRecorded: (file: File) => void;
  onError: (message: string) => void;
}

export function VoiceRecordButton({ disabled, onRecorded, onError }: VoiceRecordButtonProps) {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const pendingRef = useRef(false);
  const mountedRef = useRef(true);
  const recordedRef = useRef(onRecorded);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  function stopStream() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }

  function clearTimer() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }

  useEffect(() => {
    recordedRef.current = onRecorded;
  });

  // Leaving the page must turn the microphone off and drop the half-made recording.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current) clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  async function start() {
    if (recording || disabled || pendingRef.current) return;
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      onError("This browser can't record audio. Attach a file instead.");
      return;
    }
    if (typeof MediaRecorder === "undefined") {
      onError("This browser can't record audio. Attach a file instead.");
      return;
    }

    let stream: MediaStream;
    pendingRef.current = true;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      onError("Microphone access was blocked. Allow it in your browser settings and try again.");
      return;
    } finally {
      pendingRef.current = false;
    }
    if (!mountedRef.current) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }

    streamRef.current = stream;
    chunksRef.current = [];

    const mimeType = pickVoiceMimeType((t) => MediaRecorder.isTypeSupported(t));
    let recorder: MediaRecorder;
    try {
      recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    } catch {
      stopStream();
      onError("Recording isn't supported here. Attach a file instead.");
      return;
    }

    recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };

    recorder.onstop = () => {
      clearTimer();
      stopStream();
      setRecording(false);
      if (!mountedRef.current) return;
      // "audio/webm;codecs=opus" is refused by the upload rules; send the plain type.
      const type = voiceFileType(recorder.mimeType || mimeType || "");
      const blob = new Blob(chunksRef.current, { type });
      chunksRef.current = [];
      if (blob.size === 0) {
        onError("That recording came through empty. Please try again.");
        return;
      }
      recordedRef.current(new File([blob], voiceFileName(type, new Date()), { type }));
    };

    recorderRef.current = recorder;
    recorder.start();
    setRecording(true);
    setElapsed(0);

    const startedAt = Date.now();
    timerRef.current = setInterval(() => {
      const seconds = Math.floor((Date.now() - startedAt) / 1000);
      setElapsed(seconds);
      if (seconds >= VOICE_MAX_SECONDS && recorder.state === "recording") recorder.stop();
    }, 500);
  }

  function stop() {
    const recorder = recorderRef.current;
    if (recorder && recorder.state === "recording") recorder.stop();
    clearTimer();
  }

  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {recording && <span className="text-sm tabular-nums text-neutral-300">{formatVoiceTime(elapsed)}</span>}
    <button
      type="button"
      onClick={recording ? stop : start}
      aria-label={recording ? "Stop recording" : "Record a voice message"}
      className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition ${
        recording
          ? "bg-red-500 text-white hover:bg-red-400"
          : "text-neutral-200 hover:bg-white/10"
      } ${disabled ? "pointer-events-none opacity-50" : ""}`}
    >
      {recording ? <Square className="h-4 w-4" /> : <Mic className="h-5 w-5" />}
    </button>
    </div>
  );
}
