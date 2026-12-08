import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const REQUEST_ID = "11111111-2222-4333-8444-555555555555";

const state = vi.hoisted(() => ({
  row: { id: "11111111-2222-4333-8444-555555555555", app_id: "app-1", status: "new" } as Record<
    string,
    unknown
  > | null,
  updates: [] as Record<string, unknown>[],
  updateError: null as { message: string } | null,
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => {
      const builder: Record<string, unknown> = {};
      for (const method of ["select", "eq", "is", "in", "order", "limit"]) builder[method] = () => builder;
      builder.maybeSingle = async () => ({ data: state.row, error: null });
      builder.update = (values: Record<string, unknown>) => {
        state.updates.push(values);
        return builder;
      };
      builder.then = (resolve: (value: unknown) => unknown) =>
        Promise.resolve({ error: state.updateError }).then(resolve);
      return builder;
    },
  }),
}));

import { POST } from "./route";

const originalKey = process.env.CLIENT_REQUEST_WORKER_KEY;
const originalApps = process.env.CLIENT_REQUEST_APP_IDS;

function post(body: unknown, authorization?: string, requestId = REQUEST_ID) {
  return POST(
    new Request(`http://localhost/api/worker/client-requests/${requestId}/note`, {
      method: "POST",
      headers: authorization === undefined ? undefined : { authorization },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ requestId }) }
  );
}

beforeEach(() => {
  state.row = { id: REQUEST_ID, app_id: "app-1", status: "new" };
  state.updates = [];
  state.updateError = null;
  process.env.CLIENT_REQUEST_APP_IDS = "app-1";
});

afterEach(() => {
  if (originalKey === undefined) delete process.env.CLIENT_REQUEST_WORKER_KEY;
  else process.env.CLIENT_REQUEST_WORKER_KEY = originalKey;
  if (originalApps === undefined) delete process.env.CLIENT_REQUEST_APP_IDS;
  else process.env.CLIENT_REQUEST_APP_IDS = originalApps;
});

describe("POST /api/worker/client-requests/[requestId]/note", () => {
  it("404s when the worker key is not configured", async () => {
    delete process.env.CLIENT_REQUEST_WORKER_KEY;

    const response = await post({ summary: "Summary", draft: "Draft" }, "Bearer anything");

    expect(response.status).toBe(404);
  });

  it("401s with the wrong key", async () => {
    process.env.CLIENT_REQUEST_WORKER_KEY = "k".repeat(32);

    const response = await post({ summary: "Summary", draft: "Draft" }, `Bearer ${"x".repeat(32)}`);

    expect(response.status).toBe(401);
    expect(state.updates).toHaveLength(0);
  });

  it("404s a malformed request id before touching the database", async () => {
    process.env.CLIENT_REQUEST_WORKER_KEY = "k".repeat(32);

    const response = await post({ summary: "Summary", draft: "Draft" }, `Bearer ${"k".repeat(32)}`, "not-a-uuid");

    expect(response.status).toBe(404);
    expect(state.updates).toHaveLength(0);
  });

  it("400s a summary that is empty or too long", async () => {
    process.env.CLIENT_REQUEST_WORKER_KEY = "k".repeat(32);

    const empty = await post({ summary: "   ", draft: "Draft" }, `Bearer ${"k".repeat(32)}`);
    const long = await post({ summary: "x".repeat(2001), draft: "Draft" }, `Bearer ${"k".repeat(32)}`);

    expect(empty.status).toBe(400);
    expect(long.status).toBe(400);
    expect(state.updates).toHaveLength(0);
  });

  it("400s a draft over the limit", async () => {
    process.env.CLIENT_REQUEST_WORKER_KEY = "k".repeat(32);

    const response = await post(
      { summary: "Summary", draft: "x".repeat(4001) },
      `Bearer ${"k".repeat(32)}`
    );

    expect(response.status).toBe(400);
    expect(state.updates).toHaveLength(0);
  });

  it("404s a request whose app is not in CLIENT_REQUEST_APP_IDS", async () => {
    process.env.CLIENT_REQUEST_WORKER_KEY = "k".repeat(32);
    state.row = { id: REQUEST_ID, app_id: "other-app", status: "new" };

    const response = await post({ summary: "Summary", draft: "Draft" }, `Bearer ${"k".repeat(32)}`);

    expect(response.status).toBe(404);
    expect(state.updates).toHaveLength(0);
  });

  it("404s an unknown request and an unsubmitted one", async () => {
    process.env.CLIENT_REQUEST_WORKER_KEY = "k".repeat(32);
    state.row = null;
    const unknown = await post({ summary: "Summary", draft: "Draft" }, `Bearer ${"k".repeat(32)}`);

    state.row = { id: REQUEST_ID, app_id: "app-1", status: "uploading" };
    const uploading = await post({ summary: "Summary", draft: "Draft" }, `Bearer ${"k".repeat(32)}`);

    expect(unknown.status).toBe(404);
    expect(uploading.status).toBe(404);
    expect(state.updates).toHaveLength(0);
  });

  it("stores exactly the summary, draft and note time", async () => {
    process.env.CLIENT_REQUEST_WORKER_KEY = "k".repeat(32);

    const response = await post(
      { summary: "  Your client wants new hours.  ", draft: "  I'll take a look.  " },
      `Bearer ${"k".repeat(32)}`
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true });
    expect(state.updates).toHaveLength(1);
    expect(state.updates[0]).toMatchObject({
      ai_summary: "Your client wants new hours.",
      ai_draft: "I'll take a look.",
    });
    expect(typeof state.updates[0].ai_noted_at).toBe("string");
  });

  it("stores an empty draft as null", async () => {
    process.env.CLIENT_REQUEST_WORKER_KEY = "k".repeat(32);

    const response = await post({ summary: "Your client wants new hours.", draft: "" }, `Bearer ${"k".repeat(32)}`);

    expect(response.status).toBe(200);
    expect(state.updates[0].ai_draft).toBeNull();
  });
});
