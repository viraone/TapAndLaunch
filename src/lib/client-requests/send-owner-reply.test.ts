import { describe, expect, it } from "vitest";
import { checkReplyFiles, sendOwnerReply } from "./send-owner-reply";

function fakeFetch(responses: { status: number; body: unknown }[]) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const impl = (async (url: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    const next = responses[calls.length - 1];
    return new Response(JSON.stringify(next.body), { status: next.status });
  }) as typeof fetch;
  return { impl, calls };
}

const noUpload = async () => true;
const AT = "2026-12-22T17:00:00.000Z";
function photo() {
  return new File(["x"], "a.jpg", { type: "image/jpeg" });
}

describe("checkReplyFiles", () => {
  it("accepts a photo and returns its type", () => {
    expect(checkReplyFiles([{ name: "a.jpg", type: "image/jpeg", size: 10 }])).toEqual({
      ok: true,
      types: ["image/jpeg"],
    });
  });

  it("rejects an empty file", () => {
    expect(checkReplyFiles([{ name: "a.jpg", type: "image/jpeg", size: 0 }])).toEqual({
      ok: false,
      error: '"a.jpg" came through empty. Please choose it again.',
    });
  });

  it("rejects a file type the chat cannot take", () => {
    expect(checkReplyFiles([{ name: "a.pdf", type: "application/pdf", size: 10 }]).ok).toBe(false);
  });
});

describe("sendOwnerReply", () => {
  it("sends a text-only reply in one call", async () => {
    const { impl, calls } = fakeFetch([
      { status: 200, body: { reply: { id: "r1", body: "Hi", createdAt: "2026-12-21T18:00:00.000Z" } } },
    ]);
    const result = await sendOwnerReply({
      appId: "app-1",
      body: "  Hi  ",
      files: [],
      uploadFile: noUpload,
      fetchImpl: impl,
    });
    expect(result).toEqual({
      ok: true,
      kind: "sent",
      reply: { id: "r1", body: "Hi", createdAt: "2026-12-21T18:00:00.000Z" },
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("/api/apps/app-1/client-requests/replies");
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ body: "Hi", files: [], scheduledFor: null });
  });

  it("returns a scheduled text-only reply", async () => {
    const { impl, calls } = fakeFetch([
      { status: 200, body: { scheduled: { id: "r1", body: "Hi", scheduledFor: AT, fileCount: 0 } } },
    ]);
    const result = await sendOwnerReply({
      appId: "app-1",
      body: "Hi",
      files: [],
      scheduledFor: AT,
      uploadFile: noUpload,
      fetchImpl: impl,
    });
    expect(result).toEqual({
      ok: true,
      kind: "scheduled",
      scheduled: { id: "r1", body: "Hi", scheduledFor: AT, fileCount: 0 },
    });
    expect(JSON.parse(String(calls[0].init?.body)).scheduledFor).toBe(AT);
  });

  it("passes the server's error through", async () => {
    const { impl } = fakeFetch([{ status: 400, body: { error: "Pick a send time in the future." } }]);
    const result = await sendOwnerReply({
      appId: "app-1",
      body: "Hi",
      files: [],
      uploadFile: noUpload,
      fetchImpl: impl,
    });
    expect(result).toEqual({ ok: false, error: "Pick a send time in the future." });
  });

  it("uploads each file then submits", async () => {
    const { impl, calls } = fakeFetch([
      { status: 200, body: { replyId: "r1", uploads: [{ path: "p", token: "t" }] } },
      { status: 200, body: { ok: true } },
    ]);
    const uploads: { slot: unknown; name: string; contentType: string }[] = [];
    const progress: string[] = [];
    const result = await sendOwnerReply({
      appId: "app-1",
      body: "",
      files: [photo()],
      uploadFile: async (slot, file, contentType) => {
        uploads.push({ slot, name: file.name, contentType });
        return true;
      },
      onProgress: (text) => progress.push(text),
      fetchImpl: impl,
    });
    expect(result).toEqual({ ok: true, kind: "sent", reply: null });
    expect(uploads).toEqual([{ slot: { path: "p", token: "t" }, name: "a.jpg", contentType: "image/jpeg" }]);
    expect(calls[1].url).toBe("/api/apps/app-1/client-requests/replies/r1/submit");
    expect(progress).toEqual(["Uploading your file…", "Finishing…"]);
  });

  it("returns scheduled when the submit route scheduled a reply with files", async () => {
    const { impl } = fakeFetch([
      { status: 200, body: { replyId: "r1", uploads: [{ path: "p", token: "t" }] } },
      { status: 200, body: { ok: true, scheduled: { id: "r1", body: "", scheduledFor: AT, fileCount: 1 } } },
    ]);
    const result = await sendOwnerReply({
      appId: "app-1",
      body: "",
      files: [photo()],
      scheduledFor: AT,
      uploadFile: noUpload,
      fetchImpl: impl,
    });
    expect(result).toEqual({
      ok: true,
      kind: "scheduled",
      scheduled: { id: "r1", body: "", scheduledFor: AT, fileCount: 1 },
    });
  });

  it("stops before the submit when an upload fails", async () => {
    const { impl, calls } = fakeFetch([
      { status: 200, body: { replyId: "r1", uploads: [{ path: "p", token: "t" }] } },
    ]);
    const result = await sendOwnerReply({
      appId: "app-1",
      body: "",
      files: [photo()],
      uploadFile: async () => false,
      fetchImpl: impl,
    });
    expect(result).toEqual({
      ok: false,
      error: 'Couldn\'t upload "a.jpg". Check your connection and try again.',
    });
    expect(calls).toHaveLength(1);
  });
});
