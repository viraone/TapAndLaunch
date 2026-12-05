import { afterEach, describe, expect, it, vi } from "vitest";
import { streamDeepSeek } from "./deepseek-stream";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("streamDeepSeek", () => {
  it("yields content pieces from SSE stream", async () => {
    const body = 'data: {"choices":[{"delta":{"content":"ab"}}]}\n\n: keep-alive\n\ndata: {"choices":[{"delta":{}}]}\n\ndata: {"choices":[{"delta":{"content":"cd"}}]}\n\ndata: [DONE]\n\n';
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(new Response(body, { status: 200 })));
    vi.stubGlobal("fetch", fetchMock);

    const pieces: string[] = [];
    for await (const piece of streamDeepSeek({ system: "sys", turns: [], apiKey: "key" })) {
      pieces.push(piece);
    }
    expect(pieces).toEqual(["ab", "cd"]);
  });

  it("throws when the response is not ok", async () => {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(new Response("err", { status: 500 })));
    vi.stubGlobal("fetch", fetchMock);

    await expect(async () => {
      for await (const _piece of streamDeepSeek({ system: "sys", turns: [], apiKey: "key" })) {
        // consume
      }
    }).rejects.toThrow("DeepSeek answered 500.");
  });

  it("retries twice and throws if empty both times", async () => {
    const body = 'data: [DONE]\n\n';
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(new Response(body, { status: 200 })));
    vi.stubGlobal("fetch", fetchMock);

    await expect(async () => {
      for await (const _piece of streamDeepSeek({ system: "sys", turns: [], apiKey: "key" })) {
        // consume
      }
    }).rejects.toThrow("DeepSeek returned an empty answer twice.");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
