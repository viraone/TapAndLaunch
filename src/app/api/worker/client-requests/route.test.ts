import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => {
      const query: Record<string, unknown> = {};
      for (const method of ["select", "in", "is", "not", "order"]) query[method] = () => query;
      query.limit = async () => ({ data: [], error: null });
      return query;
    },
  }),
}));

import { GET } from "./route";

const originalKey = process.env.CLIENT_REQUEST_WORKER_KEY;
const originalApps = process.env.CLIENT_REQUEST_APP_IDS;

afterEach(() => {
  if (originalKey === undefined) delete process.env.CLIENT_REQUEST_WORKER_KEY;
  else process.env.CLIENT_REQUEST_WORKER_KEY = originalKey;
  if (originalApps === undefined) delete process.env.CLIENT_REQUEST_APP_IDS;
  else process.env.CLIENT_REQUEST_APP_IDS = originalApps;
});

function get(authorization?: string) {
  return GET(
    new Request("http://localhost/api/worker/client-requests", {
      headers: authorization === undefined ? undefined : { authorization },
    })
  );
}

describe("GET /api/worker/client-requests", () => {
  it("404s when the worker key is not configured", async () => {
    delete process.env.CLIENT_REQUEST_WORKER_KEY;

    const response = await get("Bearer anything");

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ error: "Not found" });
  });

  it("401s with the wrong key", async () => {
    process.env.CLIENT_REQUEST_WORKER_KEY = "k".repeat(32);

    const response = await get(`Bearer ${"x".repeat(32)}`);

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "Unauthorized" });
  });

  it("returns the (possibly empty) queue with the right key", async () => {
    process.env.CLIENT_REQUEST_WORKER_KEY = "k".repeat(32);
    process.env.CLIENT_REQUEST_APP_IDS = "app-1";

    const response = await get(`Bearer ${"k".repeat(32)}`);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ requests: [] });
  });
});
