import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

vi.mock("server-only", () => ({}));

import { queueFlyerJob, updateFlyerJob } from "./flyer-jobs";

const originalRequests = process.env.CLIENT_REQUEST_APP_IDS;
const originalFlyers = process.env.CLIENT_FLYER_APP_IDS;

afterEach(() => {
  process.env.CLIENT_REQUEST_APP_IDS = originalRequests;
  process.env.CLIENT_FLYER_APP_IDS = originalFlyers;
});

function makeMockAdmin(options: {
  request?: Record<string, unknown> | null;
  existingJob?: Record<string, unknown> | null;
  insertedJob?: Record<string, unknown> | null;
  updatedJob?: Record<string, unknown> | null;
  insertError?: { code?: string; message: string } | null;
}) {
  const calls: { table: string; op: string; payload?: unknown }[] = [];

  const admin = {
    from(table: string) {
      let op = "select";
      let payload: unknown;
      const chain = {
        select() {
          return chain;
        },
        eq() {
          return chain;
        },
        insert(row: unknown) {
          op = "insert";
          payload = row;
          calls.push({ table, op, payload });
          return chain;
        },
        update(patch: unknown) {
          op = "update";
          payload = patch;
          calls.push({ table, op, payload });
          return chain;
        },
        async maybeSingle() {
          if (table === "client_requests") {
            return { data: options.request ?? null, error: null };
          }
          if (table === "client_flyer_jobs") {
            return { data: options.existingJob ?? null, error: null };
          }
          return { data: null, error: null };
        },
        async single() {
          if (op === "insert") {
            if (options.insertError) return { data: null, error: options.insertError };
            return { data: options.insertedJob ?? null, error: null };
          }
          if (op === "update") {
            return { data: options.updatedJob ?? null, error: null };
          }
          return { data: null, error: null };
        },
      };
      return chain;
    },
  };

  return { admin: admin as unknown as SupabaseClient<Database>, calls };
}

const baseJobRow = {
  id: "job-1",
  app_id: "app-1",
  request_id: "req-1",
  file_index: 0,
  status: "queued" as const,
  show_date: null,
  folder_path: null,
  flyer_file: null,
  caption_file: null,
  caption_source: null,
  error: null,
  attempts: 0,
  updated_at: "2026-12-19T00:00:00Z",
};

const pngRequest = {
  id: "req-1",
  app_id: "app-1",
  link_id: "link-1",
  files_removed_at: null,
  files: [{ name: "flyer.png", path: "app-1/req-1/flyer.png", type: "image/png", size: 1234 }],
};

describe("queueFlyerJob", () => {
  it("rejects negative fileIndex", async () => {
    const { admin } = makeMockAdmin({ request: pngRequest });
    const res = await queueFlyerJob("app-1", "req-1", -1, admin);
    expect(res).toEqual({ ok: false, status: 400, error: "Choose a valid flyer image." });
  });

  it("rejects missing message", async () => {
    const { admin } = makeMockAdmin({ request: null });
    const res = await queueFlyerJob("app-1", "req-missing", 0, admin);
    expect(res).toEqual({ ok: false, status: 404, error: "Message not found." });
  });

  it("rejects removed files", async () => {
    const { admin } = makeMockAdmin({
      request: { ...pngRequest, files_removed_at: "2026-12-18T00:00:00Z" },
    });
    const res = await queueFlyerJob("app-1", "req-1", 0, admin);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(409);
  });

  it("rejects video files", async () => {
    const { admin } = makeMockAdmin({
      request: {
        ...pngRequest,
        files: [{ name: "clip.mp4", path: "app-1/req-1/clip.mp4", type: "video/mp4", size: 555 }],
      },
    });
    const res = await queueFlyerJob("app-1", "req-1", 0, admin);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(400);
  });

  it("inserts a new queued job", async () => {
    const { admin, calls } = makeMockAdmin({
      request: pngRequest,
      existingJob: null,
      insertedJob: baseJobRow,
    });
    const res = await queueFlyerJob("app-1", "req-1", 0, admin);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.created).toBe(true);
      expect(res.job.status).toBe("queued");
    }
    expect(calls.some((c) => c.op === "insert")).toBe(true);
  });

  it("returns an existing queued job idempotently", async () => {
    const { admin, calls } = makeMockAdmin({
      request: pngRequest,
      existingJob: baseJobRow,
    });
    const res = await queueFlyerJob("app-1", "req-1", 0, admin);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.created).toBe(false);
      expect(res.job.id).toBe("job-1");
    }
    expect(calls.some((c) => c.op === "insert" || c.op === "update")).toBe(false);
  });

  it("re-queues a failed job and clears the previous error", async () => {
    const { admin, calls } = makeMockAdmin({
      request: pngRequest,
      existingJob: { ...baseJobRow, status: "failed", error: "emulator off" },
      updatedJob: { ...baseJobRow, status: "queued", error: null },
    });
    const res = await queueFlyerJob("app-1", "req-1", 0, admin);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.created).toBe(false);
      expect(res.job.status).toBe("queued");
      expect(res.job.error).toBeNull();
    }
    expect(calls.find((c) => c.op === "update")?.payload).toMatchObject({
      status: "queued",
      error: null,
    });
  });
});

describe("updateFlyerJob", () => {
  it("rejects an invalid showDate", async () => {
    process.env.CLIENT_REQUEST_APP_IDS = "app-1";
    process.env.CLIENT_FLYER_APP_IDS = "app-1";
    const { admin } = makeMockAdmin({ existingJob: baseJobRow });
    const res = await updateFlyerJob("job-1", { status: "running", showDate: "13-40-2026" }, admin);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(400);
  });

  it("rejects a job for an app not in CLIENT_FLYER_APP_IDS", async () => {
    process.env.CLIENT_REQUEST_APP_IDS = "app-1";
    process.env.CLIENT_FLYER_APP_IDS = "other-app";
    const { admin } = makeMockAdmin({ existingJob: baseJobRow });
    const res = await updateFlyerJob("job-1", { status: "running" }, admin);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(404);
  });

  it("increments attempts when transitioning to running", async () => {
    process.env.CLIENT_REQUEST_APP_IDS = "app-1";
    process.env.CLIENT_FLYER_APP_IDS = "app-1";
    const { admin, calls } = makeMockAdmin({
      existingJob: { ...baseJobRow, attempts: 1 },
      updatedJob: { ...baseJobRow, status: "running", attempts: 2 },
    });
    const res = await updateFlyerJob("job-1", { status: "running" }, admin);
    expect(res.ok).toBe(true);
    expect(calls.find((c) => c.op === "update")?.payload).toMatchObject({
      status: "running",
      attempts: 2,
    });
  });

  it("clears error when status becomes ready_for_audio", async () => {
    process.env.CLIENT_REQUEST_APP_IDS = "app-1";
    process.env.CLIENT_FLYER_APP_IDS = "app-1";
    const { admin, calls } = makeMockAdmin({
      existingJob: { ...baseJobRow, status: "running", error: "old error" },
      updatedJob: { ...baseJobRow, status: "ready_for_audio", error: null },
    });
    const res = await updateFlyerJob(
      "job-1",
      { status: "ready_for_audio", showDate: "12-25-2026" },
      admin
    );
    expect(res.ok).toBe(true);
    expect(calls.find((c) => c.op === "update")?.payload).toMatchObject({
      status: "ready_for_audio",
      show_date: "12-25-2026",
      error: null,
    });
  });
});
