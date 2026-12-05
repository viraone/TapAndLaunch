export type FillerPlayer = Pick<HTMLAudioElement, "src" | "onended" | "onerror" | "play" | "pause">;
export type Filler = { done: Promise<void>; stop(): void };

/** Plays a short phrase while the answer is being made. `done` resolves when it ends, fails, is stopped, or after `limitMs`, so the answer can never be held back for good. */
export function playFiller(audio: FillerPlayer, clip: Promise<string>, limitMs = 4000): Filler {
  let settled = false;
  let finish: () => void = () => {};
  const done = new Promise<void>((resolve) => {
    const timer = setTimeout(() => finish(), limitMs);
    finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      audio.onended = null;
      audio.onerror = null;
      resolve();
    };
  });
  clip
    .then((data) => {
      if (settled) return;
      audio.src = `data:audio/mpeg;base64,${data}`;
      audio.onended = finish;
      audio.onerror = finish;
      return audio.play();
    })
    .catch(finish);
  return {
    done,
    stop() {
      if (settled) return;
      audio.pause();
      finish();
    },
  };
}
