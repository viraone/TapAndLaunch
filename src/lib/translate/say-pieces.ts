import { createClipQueue } from "@/lib/voice/stream";
export async function sayPieces(input: {
  pieces: string[];
  fetchClip: (piece: string) => Promise<string>;
  queue: Pick<ReturnType<typeof createClipQueue>, "add" | "finish">;
  stale: () => boolean;
  onError: (error: unknown) => void;
}): Promise<void> {
  const { pieces, fetchClip, queue, stale, onError } = input;
  if (pieces.length === 0) return;
  const firstClip = await fetchClip(pieces[0]);
  if (stale()) return;
  queue.add(firstClip);
  void (async () => {
    try {
      for (let i = 1; i < pieces.length; i++) {
        const clip = await fetchClip(pieces[i]);
        if (stale()) return;
        queue.add(clip);
      }
      queue.finish();
    } catch (error) {
      if (!stale()) onError(error);
    }
  })();
}
