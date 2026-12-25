import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { INSTAGRAM_SHEET_CSV_URL } from "@/lib/openmic/instagram-sheet";
import type { SheetSnapshot } from "@/lib/openmic/sheet-watch";

const mocks = vi.hoisted(() => {
  const state = {
    appId: "app-1" as string | null,
    savedSnapshot: null as unknown,
    snapshotReadError: null as string | null,
    snapshotUpsertError: null as string | null,
    logInsertError: null as string | null,
    writes: [] as string[],
    upserts: [] as Record<string, unknown>[],
    inserts: [] as Record<string, unknown>[],
  };

  const createAdminClient = vi.fn(() => ({
    from: (table: string) => {
      if (table === "apps") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: state.appId ? { id: state.appId } : null,
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "openmic_sheet_snapshot") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: state.savedSnapshot === null ? null : { snapshot: state.savedSnapshot },
                error: state.snapshotReadError ? { message: state.snapshotReadError } : null,
              }),
            }),
          }),
          upsert: async (row: Record<string, unknown>) => {
            state.writes.push("snapshot");
            state.upserts.push(row);
            return {
              error: state.snapshotUpsertError ? { message: state.snapshotUpsertError } : null,
            };
          },
        };
      }
      if (table === "openmic_sheet_log") {
        return {
          insert: async (row: Record<string, unknown>) => {
            state.writes.push("log");
            state.inserts.push(row);
            return { error: state.logInsertError ? { message: state.logInsertError } : null };
          },
        };
      }
      throw new Error("unexpected table " + table);
    },
  }));

  return { state, createAdminClient };
});

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: mocks.createAdminClient,
}));

import { GET } from "./route";

const originalSecret = process.env.CRON_SECRET;

const HEADER = "NAME,SET,TIME,EMAIL,INSTAGRAM,SLOT TYPE,TIME SUBMITTED,START,7:00 PM";
const ALICE_ROW = "Alice,Set A,2026-01-01,alice@example.com,alice_ig,Open,2026-01-01T10:00:00Z";
const BOB_ROW = "Bob,Set B,2026-01-02,bob@example.com,bob_ig,Open,2026-01-02T10:00:00Z";
const BASE_CSV = [HEADER, ALICE_ROW, BOB_ROW].join("\n");
const CHANGED_CSV = [
  HEADER,
  "Alice,Set C,2026-01-01,alice@example.com,alice_ig,Open,2026-01-01T10:00:00Z",
  BOB_ROW,
].join("\n");

const BASE_SNAPSHOT: SheetSnapshot = {
  start: "7:00 PM",
  rows: [
    {
      row: 2,
      name: "Alice",
      set: "Set A",
      email: "alice@example.com",
      instagram: "alice_ig",
      slotType: "Open",
      submitted: "2026-01-01T10:00:00Z",
    },
    {
      row: 3,
      name: "Bob",
      set: "Set B",
      email: "bob@example.com",
      instagram: "bob_ig",
      slotType: "Open",
      submitted: "2026-01-02T10:00:00Z",
    },
  ],
};

const CHANGED_SNAPSHOT: SheetSnapshot = {
  start: "7:00 PM",
  rows: [
    {
      row: 2,
      name: "Alice",
      set: "Set C",
      email: "alice@example.com",
      instagram: "alice_ig",
      slotType: "Open",
      submitted: "2026-01-01T10:00:00Z",
    },
    BASE_SNAPSHOT.rows[1]!,
  ],
};

const fetchMock = vi.fn();

function csvResponse(body: string, status = 200) {
  return new Response(body, { status, headers: { "content-type": "text/csv" } });
}

function get(authorization?: string) {
  return GET(
    new Request("http://localhost/api/cron/sheet-watch", {
      headers: authorization === undefined ? undefined : { authorization },
    })
  );
}

