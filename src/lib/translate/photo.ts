import { imageSystemPrompt, parseImageAnswer, type TranslateLang } from "./translate";

export async function readPhoto(
  dataUrl: string,
  from: TranslateLang,
  apiKey: string,
): Promise<{ text: string; translation: string } | null> {
  const base = (
    process.env.GEMINI_BASE_URL ||
    "https://generativelanguage.googleapis.com/v1beta/openai"
  ).replace(/\/$/, "");

  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(30_000),
    body: JSON.stringify({
      model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
      messages: [
        { role: "system", content: imageSystemPrompt(from) },
        {
          role: "user",
          content: [
            { type: "text", text: "Translate this picture." },
            { type: "image_url", image_url: { url: dataUrl } },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    throw new Error(`The picture service answered ${res.status}.`);
  }

  const body = await res.json();
  return parseImageAnswer(
    body.choices?.[0]?.message?.content ?? "",
  );
}
