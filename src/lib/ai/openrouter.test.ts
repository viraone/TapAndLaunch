import { afterEach, describe, expect, it, vi } from "vitest";
import { askOpenRouter } from "./openrouter";

const ask = () => askOpenRouter({ system: "s", turns: [{ role: "user", content: "hi" }], apiKey: "secret-key" });
const answer = (content: string, status = 200) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("askOpenRouter", () => {
  it("returns the trimmed answer from the default URL", async () => {
    const fetchMock = vi.fn().mockResolvedValue(answer(' {"reply":"ok"} '));
    vi.stubGlobal("fetch", fetchMock);
    await expect(ask()).resolves.toBe('{"reply":"ok"}');
    expect(String(fetchMock.mock.calls[0]![0])).toBe("https://openrouter.ai/api/v1/chat/completions");
  });

  it("sends the default model, temperature 0, max_tokens 1200 and no response_format", async () => {
    const fetchMock = vi.fn().mockResolvedValue(answer("ok"));
    vi.stubGlobal("fetch", fetchMock);
    await ask();
    const sent = JSON.parse(fetchMock.mock.calls[0]![1].body);
    expect(sent.model).toBe("deepseek/deepseek-v4.1-flash");
    expect(sent.temperature).toBe(0);
    expect(sent.max_tokens).toBe(1200);
    expect(sent.response_format).toBeUndefined();
  });

  it("asks once more with reasoning off when the answer is blank", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const emptyAnswer = new Response(
      JSON.stringify({ choices: [{ message: { content: "" }, finish_reason: "length" }] }),
      { status: 200 },
    );
    const fetchMock = vi.fn().mockResolvedValueOnce(emptyAnswer).mockResolvedValueOnce(answer("second"));
    vi.stubGlobal("fetch", fetchMock);
    await expect(ask()).resolves.toBe("second");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const first = JSON.parse(fetchMock.mock.calls[0]![1].body);
    expect(first.reasoning).toBeUndefined();
    const second = JSON.parse(fetchMock.mock.calls[1]![1].body);
    expect(second.reasoning).toEqual({ effort: "none" });
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(String(warnSpy.mock.calls[0]![0])).toContain("OpenRouter empty answer on attempt 1");
    expect(String(warnSpy.mock.calls[0]![0])).toContain("finish_reason: length");
  });

  it("gives up after two blank answers", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => answer(""));
    vi.stubGlobal("fetch", fetchMock);
    await expect(ask()).rejects.toThrow("empty answer");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not retry an error status, and never puts the key in the message", async () => {
    const fetchMock = vi.fn().mockResolvedValue(answer("nope", 401));
    vi.stubGlobal("fetch", fetchMock);
    const error: Error = await ask().catch((e) => e);
    expect(error.message).toContain("401");
    expect(error.message).not.toContain("secret-key");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("lets OPENROUTER_MODEL override the model", async () => {
    const previous = process.env.OPENROUTER_MODEL;
    process.env.OPENROUTER_MODEL = "openrouter/some-model";
    try {
      const fetchMock = vi.fn().mockResolvedValue(answer("ok"));
      vi.stubGlobal("fetch", fetchMock);
      await ask();
      const sent = JSON.parse(fetchMock.mock.calls[0]![1].body);
      expect(sent.model).toBe("openrouter/some-model");
    } finally {
      if (previous === undefined) delete process.env.OPENROUTER_MODEL;
      else process.env.OPENROUTER_MODEL = previous;
    }
  });
});
