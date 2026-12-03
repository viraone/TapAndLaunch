import { splitForSpeech, type VoiceEvent } from "./stream";

export function replyStream(options: { heard: string; reply: () => Promise<string>; speak: (text: string) => Promise<ArrayBuffer>; failure: string }): ReadableStream<Uint8Array> {
  let cancelled = false;
  return new ReadableStream<Uint8Array>({
    cancel() {
      cancelled = true;
    },
    async start(controller) {
      const send = (event: VoiceEvent) => {
        if (!cancelled) {
          controller.enqueue(new TextEncoder().encode(`${JSON.stringify(event)}\n`));
        }
      };
      try {
        send({ type: "heard", heard: options.heard });
        const reply = await options.reply();
        send({ type: "reply", reply });
        for (const piece of splitForSpeech(reply)) {
          if (cancelled) break;
          const spoken = await options.speak(piece);
          send({ type: "audio", audio: Buffer.from(spoken).toString("base64") });
        }
        send({ type: "done" });
      } catch (error) {
        console.error("voice turn failed", error);
        send({ type: "error", error: options.failure });
      }
      if (!cancelled) controller.close();
    },
  });
}
