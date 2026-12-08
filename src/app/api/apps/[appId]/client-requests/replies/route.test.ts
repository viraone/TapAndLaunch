import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const state = vi.hoisted(() => ({
  user: { id: "user-1" } as { id: string } | null,
  editor: true,
  link: { id: "link-1", token: "t".repeat(43), client_email: "client@example.com" } as Record<
    string,
    unknown
  > | null,
  app: { name: "Bakery" } as Record<string, unknown> | null,
  inserted: [] as Record<string, unknown>[],
  reply: { id: "reply-1", body: "Thanks!", created_at: "2026-12-07T12:00:00.000Z" },
  earlierCount: 0,
  notified: [] as Record<string, unknown>[],
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
  }),
}));

vi.mock("@/lib/org", () => ({
  isAppEditor: async () => state.editor,
}));

vi.mock("@/lib/client-requests/notify", () => ({
  notifyClientReply: async (input: Record<string, unknown>) => {
    state.notified.push(input);
  },
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      const builder: Record<string, unknown> = {};
      for (const method of ["select", "eq", "is", "in", "gte", "neq", "order", "limit", "delete"]) {
        builder[method] = () => builder;
      }
      builder.insert = (row: Record<string, unknown>) => {
        state.inserted.push(row);
        return builder;
      };
      builder.update = () => builder;
      builder.maybeSingle = async () => {
        if (table === "client_request_links") return { data: state.link, error: null };
        if (table === "apps") return { data: state.app, error: null };
        return { data: null, error: null };
      };
      builder.single = async () => ({ data: state.reply, error: null });
      // The "was there another reply in the last ten minutes?" count query ends here.
      builder.then = (resolve: (value: unknown) => unknown) =>
        Promise.resolve({ data: null, count: state.earlierCount, error: null }).then(resolve);
      return builder;
    },
  }),
}));

import { POST } from "./route";

const APP_ID = "app-1";
const originalApps = process.env.CLIENT_REQUEST_APP_IDS;

function post(body: unknown, appId = APP_ID) {
  return POST(
    new Request(`http://localhost/api/apps/${appId}/client-requests/replies`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ appId }) }
  );
}

beforeEach(() => {
  process.env.CLIENT_REQUEST_APP_IDS = APP_ID;
  state.user = { id: "user-1" };
  state.editor = true;
  state.link = { id: "link-1", token: "t".repeat(43), client_email: "client@example.com" };
  state.app = { name: "Bakery" };
  state.inserted = [];
  state.reply = { id: "reply-1", body: "Thanks!", created_at: "2026-12-07T12:00:00.000Z" };
  state.earlierCount = 0;
  state.notified = [];
});

afterEach(() => {
  if (originalApps === undefined) delete process.env.CLIENT_REQUEST_APP_IDS;
  else process.env.CLIENT_REQUEST_APP_IDS = originalApps;
});

describe("POST /api/apps/[appId]/client-requests/replies", () => {
  it("404s an app that is not switched on", async () => {
    const response = await post({ body: "Hello" }, "other-app");

    expect(response.status).toBe(404);
    expect(state.inserted).toHaveLength(0);
  });

  it("401s when signed out", async () => {
    state.user = null;

    const response = await post({ body: "Hello" });

    expect(response.status).toBe(401);
    expect(state.inserted).toHaveLength(0);
  });

  it("403s a non-editor", async () => {
    state.editor = false;

    const response = await post({ body: "Hello" });

    expect(response.status).toBe(403);
    expect(state.inserted).toHaveLength(0);
  });

  it("400s an empty reply", async () => {
    const response = await post({ body: "   " });

    expect(response.status).toBe(400);
    expect(state.inserted).toHaveLength(0);
  });

  it("writes the reply to the live link and emails the client once", async () => {
    const response = await post({ body: "  Thanks!  " });
    const body = (await response.json()) as { reply: { id: string; body: string } };

    expect(response.status).toBe(200);
    expect(body.reply).toMatchObject({ id: "reply-1", body: "Thanks!" });
    expect(state.inserted).toEqual([{ app_id: APP_ID, link_id: "link-1", body: "Thanks!" }]);
    expect(state.notified).toHaveLength(1);
    expect(state.notified[0]).toMatchObject({
      appName: "Bakery",
      to: "client@example.com",
    });
    expect(String(state.notified[0].chatUrl)).toMatch(new RegExp(`/request/${"t".repeat(43)}$`));
  });

  it("skips the email when this link already had a reply in the last ten minutes", async () => {
    state.earlierCount = 1;

    const response = await post({ body: "Another thought" });

    expect(response.status).toBe(200);
    expect(state.inserted).toHaveLength(1);
    expect(state.notified).toHaveLength(0);
  });

  it("skips the email when the link has no client email", async () => {
    state.link = { id: "link-1", token: "t".repeat(43), client_email: null };

    const response = await post({ body: "Hello" });

    expect(response.status).toBe(200);
    expect(state.notified).toHaveLength(0);
  });
});