beforeEach(() => {
  mocks.state.appId = "app-1";
  mocks.state.savedSnapshot = null;
  mocks.state.snapshotReadError = null;
  mocks.state.snapshotUpsertError = null;
  mocks.state.logInsertError = null;
  mocks.state.writes = [];
  mocks.state.upserts = [];
  mocks.state.inserts = [];
  mocks.createAdminClient.mockClear();

  fetchMock.mockReset();
  fetchMock.mockResolvedValue(csvResponse(BASE_CSV));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (originalSecret === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = originalSecret;
});

describe("GET /api/cron/sheet-watch", () => {
  it("503s without doing anything when CRON_SECRET is not set", async () => {
    delete process.env.CRON_SECRET;

    const response = await get("Bearer anything");

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({ error: "Not configured" });
    expect(mocks.createAdminClient).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["a missing header", undefined],
    ["an empty header", ""],
    ["a header without Bearer", "secret-value"],
    ["a same-length wrong secret", "Bearer secret-valuX"],
    ["a different-length secret", "Bearer short"],
  ])("401s on %s", async (_label, authorization) => {
    process.env.CRON_SECRET = "secret-value";

    const response = await get(authorization);

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "Unauthorized" });
    expect(mocks.createAdminClient).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("skips quietly when the stagetimepnw app is not there", async () => {
    process.env.CRON_SECRET = "secret-value";
    mocks.state.appId = null;

    const response = await get("Bearer secret-value");

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true, skipped: "no app" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mocks.state.writes).toEqual([]);
  });

  it("saves the first snapshot and returns first with zero changes", async () => {
    process.env.CRON_SECRET = "secret-value";

    const response = await get("Bearer secret-value");

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true, first: true, changes: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      INSTAGRAM_SHEET_CSV_URL,
      expect.objectContaining({ cache: "no-store", signal: expect.anything() })
    );
    expect(mocks.state.inserts).toEqual([]);
    expect(mocks.state.writes).toEqual(["snapshot"]);
    expect(mocks.state.upserts).toEqual([
      { app_id: "app-1", snapshot: BASE_SNAPSHOT, updated_at: expect.any(String) },
    ]);
  });

  it("logs one change before upserting the new snapshot", async () => {
    process.env.CRON_SECRET = "secret-value";
    mocks.state.savedSnapshot = BASE_SNAPSHOT;
    fetchMock.mockResolvedValue(csvResponse(CHANGED_CSV));

    const response = await get("Bearer secret-value");

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true, changes: 1 });
    expect(mocks.state.writes).toEqual(["log", "snapshot"]);
    expect(mocks.state.inserts).toEqual([
      { app_id: "app-1", changes: ["Alice (row 2): set changed from Set A to Set C"] },
    ]);
    expect(mocks.state.upserts).toEqual([
      { app_id: "app-1", snapshot: CHANGED_SNAPSHOT, updated_at: expect.any(String) },
    ]);
  });

  it("upserts without a log row when nothing changed", async () => {
    process.env.CRON_SECRET = "secret-value";
    mocks.state.savedSnapshot = BASE_SNAPSHOT;

    const response = await get("Bearer secret-value");

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true, changes: 0 });
    expect(mocks.state.writes).toEqual(["snapshot"]);
    expect(mocks.state.inserts).toEqual([]);
    expect(mocks.state.upserts).toEqual([
      { app_id: "app-1", snapshot: BASE_SNAPSHOT, updated_at: expect.any(String) },
    ]);
  });

  it("returns 500 and leaves the snapshot alone when the log insert fails", async () => {
    process.env.CRON_SECRET = "secret-value";
    mocks.state.savedSnapshot = BASE_SNAPSHOT;
    fetchMock.mockResolvedValue(csvResponse(CHANGED_CSV));
    mocks.state.logInsertError = "insert failed";
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await get("Bearer secret-value");

    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body).toEqual({ error: "Internal error" });
    expect(JSON.stringify(body)).not.toContain("alice@example.com");
    expect(mocks.state.writes).toEqual(["log"]);
    expect(mocks.state.upserts).toEqual([]);
    expect(errorSpy).toHaveBeenCalledWith("sheet-watch: insert failed");
  });

  it("returns 502 with no writes when Google returns an HTML login page", async () => {
    process.env.CRON_SECRET = "secret-value";
    fetchMock.mockResolvedValue(
      new Response("<!DOCTYPE html><html><body>Sign in</body></html>", { status: 200 })
    );

    const response = await get("Bearer secret-value");

    expect(response.status).toBe(502);
    const body = await response.json();
    expect(body).toEqual({ error: "Sheet not readable" });
    expect(JSON.stringify(body)).not.toContain("Sign in");
    expect(mocks.state.writes).toEqual([]);
    expect(mocks.state.upserts).toEqual([]);
    expect(mocks.state.inserts).toEqual([]);
  });

  it("returns 502 with no writes when the CSV request is not ok", async () => {
    process.env.CRON_SECRET = "secret-value";
    fetchMock.mockResolvedValue(new Response("nope", { status: 500 }));

    const response = await get("Bearer secret-value");

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({ error: "Sheet not readable" });
    expect(mocks.state.writes).toEqual([]);
  });

  it("returns 502 with no writes when the CSV request throws", async () => {
    process.env.CRON_SECRET = "secret-value";
    fetchMock.mockRejectedValue(new Error("network down"));

    const response = await get("Bearer secret-value");

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({ error: "Sheet not readable" });
    expect(mocks.state.writes).toEqual([]);
  });

  it("reports a snapshot read error as an internal error", async () => {
    process.env.CRON_SECRET = "secret-value";
    mocks.state.snapshotReadError = "read failed";
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await get("Bearer secret-value");

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ error: "Internal error" });
    expect(mocks.state.writes).toEqual([]);
    expect(errorSpy).toHaveBeenCalledWith("sheet-watch: read failed");
  });
});
