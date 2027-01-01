import { getPublishedApp } from "@/lib/pwa/data";
import { allowSearch, clientAddress } from "@/lib/domains/search-limit";
import { voiceConfigFor } from "@/lib/voice/app-config";
import { speak, speechConfig } from "@/lib/voice/speech";
import { SayBodySchema } from "@/lib/translate/translate";

export const maxDuration = 60;

export async function POST(request: Request, context: { params: Promise<{ appSlug: string }> }) {
  const { appSlug } = await context.params;
  const published = await getPublishedApp(appSlug);
  if (!published) return Response.json({ error: "Not found" }, { status: 404 });

  const config = await voiceConfigFor(published.app.id);
  if (!config || config.mode !== "translate") {
    return Response.json({ error: "This app has no translator" }, { status: 404 });
  }

  if (!allowSearch(`translate-say:${clientAddress(request)}`, Date.now(), 30)) {
    return Response.json({ error: "Too many requests. Wait a minute and try again." }, { status: 429 });
  }

  const speech = speechConfig();
  if (!speech) return Response.json({ error: "Voice isn't connected yet." }, { status: 503 });

  const parsed = SayBodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid input" }, { status: 400 });

  const voice = config.voice === "chanthavong" ? "chanthavong" : "keomany";

  try {
    const audio = await speak(parsed.data.text, voice, speech);
    return Response.json({ audio: Buffer.from(audio).toString("base64") });
  } catch (error) {
    console.error("translate say failed", error);
    return Response.json({ error: "The voice service didn't answer. Try again." }, { status: 502 });
  }
}
