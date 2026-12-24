import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetHealthCache } from "@/lib/health";

const db = vi.hoisted(() => ({ error: null as { message: string } | null }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ from: () => ({ select: () => ({ limit: () => ({ abortSignal: async () => ({ error: db.error }) }) }) }) }),
}));

import { GET } from "./route";

describe("GET /api/health", () => {
  beforeEach(() => {
    resetHealthCache();
    db.error = null;
  });

  it("answers 200 with the release while the database answers", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toEqual({ ok: true, database: "ok", release: expect.any(String) });
  });

  it("answers 503 when the database does not answer", async () => {
    db.error = { message: "down" };
    const res = await GET();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false, database: "down", release: expect.any(String) });
  });
});
