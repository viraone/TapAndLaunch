import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const REPLY_ID = "11111111-1111-4111-8111-111111111111";
const FILE_PATH = `app-1/${REPLY_ID}/0-a.jpg`;

const state = vi.hoisted(() => ({
  user: { id: "user-1" } as { id: string } | null,
  editor: true,
  removed: null as Record<string, unknown> | null,
  deleteError: null as { message: string } | null,
  deletes: 0,
  removedPaths: [] as string[],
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
      for (const method of ["select", "eq"]) {
        builder[method] = () => builder;
      }
      builder.delete = () => {
        state.deletes += 1;
        return builder;
      };
      builder.maybeSingle = async () => ({ data: state.removed, error: state.deleteError });
      return builder;
    },
    storage: {
      from: () => ({
        remove: async (paths: string[]) => {
          state.removedPaths.push(...paths);
          return { data: [], error: null };
        },
      }),
    },
  }),
}));

import { DELETE } from "./route";

const APP_ID = "app-1";
const originalApps = process.env.CLIENT_REQUEST_APP_IDS;

function del(replyId = REPLY_ID, appId = APP_ID) {
  return DELETE(
    new Request(`http://localhost/api/apps/${appId}/client-requests/replies/scheduled/${replyId}`, {
      method: "DELETE",
    }),
    { params: Promise.resolve({ appId, replyId }) }
  );
}

beforeEach(() => {
  process.env.CLIENT_REQUEST_APP_IDS = APP_ID;
  state.user = { id: "user-1" };
  state.editor = true;
  state.removed = { id: REPLY_ID, files: [] };
  state.deleteError = null;
  state.deletes = 0;
  state.removedPaths = [];
});

afterEach(() => {
  if (originalApps === undefined) delete process.env.CLIENT_REQUEST_APP_IDS;
  else process.env.CLIENT_REQUEST_APP_IDS = originalApps;
});

describe("DELETE /api/apps/[appId]/client-requests/replies/scheduled/[replyId]", () => {
  it("404s an app that is not switched on", async () => {
    const response = await del(REPLY_ID, "other-app");
    expect(response.status).toBe(404);
    expect(state.deletes).toBe(0);
  });

  it("404s a malformed reply id", async () => {
    const response = await del("nope");
    expect(response.status).toBe(404);
    expect(state.deletes).toBe(0);
  });

  it("401s when signed out", async () => {
    state.user = null;
    const response = await del();
    expect(response.status).toBe(401);
    expect(state.deletes).toBe(0);
  });

  it("403s a non-editor", async () => {
    state.editor = false;
    const response = await del();
    expect(response.status).toBe(403);
    expect(state.deletes).toBe(0);
  });

  it("cancels a scheduled reply", async () => {
    const response = await del();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(state.deletes).toBe(1);
    expect(state.removedPaths).toEqual([]);
  });

  it("removes the cancelled reply's uploaded files", async () => {
    state.removed = { id: REPLY_ID, files: [{ path: FILE_PATH, name: "a.jpg", type: "image/jpeg", size: 10 }] };
    const response = await del();
    expect(response.status).toBe(200);
    expect(state.removedPaths).toEqual([FILE_PATH]);
  });

  it("409s when the reply was already sent or cancelled", async () => {
    state.removed = null;
    const response = await del();
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "That reply was already sent or cancelled." });
    expect(state.removedPaths).toEqual([]);
  });

  it("500s when the delete fails", async () => {
    state.removed = null;
    state.deleteError = { message: "down" };
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await del();
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Couldn't cancel that. Try again." });
    spy.mockRestore();
  });
});
