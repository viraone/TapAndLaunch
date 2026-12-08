import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));

const state = vi.hoisted(() => ({
  requestRows: [] as Record<string, unknown>[],
  replyRows: [] as Record<string, unknown>[],
  eqs: [] as { table: string; column: string; value: unknown }[],
  selects: [] as { table: string; columns: string }[],
}));

import { loadEarlierContext } from "./notes";

function admin() {
  return {
    from: (table: string) => {
      const builder: Record<string, unknown> = {};
      builder.select = (columns: string) => {
        state.selects.push({ table, columns });
        return builder;
      };
      builder.eq = (column: string, value: unknown) => {
        state.eqs.push({ table, column, value });
        return builder;
      };
      for (const method of ["in", "lt", "order"]) builder[method] = () => builder;
      builder.limit = async () => ({
        data: table === "client_requests" ? state.requestRows : state.replyRows,
        error: null,
      });
      return builder;
    },
  } as unknown as Parameters<typeof loadEarlierContext>[0];
}

beforeEach(() => {
  state.requestRows = [];
  state.replyRows = [];
  state.eqs = [];
  state.selects = [];
});

describe("loadEarlierContext", () => {
  it("reads only sent replies and asks for their files", async () => {
    await loadEarlierContext(admin(), "link-1", "2026-12-07T12:00:00.000Z");

    expect(state.selects).toContainEqual({ table: "client_replies", columns: "id, body, files, created_at" });
    expect(state.eqs).toContainEqual({ table: "client_replies", column: "status", value: "sent" });
  });

  it("includes an owner reply with files and no text, with names and types but no storage paths", async () => {
    state.replyRows = [
      {
        id: "reply-1",
        body: "",
        files: [{ path: "app-1/reply-1/0-c.jpg", name: "c.jpg", type: "image/jpeg", size: 30 }],
        created_at: "2026-12-01T11:00:00.000Z",
      },
    ];

    const context = await loadEarlierContext(admin(), "link-1", "2026-12-07T12:00:00.000Z");

    expect(context).toEqual([
      {
        from: "owner",
        body: "",
        files: [{ name: "c.jpg", type: "image/jpeg" }],
        at: "2026-12-01T11:00:00.000Z",
      },
    ]);
    const serialized = JSON.stringify(context);
    expect(serialized).not.toContain("app-1/reply-1");
    expect(serialized).not.toContain("https://");
  });
});
