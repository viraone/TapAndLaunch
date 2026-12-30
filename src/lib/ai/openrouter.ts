import type { DeepSeekTurn } from "./deepseek";

/**
 * One answer from OpenRouter. Used by StageTime's lineup helper. The caller supplies the key; this function never logs
 * it and only puts the status, never the key, in an error.
 *
 * No `response_format`: the prompt already asks for JSON. A blank answer is asked once more, with the model's
 * reasoning switched off so it cannot use up the whole reply limit again.
 */
export async function askOpenRouter(input: {
  system: string;
  turns: DeepSeekTurn[];
  apiKey: string;
  maxTokens?: number;
  timeoutMs?: number;
}): Promise<string> {
  const base = (process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1").replace(/\/$/, "");
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { authorization: `Bearer ${input.apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: process.env.OPENROUTER_MODEL || "deepseek/deepseek-v4.1-flash",
        temperature: 0,
        max_tokens: input.maxTokens ?? 1200,
        messages: [{ role: "system", content: input.system }, ...input.turns],
        // the retry skips reasoning so it cannot use up the whole reply limit again
        ...(attempt === 1 ? { reasoning: { effort: "none" } } : {}),
      }),
      signal: AbortSignal.timeout(input.timeoutMs ?? 30_000),
    });
    const body = (await res.json().catch(() => ({}))) as { choices?: Array<{ finish_reason?: string; message?: { content?: string } }> };
    if (!res.ok) throw new Error(`OpenRouter answered ${res.status}.`);
    const content = body.choices?.[0]?.message?.content?.trim() ?? "";
    if (content) return content;
    console.warn(`OpenRouter empty answer on attempt ${attempt + 1} (finish_reason: ${body.choices?.[0]?.finish_reason ?? "none"}).`);
  }
  throw new Error("OpenRouter returned an empty answer twice.");
}
