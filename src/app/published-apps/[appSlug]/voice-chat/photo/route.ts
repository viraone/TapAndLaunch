import { getPublishedApp } from "@/lib/pwa/data";
import { allowSearch, clientAddress } from "@/lib/domains/search-limit";
import { voiceConfigFor } from "@/lib/voice/app-config";
import { isTranslateLang } from "@/lib/translate/translate";
import { readPhoto } from "@/lib/translate/photo";

export const maxDuration = 60;

export async function POST(request: Request, context: { params: Promise<{ appSlug: string }> }) {
  const { appSlug } = await context.params;
  const published = await getPublishedApp(appSlug);
  if (!published) return Response.json({ error: "Not found" }, { status: 404 });

  const config = await voiceConfigFor(published.app.id);
  if (!config || config.mode !== "translate") {
    return Response.json({ error: "This app has no translator" }, { status: 404 });
  }

  if (!allowSearch(`translate-photo:${clientAddress(request)}`, Date.now(), 10)) {
    return Response.json({ error: "Too many requests. Wait a minute and try again." }, { status: 429 });
  }

  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    return Response.json({ error: "Photos aren't connected yet." }, { status: 503 });
  }

  const form = await request.formData().catch(() => null);
  const image = form?.get("image");
  const from = form?.get("from");
  if (
    !(image instanceof Blob) ||
    !image.type.startsWith("image/") ||
    image.size <= 0 ||
    image.size > 4 * 1024 * 1024 ||
    !isTranslateLang(from)
  ) {
    return Response.json({ error: "Invalid input" }, { status: 400 });
  }

  const dataUrl = `data:${image.type};base64,${Buffer.from(await image.arrayBuffer()).toString("base64")}`;

  try {
    const result = await readPhoto(dataUrl, from, apiKey);
    if (!result) {
      return Response.json({ error: "I couldn't read that picture. Try again." }, { status: 502 });
    }
    return Response.json(result);
  } catch (error) {
    console.error("translate photo failed", error);
    return Response.json({ error: "I couldn't read that picture. Try again." }, { status: 502 });
  }
}
