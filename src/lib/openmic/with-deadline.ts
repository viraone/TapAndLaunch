/** The longest a clock button waits for the network before it gives up and lights again. */
export const CLOCK_DEADLINE_MS = 8000;

/** `work`'s result, or `fallback` when it has not settled within `ms` (a rejection also gives `fallback`). */
export function withDeadline<T>(work: PromiseLike<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(fallback);
      },
    );
  });
}
