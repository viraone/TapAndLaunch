import { askDeepSeek } from "@/lib/ai/deepseek";
import { imageSystemPrompt, parseImageAnswer, type TranslateLang } from "./translate";

export async function readPhoto(
  dataUrl: string,
  from: TranslateLang,
  apiKey: string,
): Promise<{ text: string; translation: string } | null> {
  const answer = await askDeepSeek({ system: imageSystemPrompt(from), turns: [{ role: "user", content: [{ type: "text", text: "Translate this picture." }, { type: "image_url", image_url: { url: dataUrl } }] }], apiKey, thinking: false, timeoutMs: 30_000 });
  return parseImageAnswer(answer);
}
