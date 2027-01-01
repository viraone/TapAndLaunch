import type { TranslateBody, SayBody, TranslateLang } from "./translate";

export async function requestTranslation(
  text: string,
  from: TranslateLang,
): Promise<string> {
  const res = await fetch("/voice-chat/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, from } satisfies TranslateBody),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? "Something went wrong. Try again.");
  return body.translation;
}

export async function requestHeard(
  wav: ArrayBuffer,
  from: TranslateLang,
): Promise<string> {
  const audio = new Blob([wav], { type: "audio/wav" });
  const form = new FormData();
  form.append("audio", audio, "turn.wav");
  form.append("from", from);
  const res = await fetch("/voice-chat/listen", {
    method: "POST",
    body: form,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? "Something went wrong. Try again.");
  return body.heard;
}

export async function requestPhoto(
  image: Blob,
  from: TranslateLang,
): Promise<{ text: string; translation: string }> {
  const form = new FormData();
  form.append("image", image, "photo.jpg");
  form.append("from", from);
  const res = await fetch("/voice-chat/photo", {
    method: "POST",
    body: form,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? "Something went wrong. Try again.");
  return body;
}

let context: AudioContext | null = null;

export function unlockAudio(): void {
  context ??= new AudioContext();
  void context.resume();
}

export async function sayAloud(
  text: string,
  lang: TranslateLang,
): Promise<void> {
  if (lang === "en") {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US";
    window.speechSynthesis.speak(u);
    return;
  }

  unlockAudio();

  const res = await fetch("/voice-chat/say", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text } satisfies SayBody),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? "Something went wrong. Try again.");

  const bytes = Uint8Array.from(
    atob(body.audio),
    (c) => c.charCodeAt(0),
  );
  const buffer = await context!.decodeAudioData(bytes.buffer);
  const source = context!.createBufferSource();
  source.buffer = buffer;
  source.connect(context!.destination);
  source.start();
}

export async function shrinkImage(
  file: Blob,
  maxSide = 1600,
): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, 0, 0, width, height);

  const blob = await canvas.convertToBlob({
    type: "image/jpeg",
    quality: 0.85,
  });
  if (!blob) throw new Error("Couldn't open that picture.");
  return blob;
}

export async function requestSpeech(text: string): Promise<string> {
  const res = await fetch("/voice-chat/say", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text } satisfies SayBody),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? "Something went wrong. Try again.");
  return body.audio;
}
