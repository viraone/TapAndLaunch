import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));

import { hasRecentReplyEmail } from "./chat";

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
