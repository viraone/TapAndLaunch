import { getPublishedApp } from "@/lib/pwa/data";
import { allowSearch, clientAddress } from "@/lib/domains/search-limit";
import { askDeepSeek } from "@/lib/ai/deepseek";
import { voiceConfigFor } from "@/lib/voice/app-config";
import { TranslateBodySchema, translateSystemPrompt } from "@/lib/translate/translate";

export const maxDuration = 60;

export async function POST(request: Request, context: { params: Promise<{ appSlug: string }> }) {
  const { appSlug } = await context.params;
  const published = await getPublishedApp(appSlug);
  if (!published) return Response.json({ error: "Not found" }, { status: 404 });

  const config = await voiceConfigFor(published.app.id);
  if (!config || config.mode !== "translate") {
    return Response.json({ error: "This app has no translator" }, { status: 404 });
  }

  if (!allowSearch(`translate:${clientAddress(request)}`, Date.now(), 40)) {
    return Response.json({ error: "Too many requests. Wait a minute and try again." }, { status: 429 });
  }

  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) return Response.json({ error: "Translation isn't connected yet." }, { status: 503 });

  const parsed = TranslateBodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid input" }, { status: 400 });

  try {
    const translation = (await askDeepSeek({
      system: translateSystemPrompt(parsed.data.from),
      turns: [{ role: "user", content: parsed.data.text }],
      apiKey,
      thinking: false,
    })).trim();
    return Response.json({ translation });
  } catch (error) {
    console.error("translate failed", error);
    return Response.json({ error: "Translation didn't work. Try again." }, { status: 502 });
  }
}
