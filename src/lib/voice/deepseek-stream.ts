import type { DeepSeekTurn } from "@/lib/ai/deepseek";

/** DeepSeek's answer as it is written, so the first sentence can be spoken before the rest exists. */
export async function* streamDeepSeek(input: { system: string; turns: DeepSeekTurn[]; apiKey: string; timeoutMs?: number }): AsyncGenerator<string> {
  const base = (process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com").replace(/\/$/, "");

  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${input.apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.DEEPSEEK_MODEL || "deepseek-flash",
        temperature: 0,
        max_tokens: 1200,
        stream: true,
        thinking: { type: "disabled" },
        messages: [{ role: "system", content: input.system }, ...input.turns],
      }),
      signal: AbortSignal.timeout(input.timeoutMs ?? 30_000),
    });

    if (!res.ok || !res.body) {
      throw new Error(`DeepSeek answered ${res.status}.`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let yieldedSomething = false;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (line.startsWith("data:")) {
          const data = line.slice(5).trim();
          if (!data || data === "[DONE]") continue;
          const parsed = JSON.parse(data) as { choices?: Array<{ delta?: { content?: string } }> };
          const text = parsed.choices?.[0]?.delta?.content;
          if (text) {
            yield text;
            yieldedSomething = true;
          }
        }
      }
    }

    if (yieldedSomething) {
      return;
    }
  }

  throw new Error("DeepSeek returned an empty answer twice.");
}
