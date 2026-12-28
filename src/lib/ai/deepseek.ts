/** One turn in a DeepSeek chat: the host's question or an earlier answer. */
export interface DeepSeekTurn {
  role: "user" | "assistant";
  content: string;
}

export type DeepSeekPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

export type DeepSeekInput =
  | DeepSeekTurn
  | { role: "user"; content: DeepSeekPart[] };

/**
 * One answer from DeepSeek. Used by StageTime's lineup helper. The caller supplies the key; this function never logs
 * it and only puts the status, never the key, in an error.
 *
 * No `response_format: json_object`: measured 2026-11-03, it came back blank on 5 of 16 calls (0 of 16 without it), and
 * the prompt already asks for JSON. max_tokens covers the model's reasoning too, so it can't be small: at 400 the
 * reasoning alone used it up. A blank answer is asked once more.
 */
export async function askDeepSeek(input: {
  system: string;
  turns: DeepSeekInput[];
  apiKey: string;
  maxTokens?: number;
  timeoutMs?: number;
  thinking?: boolean;
}): Promise<string> {
  const base = (process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com").replace(/\/$/, "");
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { authorization: `Bearer ${input.apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: process.env.DEEPSEEK_MODEL || "deepseek-flash",
        temperature: 0,
        max_tokens: input.maxTokens ?? 1200,
        messages: [{ role: "system", content: input.system }, ...input.turns],
        // voice replies skip the model's reasoning to answer about a second sooner; the retry skips reasoning so it cannot use up the whole reply limit again
        ...(input.thinking === false || attempt === 1 ? { thinking: { type: "disabled" } } : {}),
      }),
      signal: AbortSignal.timeout(input.timeoutMs ?? 30_000),
    });
    const body = (await res.json().catch(() => ({}))) as { choices?: Array<{ finish_reason?: string; message?: { content?: string } }> };
    if (!res.ok) throw new Error(`DeepSeek answered ${res.status}.`);
    const content = body.choices?.[0]?.message?.content?.trim() ?? "";
    if (content) return content;
    console.warn(`DeepSeek empty answer on attempt ${attempt + 1} (finish_reason: ${body.choices?.[0]?.finish_reason ?? "none"}).`);
  }
  throw new Error("DeepSeek returned an empty answer twice.");
}
