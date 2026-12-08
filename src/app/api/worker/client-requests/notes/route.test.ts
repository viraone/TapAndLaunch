import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const state = vi.hoisted(() => ({
  appFilters: [] as { table: string; column: string; values: unknown[] }[],
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      const builder: Record<string, unknown> = {};
      for (const method of ["select", "is", "not", "order", "eq", "lt"]) builder[method] = () => builder;
      builder.in = (column: string, values: unknown[]) => {
        if (table === "client_requests") state.appFilters.push({ table, column, values });
        return builder;
      };
      builder.limit = async () => ({ data: [], error: null });
      return builder;
    },
  }),
}));

import { GET } from "./route";

const originalKey = process.env.CLIENT_REQUEST_WORKER_KEY;
const originalApps = process.env.CLIENT_REQUEST_APP_IDS;

function get(authorization?: string) {
  return GET(
    new Request("http://localhost/api/worker/client-requests/notes", {
      headers: authorization === undefined ? undefined : { authorization },
    })
  );
}

beforeEach(() => {
  state.appFilters = [];
});

afterEach(() => {
  if (originalKey === undefined) delete process.env.CLIENT_REQUEST_WORKER_KEY;
  else process.env.CLIENT_REQUEST_WORKER_KEY = originalKey;
  if (originalApps === undefined) delete process.env.CLIENT_REQUEST_APP_IDS;
  else process.env.CLIENT_REQUEST_APP_IDS = originalApps;
});

describe("GET /api/worker/client-requests/notes", () => {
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

  it("returns an empty queue and only asks for apps in CLIENT_REQUEST_APP_IDS", async () => {
    process.env.CLIENT_REQUEST_WORKER_KEY = "k".repeat(32);
    process.env.CLIENT_REQUEST_APP_IDS = "app-1, app-2";

    const response = await get(`Bearer ${"k".repeat(32)}`);
    const body = (await response.json()) as { requests: unknown[] };

    expect(response.status).toBe(200);
    expect(body.requests).toEqual([]);
    expect(state.appFilters).toContainEqual({
      table: "client_requests",
      column: "app_id",
      values: ["app-1", "app-2"],
    });
  });

  it("returns nothing and touches no table when the feature is off", async () => {
    process.env.CLIENT_REQUEST_WORKER_KEY = "k".repeat(32);
    delete process.env.CLIENT_REQUEST_APP_IDS;

    const response = await get(`Bearer ${"k".repeat(32)}`);
    const body = (await response.json()) as { requests: unknown[] };

    expect(response.status).toBe(200);
    expect(body.requests).toEqual([]);
    expect(state.appFilters).toEqual([]);
  });
});
