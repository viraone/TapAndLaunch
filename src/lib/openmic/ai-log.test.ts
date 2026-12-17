import { describe, expect, it, vi } from "vitest";

import { buildAiLogRow, logAiExchange, type AiLogClient, type AiLogRow } from "./ai-log";

function baseInput() {
  return {
    appId: "app-1",
    hostEmail: "host@example.com",
    message: "hi",
    reply: "yo",
    outcome: "answered" as const,
  };
}

describe("buildAiLogRow", () => {
  it("cuts message to 1000, reply to 2000 and status to 300", () => {
    const row = buildAiLogRow({
      ...baseInput(),
      message: "m".repeat(1500),
      reply: "r".repeat(3000),
      status: "s".repeat(500),
    });
    expect(row.message).toHaveLength(1000);
    expect(row.reply).toHaveLength(2000);
    expect(row.status).toHaveLength(300);
  });

  it("defaults command to null, skipped to [] and status to ''", () => {
    const row = buildAiLogRow(baseInput());
    expect(row.command).toBeNull();
    expect(row.skipped).toEqual([]);
    expect(row.status).toBe("");
  });

  it("drops non-strings, cuts each skipped item to 80 and keeps at most 30", () => {
    const row = buildAiLogRow({
      ...baseInput(),
      skipped: ["x".repeat(120), 1 as unknown as string, null as unknown as string, "ok", ...Array.from({ length: 40 }, (_, i) => `s${i}`)],
    });
    expect(row.skipped).toHaveLength(30);
    expect(row.skipped[0]).toHaveLength(80);
    expect(row.skipped).toContain("ok");
    expect(row.skipped.every((item) => typeof item === "string")).toBe(true);
  });

  it("keeps command as given", () => {
    const command = { kind: "set_status", status: "on" };
    const row = buildAiLogRow({ ...baseInput(), command });
    expect(row.command).toBe(command);
  });
});

describe("logAiExchange", () => {
  const row: AiLogRow = buildAiLogRow(baseInput());

  function makeClient(insert: (row: AiLogRow) => PromiseLike<{ error: unknown }>): AiLogClient {
    return { from: vi.fn(() => ({ insert })) };
  }

  it("calls from('openmic_ai_log').insert(row) once with the row", async () => {
    const insert = vi.fn(async () => ({ error: null }));
    const client = makeClient(insert);
    await logAiExchange(client, row);
    expect(client.from).toHaveBeenCalledWith("openmic_ai_log");
    expect(insert).toHaveBeenCalledTimes(1);
    expect(insert).toHaveBeenCalledWith(row);
  });

  it("resolves when insert returns { error: null }", async () => {
    const client = makeClient(async () => ({ error: null }));
    await expect(logAiExchange(client, row)).resolves.toBeUndefined();
  });

  it("resolves and logs when insert returns an error", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const client = makeClient(async () => ({ error: { message: "boom" } }));
    await expect(logAiExchange(client, row)).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it("resolves and logs when insert rejects", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const client = makeClient(async () => {
      throw new Error("boom");
    });
    await expect(logAiExchange(client, row)).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});
