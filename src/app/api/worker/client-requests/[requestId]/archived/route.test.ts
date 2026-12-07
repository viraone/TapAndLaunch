import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { POST } from "./route";

const originalKey = process.env.CLIENT_REQUEST_WORKER_KEY;
const REQUEST_ID = "11111111-2222-4333-8444-555555555555";

afterEach(() => {
  if (originalKey === undefined) delete process.env.CLIENT_REQUEST_WORKER_KEY;
  else process.env.CLIENT_REQUEST_WORKER_KEY = originalKey;
});

function post(body: unknown, authorization?: string, requestId = REQUEST_ID) {
  return POST(
    new Request(`http://localhost/api/worker/client-requests/${requestId}/archived`, {
      method: "POST",
      headers: authorization === undefined ? undefined : { authorization },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ requestId }) }
  );
}

describe("POST /api/worker/client-requests/[requestId]/archived", () => {
  it("404s when the worker key is not configured", async () => {
    delete process.env.CLIENT_REQUEST_WORKER_KEY;

    const response = await post({ files: [] }, "Bearer anything");

    expect(response.status).toBe(404);
  });

  it("401s with the wrong key", async () => {
    process.env.CLIENT_REQUEST_WORKER_KEY = "k".repeat(32);

    const response = await post({ files: [] }, `Bearer ${"x".repeat(32)}`);

    expect(response.status).toBe(401);
  });

  it("404s a malformed request id before touching the database", async () => {
    process.env.CLIENT_REQUEST_WORKER_KEY = "k".repeat(32);

    const response = await post({ files: [] }, `Bearer ${"k".repeat(32)}`, "not-a-uuid");

    expect(response.status).toBe(404);
  });

  it("400s a body that is not a files list", async () => {
    process.env.CLIENT_REQUEST_WORKER_KEY = "k".repeat(32);

    const response = await post({ files: [{ path: "app/req/0-a.jpg", size: "big" }] }, `Bearer ${"k".repeat(32)}`);

    expect(response.status).toBe(400);
  });
});
