export type VoiceEvent =
  | { type: "heard"; heard: string }
  | { type: "reply"; reply: string }
  | { type: "audio"; audio: string }
  | { type: "error"; error: string }
  | { type: "done" };

export function splitForSpeech(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const sentences = trimmed.split(/(?<=[.?!…])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
  const pieces: string[] = [];
  for (const sentence of sentences) {
    let piece = sentence;
    while (piece.length > 60) {
      let cut = piece.lastIndexOf(" ", 60);
      if (cut < 15) cut = piece.indexOf(" ", 60);
      if (cut < 0) break;
      pieces.push(piece.slice(0, cut).trim());
      piece = piece.slice(cut + 1).trim();
    }
    pieces.push(piece);
  }
  const result: string[] = [];
  let carry = "";
  for (const p of pieces) {
    const joined = carry ? `${carry} ${p}` : p;
    if (joined.length < 15) {
      carry = joined;
    } else {
      result.push(joined);
      carry = "";
    }
  }
  if (carry) {
    if (result.length > 0) {
      result[result.length - 1] += ` ${carry}`;
    } else {
      result.push(carry);
    }
  }
  return result;
}

export type ClipQueue = { add(clip: string): void; finish(): void; stop(): void };

export function createClipQueue(play: (clip: string, ended: () => void) => void, drained: () => void): ClipQueue {
  const clips: string[] = [];
  let playing = false;
  let finished = false;
  let stopped = false;
  let drainedCalled = false;

  function next() {
    if (stopped) return;
    if (clips.length === 0) {
      playing = false;
      if (finished && !drainedCalled) {
        drainedCalled = true;
        drained();
      }
      return;
    }
    const clip = clips.shift()!;
    playing = true;
    play(clip, () => {
      if (stopped) return;
      next();
    });
  }

  return {
    add(clip: string) {
      if (stopped) return;
      clips.push(clip);
      if (!playing) next();
    },
    finish() {
      if (stopped) return;
      finished = true;
      if (!playing && clips.length === 0 && !drainedCalled) {
        drainedCalled = true;
        drained();
      }
    },
    stop() {
      stopped = true;
    },
  };
}

/** The first complete sentence at the front of text that is still arriving, once it is at least `minimum` long. */
export function takeSentence(buffer: string, minimum: number): { sentence: string; rest: string } | null {
  const regex = /[.?!…](?=\s)|\n/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(buffer)) !== null) {
    const end = match.index + 1;
    const sentence = buffer.slice(0, end).trim();
    if (sentence.length >= minimum) {
      return { sentence, rest: buffer.slice(end).trimStart() };
    }
  }
  return null;
}

export async function readEvents(body: ReadableStream<Uint8Array>, onEvent: (event: VoiceEvent) => void): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (line.trim()) {
        onEvent(JSON.parse(line) as VoiceEvent);
      }
    }
  }
}
