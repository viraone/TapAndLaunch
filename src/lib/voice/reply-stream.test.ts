import { describe, expect, it } from "vitest";
import { replyStream } from "./reply-stream";
import { readEvents, type VoiceEvent } from "./stream";

describe("replyStream", () => {
  it("emits heard, reply, audio, audio, done", async () => {
    const stream = replyStream({
      heard: "hi",
      reply: async function* () {
        yield "Surely. ";
        yield "Hello there my friend. ";
        yield "How are you doing today?";
      },
      speak: async (text) => new TextEncoder().encode(text).buffer as ArrayBuffer,
      failure: "no answer",
    });
    const events: VoiceEvent[] = [];
    await readEvents(stream, (e) => events.push(e));
    expect(events[0].type).toBe("heard");
    expect(events[events.length - 1].type).toBe("done");
    const audio = events
      .filter((e) => e.type === "audio")
      .map((e) => Buffer.from((e as { type: "audio"; audio: string }).audio, "base64").toString());
    expect(audio).toEqual(["Surely.", "Hello there my friend.", "How are you doing today?"]);
    const replyEvent = events.find((e) => e.type === "reply") as { type: "reply"; reply: string };
    expect(replyEvent.reply).toBe("Surely. Hello there my friend. How are you doing today?");
  });

  it("the first sentence is spoken before the answer is finished", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const stream = replyStream({
      heard: "hi",
      reply: async function* () {
        yield "Surely. ";
        await gate;
        yield "Done now, thank you.";
      },
      speak: async () => {
        release();
        return new ArrayBuffer(0);
      },
      failure: "no answer",
    });
    const events: VoiceEvent[] = [];
    await readEvents(stream, (e) => events.push(e));
    expect(events[events.length - 1].type).toBe("done");
  });

  it("the answer fails", async () => {
    const stream = replyStream({
      heard: "hi",
      reply: () => ({
        [Symbol.asyncIterator]: () => ({
          next: (): Promise<IteratorResult<string>> => Promise.reject(new Error("fail")),
        }),
      }),
      speak: async () => new ArrayBuffer(0),
      failure: "no answer",
    });
    const events: VoiceEvent[] = [];
    await readEvents(stream, (e) => events.push(e));
    expect(events).toEqual([{ type: "heard", heard: "hi" }, { type: "error", error: "no answer" }]);
  });

  it("speaking fails", async () => {
    const stream = replyStream({
      heard: "hi",
      reply: async function* () {
        yield "Hello there my friend.";
      },
      speak: async () => {
        throw new Error("fail");
      },
      failure: "no answer",
    });
    const events: VoiceEvent[] = [];
    await readEvents(stream, (e) => events.push(e));
    expect(events.map((e) => e.type)).toEqual(["heard", "reply", "error"]);
  });
});
