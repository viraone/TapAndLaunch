import { describe, expect, it } from "vitest";
import { splitForSpeech, createClipQueue, readEvents, takeSentence, type VoiceEvent } from "./stream";

describe("splitForSpeech", () => {
  it("returns empty for empty string", () => {
    expect(splitForSpeech("")).toEqual([]);
  });

  it("splits two sentences", () => {
    expect(splitForSpeech("Hello there my friend. How are you doing today?")).toEqual(["Hello there my friend.", "How are you doing today?"]);
  });

  it("keeps short sentences together", () => {
    expect(splitForSpeech("Yes. I can help you with that today.")).toEqual(["Yes. I can help you with that today."]);
  });

  it("keeps short trailing sentence attached", () => {
    expect(splitForSpeech("I can help you with that today. Bye.")).toEqual(["I can help you with that today. Bye."]);
  });

  it("does not split on decimal point", () => {
    expect(splitForSpeech("The price is 3.5 dollars for one")).toEqual(["The price is 3.5 dollars for one"]);
  });

  it("splits long sentence on spaces", () => {
    const input = `${"a".repeat(30)} ${"b".repeat(30)} ${"c".repeat(30)}`;
    expect(splitForSpeech(input)).toEqual(["a".repeat(30), "b".repeat(30), "c".repeat(30)]);
  });
});

describe("createClipQueue", () => {
  it("plays clips one at a time and drains after finish", () => {
    const played: string[] = [];
    let endedCb: (() => void) | null = null;
    let drainedCount = 0;
    const queue = createClipQueue(
      (clip, ended) => {
        played.push(clip);
        endedCb = ended;
      },
      () => {
        drainedCount++;
      },
    );
    queue.add("1");
    queue.add("2");
    expect(played).toEqual(["1"]);
    endedCb!();
    expect(played).toEqual(["1", "2"]);
    queue.finish();
    expect(drainedCount).toBe(0);
    endedCb!();
    expect(drainedCount).toBe(1);
  });

  it("drains immediately when finish called with nothing added", () => {
    let drainedCount = 0;
    const queue = createClipQueue(
      () => {},
      () => {
        drainedCount++;
      },
    );
    queue.finish();
    expect(drainedCount).toBe(1);
  });

  it("stops after stop() and never drains", () => {
    const played: string[] = [];
    let endedCb: (() => void) | null = null;
    let drainedCount = 0;
    const queue = createClipQueue(
      (clip, ended) => {
        played.push(clip);
        endedCb = ended;
      },
      () => {
        drainedCount++;
      },
    );
    queue.add("1");
    queue.stop();
    endedCb!();
    queue.add("2");
    queue.finish();
    expect(played).toEqual(["1"]);
    expect(drainedCount).toBe(0);
  });
});

describe("readEvents", () => {
  it("parses events split across chunks", async () => {
    const encoder = new TextEncoder();
    const chunk1 = encoder.encode('{"type":"heard","heard":"ab"}\n{"type":"do');
    const chunk2 = encoder.encode('ne"}\n');
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(chunk1);
        controller.enqueue(chunk2);
        controller.close();
      },
    });
    const events: VoiceEvent[] = [];
    await readEvents(stream, (e) => events.push(e));
    expect(events).toEqual([{ type: "heard", heard: "ab" }, { type: "done" }]);
  });
});

describe("takeSentence", () => {
  it("returns the first sentence when it meets the minimum length", () => {
    expect(takeSentence("Sure. Then", 4)).toEqual({ sentence: "Sure.", rest: "Then" });
  });

  it("returns null when the sentence is too short", () => {
    expect(takeSentence("Sure.", 4)).toBeNull();
  });

  it("does not split on decimal point", () => {
    expect(takeSentence("It is 3.5", 2)).toBeNull();
  });

  it("returns the first complete sentence even if there are more", () => {
    expect(takeSentence("Ok. Here is more. x", 6)).toEqual({ sentence: "Ok. Here is more.", rest: "x" });
  });

  it("splits on newline", () => {
    expect(takeSentence("line one\nline", 4)).toEqual({ sentence: "line one", rest: "line" });
  });
});
