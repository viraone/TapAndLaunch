import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const state = vi.hoisted(() => ({
  user: { id: "user-1" } as { id: string } | null,
  editor: true,
  link: { id: "link-1" } as Record<string, unknown> | null,
  rows: [] as Record<string, unknown>[],
  rowsError: null as { message: string } | null,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
  }),
}));

vi.mock("@/lib/org", () => ({
  isAppEditor: async () => state.editor,
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => {
      const builder: Record<string, unknown> = {};
      for (const method of ["select", "eq", "is", "order"]) {
        builder[method] = () => builder;
      }
      builder.maybeSingle = async () => ({ data: state.link, error: null });
      builder.limit = async () => ({ data: state.rows, error: state.rowsError });
      return builder;
    },
  }),
}));

import { GET } from "./route";

const APP_ID = "app-1";
const originalApps = process.env.CLIENT_REQUEST_APP_IDS;

function get(appId = APP_ID) {
  return GET(new Request(`http://localhost/api/apps/${appId}/client-requests/replies/scheduled`), {
    params: Promise.resolve({ appId }),
  });
}

beforeEach(() => {
  process.env.CLIENT_REQUEST_APP_IDS = APP_ID;
  state.user = { id: "user-1" };
  state.editor = true;
  state.link = { id: "link-1" };
  state.rows = [];
  state.rowsError = null;
});

afterEach(() => {
  if (originalApps === undefined) delete process.env.CLIENT_REQUEST_APP_IDS;
  else process.env.CLIENT_REQUEST_APP_IDS = originalApps;
});

describe("GET /api/apps/[appId]/client-requests/replies/scheduled", () => {
  it("404s an app that is not switched on", async () => {
    expect((await get("other-app")).status).toBe(404);
  });

  it("401s when signed out", async () => {
    state.user = null;
    expect((await get()).status).toBe(401);
  });

  it("403s a non-editor", async () => {
    state.editor = false;
    expect((await get()).status).toBe(403);
  });

  it("returns an empty list when the app has no live chat link", async () => {
    state.link = null;
    const response = await get();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ scheduled: [] });
  });

  it("lists scheduled replies with their send time and file count", async () => {
    state.rows = [
      { id: "r1", body: "See you Friday", files: [], scheduled_for: "2026-12-22T17:00:00.000Z" },
      { id: "r2", body: "", files: [{ path: "a" }, { path: "b" }], scheduled_for: "2026-12-23T17:00:00.000Z" },
    ];
    const response = await get();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      scheduled: [
        { id: "r1", body: "See you Friday", scheduledFor: "2026-12-22T17:00:00.000Z", fileCount: 0 },
        { id: "r2", body: "", scheduledFor: "2026-12-23T17:00:00.000Z", fileCount: 2 },
      ],
    });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("500s when the lookup fails", async () => {
    state.rowsError = { message: "down" };
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await get();
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Couldn't load scheduled replies." });
    spy.mockRestore();
  });
});
