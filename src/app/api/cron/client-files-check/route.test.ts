import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  calls: 0,
  throw: false,
  summary: { staleRequests: 2, remainingBytes: 620 * 1024 * 1024, staleEmails: 1, sizeEmails: 1 },
}));

vi.mock("@/lib/client-requests/warnings", () => ({
  runClientFilesCheck: async () => {
    state.calls += 1;
    if (state.throw) throw new Error("database down");
    return state.summary;
  },
}));

import { GET } from "./route";

const originalSecret = process.env.CRON_SECRET;

function get(authorization?: string) {
  return GET(
    new Request("http://localhost/api/cron/client-files-check", {
      headers: authorization === undefined ? undefined : { authorization },
    })
  );
}

beforeEach(() => {
  state.calls = 0;
  state.throw = false;
});

afterEach(() => {
  if (originalSecret === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = originalSecret;
});

describe("GET /api/cron/client-files-check", () => {
  it("503s without doing anything when CRON_SECRET is not set", async () => {
    delete process.env.CRON_SECRET;

    const response = await get("Bearer anything");

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({ error: "Not configured" });
    expect(state.calls).toBe(0);
  });

  it.each([
    ["a missing header", undefined],
    ["an empty header", ""],
    ["a header without Bearer", "secret-value"],
    ["a same-length wrong secret", "Bearer secret-valuX"],
    ["a different-length secret", "Bearer short"],
  ])("401s on %s", async (_label, authorization) => {
    process.env.CRON_SECRET = "secret-value";

    const response = await get(authorization);

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "Unauthorized" });
    expect(state.calls).toBe(0);
  });

  it("runs the check and returns its summary with the right header", async () => {
    process.env.CRON_SECRET = "secret-value";

    const response = await get("Bearer secret-value");

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true, ...state.summary });
    expect(state.calls).toBe(1);
  });

  it("reports a lookup failure without hiding it", async () => {
    process.env.CRON_SECRET = "secret-value";
    state.throw = true;

    const response = await get("Bearer secret-value");

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ error: "Check failed" });
  });
});
