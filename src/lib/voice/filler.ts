export type FillerPlayer = Pick<HTMLAudioElement, "src" | "onended" | "onerror" | "play" | "pause">;
export type Filler = { done: Promise<void>; stop(): void };

/** Which phrase to play next: any of `count`, except the last few already used, so the same words don't come round again soon. */
export function pickClip(count: number, recent: number[], random: () => number = Math.random): number {
  const keep = Math.min(recent.length, count - 1, 10);
  const blocked = keep > 0 ? recent.slice(-keep) : [];
  const free = Array.from({ length: count }, (_, i) => i).filter((i) => !blocked.includes(i));
  return free[Math.floor(random() * free.length)] ?? 0;
}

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
