import { afterEach, describe, expect, it, vi } from "vitest";
import { askStudio } from "./studio";

const ask = () =>
  askStudio({ system: "s", turns: [{ role: "user", content: "hi" }], url: "https://studio.example/v1/", apiKey: "secret-key" });
const answer = (content: string, status = 200) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status });

afterEach(() => vi.unstubAllGlobals());

describe("askStudio", () => {
  it("posts to the chat/completions endpoint and returns the trimmed answer", async () => {
    const fetchMock = vi.fn().mockResolvedValue(answer(' {"reply":"ok"} '));
    vi.stubGlobal("fetch", fetchMock);
    await expect(ask()).resolves.toBe('{"reply":"ok"}');
    expect(fetchMock.mock.calls[0]![0]).toBe("https://studio.example/v1/chat/completions");
    expect(fetchMock.mock.calls[0]![1].headers.authorization).toBe("Bearer secret-key");
    const sent = JSON.parse(fetchMock.mock.calls[0]![1].body);
    expect(sent.chat_template_kwargs).toEqual({ enable_thinking: false });
  });

  it("rejects an error status", async () => {
    const fetchMock = vi.fn().mockResolvedValue(answer("nope", 500));
    vi.stubGlobal("fetch", fetchMock);
    await expect(ask()).rejects.toThrow("Studio answered 500.");
  });

  it("rejects an empty answer after exactly one attempt", async () => {
    const fetchMock = vi.fn().mockResolvedValue(answer("      "));
    vi.stubGlobal("fetch", fetchMock);
    await expect(ask()).rejects.toThrow("Studio returned an empty answer.");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
