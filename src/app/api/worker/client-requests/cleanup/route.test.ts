import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { POST } from "./route";

const originalKey = process.env.CLIENT_REQUEST_WORKER_KEY;

afterEach(() => {
  if (originalKey === undefined) delete process.env.CLIENT_REQUEST_WORKER_KEY;
  else process.env.CLIENT_REQUEST_WORKER_KEY = originalKey;
});

function post(authorization?: string) {
  return POST(
    new Request("http://localhost/api/worker/client-requests/cleanup", {
      method: "POST",
      headers: authorization === undefined ? undefined : { authorization },
    })
  );
}

describe("POST /api/worker/client-requests/cleanup", () => {
  it("404s when the worker key is not configured", async () => {
    delete process.env.CLIENT_REQUEST_WORKER_KEY;

    const response = await post("Bearer anything");

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ error: "Not found" });
  });

  it("401s with the wrong key", async () => {
    process.env.CLIENT_REQUEST_WORKER_KEY = "k".repeat(32);

    const response = await post(`Bearer ${"x".repeat(32)}`);

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "Unauthorized" });
  });
});
