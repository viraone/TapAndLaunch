import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const REPLY_ID = "11111111-1111-4111-8111-111111111111";
const FILE_PATH = `app-1/${REPLY_ID}/0-a.jpg`;

const state = vi.hoisted(() => ({
  user: { id: "user-1" } as { id: string } | null,
  editor: true,
  link: { id: "link-1", token: "t".repeat(43), client_email: "client@example.com" } as Record<
    string,
    unknown
  > | null,
  replyRow: null as Record<string, unknown> | null,
  flipped: null as Record<string, unknown> | null,
  currentStatus: null as string | null,
  updated: [] as Record<string, unknown>[],
  flipAttempted: false,
  info: {} as Record<string, { contentType: string; size: number } | undefined>,
  emails: [] as { args: unknown[]; updatedCount: number }[],
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
  }),
}));

vi.mock("@/lib/org", () => ({
  isAppEditor: async () => state.editor,
}));

vi.mock("@/lib/client-requests/reply", () => ({
  emailClientReplyOnce: async (...args: unknown[]) => {
    state.emails.push({ args, updatedCount: state.updated.length });
  },
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      const builder: Record<string, unknown> = {};
      let selected = "";
      for (const method of ["eq", "is", "in", "gte", "neq", "order", "limit"]) {
        builder[method] = () => builder;
      }
      builder.select = (columns: string) => {
        selected = columns;
        return builder;
      };
      builder.update = (row: Record<string, unknown>) => {
        state.updated.push(row);
        state.flipAttempted = true;
        return builder;
      };
      builder.maybeSingle = async () => {
        if (table === "client_request_links") return { data: state.link, error: null };
        if (table === "apps") return { data: { name: "Bakery" }, error: null };
        if (table === "client_replies") {
          if (selected === "status") {
            return { data: state.currentStatus ? { status: state.currentStatus } : null, error: null };
          }
          if (state.flipAttempted) return { data: state.flipped, error: null };
          return { data: state.replyRow, error: null };
        }
        return { data: null, error: null };
      };
      return builder;
    },
    storage: {
      from: () => ({
        info: async (path: string) => {
          const info = state.info[path];
          return info ? { data: info, error: null } : { data: null, error: { message: "not found" } };
        },
      }),
    },
  }),
}));

import { POST } from "./route";

const APP_ID = "app-1";
const originalApps = process.env.CLIENT_REQUEST_APP_IDS;

function replyRow(overrides: Record<string, unknown> = {}) {
  return {
    id: REPLY_ID,
    app_id: APP_ID,
    link_id: "link-1",
    body: "",
    files: [{ path: FILE_PATH, name: "a.jpg", type: "image/jpeg", size: 10 }],
    status: "uploading",
    created_at: "2026-12-07T12:00:00.000Z",
    files_removed_at: null,
    ...overrides,
  };
}

function post(replyId = REPLY_ID, appId = APP_ID) {
  return POST(
    new Request(`http://localhost/api/apps/${appId}/client-requests/replies/${replyId}/submit`, {
      method: "POST",
    }),
    { params: Promise.resolve({ appId, replyId }) }
  );
}

beforeEach(() => {
  process.env.CLIENT_REQUEST_APP_IDS = APP_ID;
  state.user = { id: "user-1" };
  state.editor = true;
  state.link = { id: "link-1", token: "t".repeat(43), client_email: "client@example.com" };
  state.replyRow = replyRow();
  state.flipped = { id: REPLY_ID, body: "", created_at: "2026-12-07T12:00:00.000Z" };
  state.currentStatus = null;
  state.updated = [];
  state.flipAttempted = false;
  state.info = { [FILE_PATH]: { contentType: "image/jpeg", size: 10 } };
  state.emails = [];
});

afterEach(() => {
  if (originalApps === undefined) delete process.env.CLIENT_REQUEST_APP_IDS;
  else process.env.CLIENT_REQUEST_APP_IDS = originalApps;
});

describe("POST /api/apps/[appId]/client-requests/replies/[replyId]/submit", () => {
  it("404s an app that is not switched on", async () => {
    const response = await post(REPLY_ID, "other-app");

    expect(response.status).toBe(404);
    expect(state.updated).toHaveLength(0);
  });

  it("401s when signed out", async () => {
    state.user = null;

    const response = await post();

    expect(response.status).toBe(401);
  });

  it("403s a non-editor", async () => {
    state.editor = false;

    const response = await post();

    expect(response.status).toBe(403);
  });

  it("404s a malformed reply id", async () => {
    const response = await post("not-a-uuid");

    expect(response.status).toBe(404);
  });

  it("404s when the app has no live link or the reply is not on it", async () => {
    state.link = null;
    expect((await post()).status).toBe(404);

    state.link = { id: "link-1", token: "t".repeat(43), client_email: null };
    state.replyRow = null;
    expect((await post()).status).toBe(404);
  });

  it("400s until every stored object exists with the declared type and size", async () => {
    state.info = {};
    expect((await post()).status).toBe(400);

    state.info = { [FILE_PATH]: { contentType: "application/pdf", size: 10 } };
    expect((await post()).status).toBe(400);

    state.info = { [FILE_PATH]: { contentType: "image/jpeg", size: 11 } };
    expect((await post()).status).toBe(400);

    expect(state.updated).toHaveLength(0);
  });

  it("500s a row whose stored path is outside its own folder", async () => {
    state.replyRow = replyRow({
      files: [{ path: `app-1/other-reply/0-a.jpg`, name: "a.jpg", type: "image/jpeg", size: 10 }],
    });

    const response = await post();

    expect(response.status).toBe(500);
    expect(state.updated).toHaveLength(0);
  });

  it("flips an uploading reply to sent and only then sends the email", async () => {
    const response = await post();
    const body = (await response.json()) as { ok: boolean; reply: { id: string } };

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ ok: true, reply: { id: REPLY_ID } });
    expect(state.updated).toEqual([{ status: "sent" }]);
    expect(state.emails).toHaveLength(1);
    // The flip must already be done when the email goes out.
    expect(state.emails[0]?.updatedCount).toBe(1);
    expect(state.emails[0]?.args[1]).toBe(APP_ID);
  });

  it("treats an already sent reply as a success with no second email", async () => {
    state.replyRow = replyRow({ status: "sent" });

    const response = await post();
    const body = (await response.json()) as { ok: boolean; already: boolean };

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true, already: true });
    expect(state.updated).toHaveLength(0);
    expect(state.emails).toHaveLength(0);
  });

  it("does not email when another submit won the flip", async () => {
    state.flipped = null;
    state.currentStatus = "sent";

    const response = await post();
    const body = (await response.json()) as { ok: boolean; already: boolean };

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true, already: true });
    expect(state.emails).toHaveLength(0);
  });

  it("flips an uploading reply with a send time to scheduled and sends no email", async () => {
    state.replyRow = replyRow({ scheduled_for: "2026-12-22T17:00:00.000Z" });
    const response = await post();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({
      ok: true,
      scheduled: { id: REPLY_ID, body: "", scheduledFor: "2026-12-22T17:00:00.000Z", fileCount: 1 },
    });
    expect(state.updated).toEqual([{ status: "scheduled" }]);
    expect(state.emails).toHaveLength(0);
  });

  it("treats a reply another submit already scheduled as a success", async () => {
    state.flipped = null;
    state.currentStatus = "scheduled";
    const response = await post();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true, already: true });
    expect(state.emails).toHaveLength(0);
  });
});
