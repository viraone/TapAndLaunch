import { afterEach, describe, expect, it, vi } from "vitest";
import { askDeepSeek } from "./deepseek";

const ask = () => askDeepSeek({ system: "s", turns: [{ role: "user", content: "hi" }], apiKey: "secret-key" });
const answer = (content: string, status = 200) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status });

afterEach(() => vi.unstubAllGlobals());

describe("askDeepSeek", () => {
  it("returns the trimmed answer", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(answer(' {"reply":"ok"} ')));
    await expect(ask()).resolves.toBe('{"reply":"ok"}');
  });

  it("asks once more when the answer is blank", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(answer("      ")).mockResolvedValueOnce(answer("second"));
    vi.stubGlobal("fetch", fetchMock);
    await expect(ask()).resolves.toBe("second");
    expect(fetchMock).toHaveBeenCalledTimes(2);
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

  it("leaves JSON mode off and allows room for the model's reasoning", async () => {
    const fetchMock = vi.fn().mockResolvedValue(answer("ok"));
    vi.stubGlobal("fetch", fetchMock);
    await ask();
    const sent = JSON.parse(fetchMock.mock.calls[0]![1].body);
    expect(sent.response_format).toBeUndefined();
    expect(sent.max_tokens).toBe(1200);
  });

  it("disables thinking when thinking is false", async () => {
    const fetchMock = vi.fn().mockResolvedValue(answer("ok"));
    vi.stubGlobal("fetch", fetchMock);
    await askDeepSeek({ system: "s", turns: [{ role: "user", content: "hi" }], apiKey: "secret-key", thinking: false });
    const sent = JSON.parse(fetchMock.mock.calls[0]![1].body);
    expect(sent.thinking).toEqual({ type: "disabled" });
  });

  it("omits thinking when thinking is undefined", async () => {
    const fetchMock = vi.fn().mockResolvedValue(answer("ok"));
    vi.stubGlobal("fetch", fetchMock);
    await ask();
    const sent = JSON.parse(fetchMock.mock.calls[0]![1].body);
    expect(sent.thinking).toBeUndefined();
  });

  it("sends a turn with parts in the fetch body as the same array", async () => {
    const fetchMock = vi.fn().mockResolvedValue(answer("ok"));
    vi.stubGlobal("fetch", fetchMock);
    const parts = [
      { type: "text" as const, text: "describe" },
      { type: "image_url" as const, image_url: { url: "https://example.com/img.png" } },
    ];
    await askDeepSeek({
      system: "s",
      turns: [{ role: "user", content: parts }],
      apiKey: "secret-key",
    });
    const sent = JSON.parse(fetchMock.mock.calls[0]![1].body);
    expect(sent.messages[1].content).toEqual(parts);
  });

  it("disables thinking on the retry and logs the empty answer", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const emptyAnswer = new Response(
      JSON.stringify({ choices: [{ message: { content: "" }, finish_reason: "length" }] }),
      { status: 200 },
    );
    const fetchMock = vi.fn().mockResolvedValueOnce(emptyAnswer).mockResolvedValueOnce(answer("ok"));
    vi.stubGlobal("fetch", fetchMock);
    await expect(ask()).resolves.toBe("ok");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const first = JSON.parse(fetchMock.mock.calls[0]![1].body);
    expect(first.thinking).toBeUndefined();
    const second = JSON.parse(fetchMock.mock.calls[1]![1].body);
    expect(second.thinking).toEqual({ type: "disabled" });
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy.mock.calls[0]![0]).toContain("finish_reason: length");
    warnSpy.mockRestore();
  });
});
