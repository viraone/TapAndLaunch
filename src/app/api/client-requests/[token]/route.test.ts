import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const state = vi.hoisted(() => ({
  linkFound: true,
  requestRows: [] as Record<string, unknown>[],
  replyRows: [] as Record<string, unknown>[],
  selects: [] as { table: string; columns: string }[],
  eqs: [] as { table: string; column: string; value: unknown }[],
  ins: [] as { table: string; column: string; values: unknown[] }[],
  signed: [] as string[][],
}));

vi.mock("@/lib/client-requests/data", () => ({
  getRequestLinkContext: async () =>
    state.linkFound
      ? {
          link: {
            id: "link-1",
            app_id: "app-1",
            token: "t".repeat(43),
            client_name: "Dana",
            client_email: null,
            notify_email: "owner@example.com",
            created_at: "2026-12-01T00:00:00.000Z",
            revoked_at: null,
          },
          app: { id: "app-1", name: "Bakery" },
        }
      : null,
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      const result = {
        data: table === "client_requests" ? state.requestRows : state.replyRows,
        error: null,
      };
      const builder: Record<string, unknown> = {};
      builder.select = (columns: string) => {
        state.selects.push({ table, columns });
        return builder;
      };
      builder.eq = (column: string, value: unknown) => {
        state.eqs.push({ table, column, value });
        return builder;
      };
      builder.in = (column: string, values: unknown[]) => {
        state.ins.push({ table, column, values });
        return builder;
      };
      builder.order = () => builder;
      builder.limit = async () => result;
      return builder;
    },
    storage: {
      from: () => ({
        createSignedUrls: async (paths: string[]) => {
          state.signed.push(paths);
          return {
            data: paths.map((path) => ({ path, signedUrl: `https://files.example/${path}` })),
            error: null,
          };
        },
      }),
    },
  }),
}));

import { GET } from "./route";

const TOKEN = "t".repeat(43);

function requestRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "req-1",
    message: "First",
    files: [],
    status: "new",
    created_at: "2026-12-01T10:00:00.000Z",
    submitted_at: "2026-12-01T10:00:00.000Z",
    files_removed_at: null,
    archived_at: null,
    ai_summary: null,
    ai_draft: null,
    ...overrides,
  };
}

function get() {
  return GET(new Request(`http://localhost/api/client-requests/${TOKEN}`), {
    params: Promise.resolve({ token: TOKEN }),
  });
}

beforeEach(() => {
  state.linkFound = true;
  state.requestRows = [];
  state.replyRows = [];
  state.selects = [];
  state.eqs = [];
  state.ins = [];
  state.signed = [];
});

describe("GET /api/client-requests/[token]", () => {
  it("404s an unknown or revoked link without reading any rows", async () => {
    state.linkFound = false;

    const response = await get();

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ error: "Not found" });
    expect(state.selects).toHaveLength(0);
  });

  it("returns only this link's messages, oldest first, and never the Qwen note or owner email", async () => {
    state.requestRows = [
      requestRow({
        ai_summary: "private summary",
        ai_draft: "private draft",
        notify_email: "owner@example.com",
      }),
    ];
    state.replyRows = [
      {
        id: "reply-1",
        body: "Hello back",
        files: [],
        created_at: "2026-12-01T11:00:00.000Z",
        files_removed_at: null,
      },
    ];

    const response = await get();
    const body = (await response.json()) as {
      messages: { id: string; from: string; body: string }[];
    };

    expect(response.status).toBe(200);
    expect(body.messages.map((message) => message.id)).toEqual(["req-1", "reply-1"]);
    expect(body.messages[0]).toMatchObject({ from: "client", body: "First" });
    expect(body.messages[1]).toMatchObject({ from: "owner", body: "Hello back" });

    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain("private summary");
    expect(serialized).not.toContain("private draft");
    expect(serialized).not.toContain("owner@example.com");
    expect(serialized).not.toContain("ai_summary");
    expect(serialized).not.toContain("ai_draft");
  });

  it("scopes both queries to the live link and selects explicit columns", async () => {
    await get();

    const requestSelect = state.selects.find((entry) => entry.table === "client_requests");
    expect(requestSelect?.columns).toContain("id, message, files");
    expect(requestSelect?.columns).not.toContain("ai_summary");
    expect(requestSelect?.columns).not.toContain("ai_draft");
    expect(requestSelect?.columns).not.toContain("notify_email");

    const replySelect = state.selects.find((entry) => entry.table === "client_replies");
    expect(replySelect?.columns).toBe("id, body, files, status, created_at, files_removed_at");

    expect(state.eqs).toContainEqual({ table: "client_requests", column: "link_id", value: "link-1" });
    expect(state.eqs).toContainEqual({ table: "client_replies", column: "link_id", value: "link-1" });
    // An uploading reply is never part of either thread.
    expect(state.eqs).toContainEqual({ table: "client_replies", column: "status", value: "sent" });
    expect(state.ins).toContainEqual({
      table: "client_requests",
      column: "status",
      values: ["new", "done"],
    });
  });

  it("signs files that are still in storage, including owner files, and marks removed ones", async () => {
    state.requestRows = [
      requestRow({
        files: [{ path: "app-1/req-1/0-a.jpg", name: "a.jpg", type: "image/jpeg", size: 10 }],
      }),
      requestRow({
        id: "req-2",
        message: "Second",
        created_at: "2026-12-02T10:00:00.000Z",
        submitted_at: "2026-12-02T10:00:00.000Z",
        files_removed_at: "2026-12-03T10:00:00.000Z",
        files: [{ path: "app-1/req-2/0-b.mp4", name: "b.mp4", type: "video/mp4", size: 20 }],
      }),
    ];
    state.replyRows = [
      {
        id: "reply-1",
        body: "",
        files: [{ path: "app-1/reply-1/0-c.jpg", name: "c.jpg", type: "image/jpeg", size: 30 }],
        created_at: "2026-12-04T10:00:00.000Z",
        files_removed_at: null,
      },
    ];

    const response = await get();
    const body = (await response.json()) as {
      messages: {
        id: string;
        body: string;
        filesRemoved: boolean;
        files: { name: string; url: string | null }[];
      }[];
    };

    const kept = body.messages.find((message) => message.id === "req-1");
    const removed = body.messages.find((message) => message.id === "req-2");
    const owner = body.messages.find((message) => message.id === "reply-1");
    expect(kept?.files[0]).toMatchObject({
      name: "a.jpg",
      url: "https://files.example/app-1/req-1/0-a.jpg",
    });
    expect(removed?.filesRemoved).toBe(true);
    expect(removed?.files[0].url).toBeNull();
    expect(owner).toMatchObject({ body: "", filesRemoved: false });
    expect(owner?.files[0]).toMatchObject({
      name: "c.jpg",
      url: "https://files.example/app-1/reply-1/0-c.jpg",
    });
    expect(state.signed).toEqual([["app-1/req-1/0-a.jpg", "app-1/reply-1/0-c.jpg"]]);
  });
});
