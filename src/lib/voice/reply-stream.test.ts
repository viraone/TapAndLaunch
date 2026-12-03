import { describe, expect, it } from "vitest";
import { replyStream } from "./reply-stream";
import { readEvents, type VoiceEvent } from "./stream";

describe("replyStream", () => {
  it("emits heard, reply, audio, audio, done", async () => {
    const stream = replyStream({
      heard: "hi",
      reply: async () => "Hello there my friend. How are you doing today?",
      speak: async (text) => new TextEncoder().encode(text).buffer as ArrayBuffer,
      failure: "no answer",
    });
    const events: VoiceEvent[] = [];
    await readEvents(stream, (e) => events.push(e));
    expect(events.map((e) => e.type)).toEqual(["heard", "reply", "audio", "audio", "done"]);
    const firstAudio = events.find((e) => e.type === "audio") as { type: "audio"; audio: string };
    expect(firstAudio.audio).toBe(Buffer.from("Hello there my friend.").toString("base64"));
  });

  it("emits error when reply rejects", async () => {
    const stream = replyStream({
      heard: "hi",
      reply: async () => {
        throw new Error("fail");
      },
      speak: async () => new ArrayBuffer(0),
      failure: "no answer",
    });
    const events: VoiceEvent[] = [];
    await readEvents(stream, (e) => events.push(e));
    expect(events).toEqual([{ type: "heard", heard: "hi" }, { type: "error", error: "no answer" }]);
  });
});
