import type { DeepSeekTurn } from "./deepseek";

/**
 * One answer from the self-hosted Qwen server (the "Studio"). Used by StageTime's lineup helper. The caller supplies
 * the url and key; this function never logs them and only puts the status, never the key, in an error.
 *
 * Exactly one attempt, no retry: the lineup helper falls back to DeepSeek -> Gemini when this fails.
 */
export async function askStudio(input: {
  system: string;
  turns: DeepSeekTurn[];
  url: string;
  apiKey: string;
  maxTokens?: number;
  timeoutMs?: number;
}): Promise<string> {
  const res = await fetch(`${input.url.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: { authorization: `Bearer ${input.apiKey}`, "content-type": "application/json" },
    body: JSON.stringify({
      model: process.env.STUDIO_AI_MODEL || "Qwen3.8-Flash-Next-oQ4e-mtp",
      temperature: 0,
      max_tokens: input.maxTokens ?? 1200,
      messages: [{ role: "system", content: input.system }, ...input.turns],
      chat_template_kwargs: { enable_thinking: false },
    }),
    signal: AbortSignal.timeout(input.timeoutMs ?? 6_000),
  });
  const body = (await res.json().catch(() => ({}))) as { choices?: Array<{ message?: { content?: string } }> };
  if (!res.ok) throw new Error(`Studio answered ${res.status}.`);
  const content = body.choices?.[0]?.message?.content?.trim() ?? "";
  if (!content) throw new Error("Studio returned an empty answer.");
  return content;
}
