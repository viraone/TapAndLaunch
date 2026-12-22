import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

vi.mock("server-only", () => ({}));

const state = vi.hoisted(() => ({
  dueRows: [] as { id: string; app_id: string; link_id: string }[],
  dueError: null as { message: string } | null,
  link: { id: "link-1", token: "tok", client_email: "client@example.com" } as Record<string, unknown> | null,
  cancelledIds: [] as string[],
  flipErrorIds: [] as string[],
  updates: [] as Record<string, unknown>[],
  emails: [] as unknown[][],
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({}),
}));

vi.mock("./reply", () => ({
  emailClientReplyOnce: async (...args: unknown[]) => {
    state.emails.push(args);
  },
}));

import { runScheduledReplySender } from "./scheduled-replies";

const NOW = new Date("2026-12-21T18:00:00.000Z");

function fakeAdmin() {
  return {
    from: (table: string) => {
      let id = "";
      const builder: Record<string, unknown> = {};
      for (const method of ["select", "is", "lte", "order"]) {
        builder[method] = () => builder;
      }
      builder.eq = (column: string, value: string) => {
        if (column === "id") id = value;
        return builder;
      };
      builder.update = (row: Record<string, unknown>) => {
        state.updates.push(row);
        return builder;
      };
      builder.limit = async () => ({ data: state.dueRows, error: state.dueError });
      builder.maybeSingle = async () => {
        if (table === "client_request_links") return { data: state.link, error: null };
        if (state.flipErrorIds.includes(id)) return { data: null, error: { message: "boom" } };
        return { data: state.cancelledIds.includes(id) ? null : { id }, error: null };
      };
      return builder;
    },
  } as unknown as SupabaseClient<Database>;
}

beforeEach(() => {
  state.dueRows = [];
  state.dueError = null;
  state.link = { id: "link-1", token: "tok", client_email: "client@example.com" };
  state.cancelledIds = [];
  state.flipErrorIds = [];
  state.updates = [];
  state.emails = [];
});

describe("runScheduledReplySender", () => {
  it("flips each due reply to sent at the current time and emails the client", async () => {
    state.dueRows = [
      { id: "r1", app_id: "app-1", link_id: "link-1" },
      { id: "r2", app_id: "app-1", link_id: "link-1" },
    ];
    const result = await runScheduledReplySender(fakeAdmin(), NOW);
    expect(result).toEqual({ due: 2, sent: 2, failed: 0 });
    expect(state.updates).toEqual([
      { status: "sent", created_at: "2026-12-21T18:00:00.000Z" },
      { status: "sent", created_at: "2026-12-21T18:00:00.000Z" },
    ]);
    expect(state.emails).toHaveLength(2);
    expect(state.emails[0][1]).toBe("app-1");
    expect(state.emails[0][2]).toEqual(state.link);
    expect(state.emails[0][3]).toBe("r1");
    expect(state.emails[1][3]).toBe("r2");
  });

  it("sends nothing for a reply that was cancelled before the flip", async () => {
    state.dueRows = [{ id: "r1", app_id: "app-1", link_id: "link-1" }];
    state.cancelledIds = ["r1"];
    const result = await runScheduledReplySender(fakeAdmin(), NOW);
    expect(result).toEqual({ due: 1, sent: 0, failed: 0 });
    expect(state.emails).toHaveLength(0);
  });

  it("counts a failed flip and keeps going", async () => {
    state.dueRows = [
      { id: "r1", app_id: "app-1", link_id: "link-1" },
      { id: "r2", app_id: "app-1", link_id: "link-1" },
    ];
    state.flipErrorIds = ["r1"];
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await runScheduledReplySender(fakeAdmin(), NOW);
    expect(result).toEqual({ due: 2, sent: 1, failed: 1 });
    expect(state.emails).toHaveLength(1);
    expect(state.emails[0][3]).toBe("r2");
    spy.mockRestore();
  });

  it("returns zeros and updates nothing when the lookup fails", async () => {
    state.dueError = { message: "down" };
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await runScheduledReplySender(fakeAdmin(), NOW);
    expect(result).toEqual({ due: 0, sent: 0, failed: 0 });
    expect(state.updates).toHaveLength(0);
    spy.mockRestore();
  });

  it("marks the reply sent but skips the email when the chat link is gone", async () => {
    state.dueRows = [{ id: "r1", app_id: "app-1", link_id: "link-1" }];
    state.link = null;
    const result = await runScheduledReplySender(fakeAdmin(), NOW);
    expect(result).toEqual({ due: 1, sent: 1, failed: 0 });
    expect(state.emails).toHaveLength(0);
  });
});
