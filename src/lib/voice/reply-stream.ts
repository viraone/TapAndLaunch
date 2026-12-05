import { cleanReply } from "./speech";
import { splitForSpeech, takeSentence, type VoiceEvent } from "./stream";

/** The first sentence is spoken on its own once it is this long, so the voice starts early. */
const FIRST_MINIMUM = 6;
const NEXT_MINIMUM = 15;

/** One spoken turn as a stream: the words heard, then each sentence read aloud as soon as it is written, and the whole reply. */
export function replyStream(options: { heard: string; reply: () => AsyncIterable<string>; speak: (text: string) => Promise<ArrayBuffer>; failure: string }): ReadableStream<Uint8Array> {
  let cancelled = false;
  return new ReadableStream<Uint8Array>({
    cancel() {
      cancelled = true;
    },
    async start(controller) {
      const send = (event: VoiceEvent) => {
        if (!cancelled) controller.enqueue(new TextEncoder().encode(`${JSON.stringify(event)}\n`));
      };
      const errors: unknown[] = [];
      let speaking: Promise<void> = Promise.resolve();
      const say = (text: string) => {
        for (const piece of splitForSpeech(cleanReply(text))) {
          speaking = speaking
            .then(async () => {
              if (cancelled || errors.length) return;
              const spoken = await options.speak(piece);
              send({ type: "audio", audio: Buffer.from(spoken).toString("base64") });
            })
            .catch((error) => {
              errors.push(error);
            });
        }
      };
      try {
        send({ type: "heard", heard: options.heard });
        let full = "";
        let buffer = "";
        let minimum = FIRST_MINIMUM;
        for await (const delta of options.reply()) {
          if (cancelled) break;
          full += delta;
          buffer += delta;
          let next = takeSentence(buffer, minimum);
          while (next) {
            say(next.sentence);
            buffer = next.rest;
            minimum = NEXT_MINIMUM;
            next = takeSentence(buffer, minimum);
          }
        }
        say(buffer);
        send({ type: "reply", reply: cleanReply(full) });
        await speaking;
        if (errors.length) throw errors[0];
        send({ type: "done" });
      } catch (error) {
        await speaking;
        console.error("voice turn failed", error);
        send({ type: "error", error: options.failure });
      }
      if (!cancelled) controller.close();
    },
  });
}
