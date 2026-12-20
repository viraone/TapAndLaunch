import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));

import { hasRecentReplyEmail, loadOwnerThread } from "./chat";

describe("hasRecentReplyEmail", () => {
  it("counts only sent replies from this link, never an uploading one", async () => {
    const eqs: { column: string; value: unknown }[] = [];
    const admin = {
      from: () => {
        const builder: Record<string, unknown> = {};
        builder.select = () => builder;
        builder.eq = (column: string, value: unknown) => {
          eqs.push({ column, value });
          return builder;
        };
        for (const method of ["gte", "neq"]) builder[method] = () => builder;
        builder.then = (resolve: (value: unknown) => unknown) =>
          Promise.resolve({ count: 1, error: null }).then(resolve);
        return builder;
      },
    } as unknown as Parameters<typeof hasRecentReplyEmail>[2];

    const recentlyEmailed = await hasRecentReplyEmail(
      "link-1",
      "reply-1",
      admin,
      new Date("2026-12-07T12:00:00.000Z")
    );

    expect(recentlyEmailed).toBe(true);
    expect(eqs).toContainEqual({ column: "link_id", value: "link-1" });
    expect(eqs).toContainEqual({ column: "status", value: "sent" });
  });

  it("treats a failed count as already emailed, so no burst can be sent", async () => {
    const admin = {
      from: () => {
        const builder: Record<string, unknown> = {};
        builder.select = () => builder;
        for (const method of ["eq", "gte", "neq"]) builder[method] = () => builder;
        builder.then = (resolve: (value: unknown) => unknown) =>
          Promise.resolve({ count: null, error: { message: "boom" } }).then(resolve);
        return builder;
      },
    } as unknown as Parameters<typeof hasRecentReplyEmail>[2];

    await expect(hasRecentReplyEmail("link-1", "reply-1", admin)).resolves.toBe(true);
  });
});

describe("loadOwnerThread", () => {
  it("does not attach a needs_code change but still attaches a proposed one", async () => {
    const requestRows = [
      {
        id: "req-needs-code",
        message: "needs code",
        files: [],
        status: "new",
        created_at: "2026-12-07T12:00:00.000Z",
        submitted_at: "2026-12-07T12:00:00.000Z",
        files_removed_at: null,
        archived_at: null,
        ai_summary: null,
        ai_draft: null,
      },
      {
        id: "req-proposed",
        message: "proposed",
        files: [],
        status: "new",
        created_at: "2026-12-07T12:01:00.000Z",
        submitted_at: "2026-12-07T12:01:00.000Z",
        files_removed_at: null,
        archived_at: null,
        ai_summary: null,
        ai_draft: null,
      },
    ];

    const changeRows = [
      {
        id: "chg-needs-code",
        request_id: "req-needs-code",
        status: "needs_code",
        edits: [],
        preview: null,
        screenshot_path: null,
      },
      {
        id: "chg-proposed",
        request_id: "req-proposed",
        status: "proposed",
        edits: [{ label: "Headline", before: "Old", after: "New" }],
        preview: null,
        screenshot_path: null,
      },
    ];

    const admin = {
      from: (table: string) => {
        const builder: Record<string, unknown> = {};
        builder.select = () => builder;
        builder.eq = () => builder;
        builder.in = () => builder;
        builder.order = () => builder;
        builder.limit = () => builder;
        builder.gte = () => builder;
        builder.neq = () => builder;
        builder.maybeSingle = () =>
          Promise.resolve({ data: null, error: null });
        builder.then = (resolve: (value: unknown) => unknown) => {
          let data: unknown = [];
          if (table === "client_requests") data = requestRows;
          else if (table === "client_changes") data = changeRows;
          return Promise.resolve({ data, error: null }).then(resolve);
        };
        return builder;
      },
      storage: {
        from: () => ({
          createSignedUrls: () => Promise.resolve({ data: [], error: null }),
        }),
      },
    } as unknown as Parameters<typeof loadOwnerThread>[1];

    const messages = await loadOwnerThread("link-1", admin);

    const needsCode = messages.find((m) => m.id === "req-needs-code");
    const proposed = messages.find((m) => m.id === "req-proposed");

    expect(needsCode?.change).toBeNull();
    expect(proposed?.change?.status).toBe("proposed");
    expect(proposed?.change?.edits).toEqual([
      { label: "Headline", before: "Old", after: "New" },
    ]);
  });
});
