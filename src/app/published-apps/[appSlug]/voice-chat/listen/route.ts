import { getPublishedApp } from "@/lib/pwa/data";
import { allowSearch, clientAddress } from "@/lib/domains/search-limit";
import { voiceConfigFor } from "@/lib/voice/app-config";
import { MAX_WAV_BYTES, listen, speechConfig } from "@/lib/voice/speech";
import { SPEECH_LANGUAGES, isTranslateLang } from "@/lib/translate/translate";

export const maxDuration = 60;

export async function POST(request: Request, context: { params: Promise<{ appSlug: string }> }) {
  const { appSlug } = await context.params;
  const published = await getPublishedApp(appSlug);
  if (!published) return Response.json({ error: "Not found" }, { status: 404 });

  const config = await voiceConfigFor(published.app.id);
  if (!config || config.mode !== "translate") {
    return Response.json({ error: "This app has no translator" }, { status: 404 });
  }

  if (!allowSearch(`translate-listen:${clientAddress(request)}`, Date.now(), 20)) {
    return Response.json({ error: "Too many requests. Wait a minute and try again." }, { status: 429 });
  }

  const speech = speechConfig();
  if (!speech) return Response.json({ error: "Voice isn't connected yet." }, { status: 503 });

  const form = await request.formData().catch(() => null);
  const audio = form?.get("audio");
  const from = form?.get("from");
  if (
    !(audio instanceof Blob) ||
    audio.size < 1000 ||
    audio.size > MAX_WAV_BYTES ||
    !isTranslateLang(from)
  ) {
    return Response.json({ error: "Invalid input" }, { status: 400 });
  }

  try {
    const heard = await listen(await audio.arrayBuffer(), speech, SPEECH_LANGUAGES[from]);
    return Response.json({ heard });
  } catch (error) {
    console.error("translate listen failed", error);
    return Response.json({ error: "I couldn't listen just now. Try again." }, { status: 502 });
  }
}
