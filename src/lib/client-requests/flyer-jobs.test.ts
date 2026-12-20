import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

vi.mock("server-only", () => ({}));

import {
  listUnscannedFlyerImages,
  MAX_SCAN_ATTEMPTS,
  queueFlyerJob,
  saveFlyerScan,
  updateFlyerJob,
} from "./flyer-jobs";

const originalRequests = process.env.CLIENT_REQUEST_APP_IDS;
const originalFlyers = process.env.CLIENT_FLYER_APP_IDS;

afterEach(() => {
  process.env.CLIENT_REQUEST_APP_IDS = originalRequests;
  process.env.CLIENT_FLYER_APP_IDS = originalFlyers;
});

function makeMockAdmin(options: {
  request?: Record<string, unknown> | null;
  requests?: Record<string, unknown>[];
  existingJob?: Record<string, unknown> | null;
  earlierJobs?: Record<string, unknown>[];
  scannedRows?: Record<string, unknown>[];
  insertedJob?: Record<string, unknown> | null;
  updatedJob?: Record<string, unknown> | null;
  insertError?: { code?: string; message: string } | null;
}) {
  const calls: { table: string; op: string; payload?: unknown }[] = [];

  const admin = {
    from(table: string) {
      let op = "select";
      let payload: unknown;
      let usedIn = false;
      const chain = {
        select() {
          return chain;
        },
        eq() {
          return chain;
        },
        not() {
          return chain;
        },
        is() {
          return chain;
        },
        in() {
          usedIn = true;
          return chain;
        },
        order() {
          return chain;
        },
        async limit() {
          if (table === "client_requests") {
            return { data: options.requests ?? [], error: null };
          }
          if (table === "client_flyer_jobs") {
            return { data: options.earlierJobs ?? [], error: null };
          }
          return { data: [], error: null };
        },
        then(onFulfilled: (v: unknown) => unknown) {
          if (table === "client_flyer_jobs" && usedIn) {
            return Promise.resolve({ data: options.scannedRows ?? [], error: null }).then(onFulfilled);
          }
          return Promise.resolve({ data: [], error: null }).then(onFulfilled);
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
    storage: {
      from() {
        return {
          async createSignedUrls(paths: string[]) {
            return {
              data: paths.map((p) => ({ path: p, signedUrl: `https://signed.example/${p}` })),
              error: null,
            };
          },
        };
      },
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
  show_date: null as string | null,
  folder_path: null,
  flyer_file: null,
  caption_file: null,
  caption_source: null,
  caption_text: null,
  replaces_job_id: null,
  caption_choice: null,
  added_names: null,
  suggested_caption: null,
  is_flyer: null as boolean | null,
  scanned_at: null as string | null,
  scan_attempts: 0,
  scan_error: null as string | null,
  headliners: null as string[] | null,
  features: null as string[] | null,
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

// --- Restored from HEAD (10 verbatim + 1 updated for T1) ---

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

  // UPDATED FOR T1: Previously passed existingJob: null and expected queued; now unscanned images are refused with 409.
  it("refuses an unscanned image with 409 so Ok cannot skip the caption question (T1)", async () => {
    const { admin, calls } = makeMockAdmin({
      request: pngRequest,
      existingJob: null,
    });
    const res = await queueFlyerJob("app-1", "req-1", 0, admin);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(409);
    expect(calls.some((c) => c.op === "insert" || c.op === "update")).toBe(false);
  });

  it("refuses a scanned-status row whose scan has not finished yet (T1)", async () => {
    const { admin, calls } = makeMockAdmin({
      request: pngRequest,
      existingJob: { ...baseJobRow, status: "scanned" as const, scanned_at: null, scan_error: null },
    });
    const res = await queueFlyerJob("app-1", "req-1", 0, admin);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(409);
    expect(calls.some((c) => c.op === "update")).toBe(false);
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

  it("re-queues a failed job and clears the previous error (Retry keeps working even without scanned_at, T1)", async () => {
    const { admin, calls } = makeMockAdmin({
      request: pngRequest,
      existingJob: { ...baseJobRow, status: "failed", error: "emulator off", scanned_at: null },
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

  // --- C1-C4 & T3 tests ---

  it("allows queuing an unreadable image after 3 failed scan attempts (T3)", async () => {
    const { admin, calls } = makeMockAdmin({
      request: pngRequest,
      existingJob: {
        ...baseJobRow,
        status: "scanned" as const,
        scanned_at: "2026-12-20T00:05:00Z",
        scan_attempts: MAX_SCAN_ATTEMPTS,
        scan_error: "Couldn't read the flyer after 3 tries.",
      },
      updatedJob: { ...baseJobRow, status: "queued" },
    });
    const res = await queueFlyerJob("app-1", "req-1", 0, admin);
    expect(res.ok).toBe(true);
    expect(calls.find((c) => c.op === "update")?.payload).toMatchObject({ status: "queued" });
  });

  it("refuses with 400 when a scanned flyer matches an earlier failed job caption and no choice is given (C1+C2)", async () => {
    const { admin, calls } = makeMockAdmin({
      request: pngRequest,
      existingJob: {
        ...baseJobRow,
        id: "scan-2",
        status: "scanned" as const,
        scanned_at: "2026-12-20T00:00:00Z",
        is_flyer: true,
        show_date: "12-25-2026",
        headliners: ["Ahmed Guyo"],
        features: ["Masih Ahmad"],
      },
      earlierJobs: [
        {
          id: "dec25-failed",
          status: "failed",
          show_date: "12-25-2026",
          caption_file: "caption.txt",
          caption_text: "Christmas Day Comedy Open Mic & Food Drive",
          updated_at: "2026-12-19T16:47:00Z",
        },
      ],
    });
    const res = await queueFlyerJob("app-1", "req-1", 0, admin);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(400);
    expect(calls.some((c) => c.op === "update" || c.op === "insert")).toBe(false);
  });

  it("populates added_names and suggested_caption on add_names and accepts caption-2.txt (C3+C4)", async () => {
    const { admin, calls } = makeMockAdmin({
      request: pngRequest,
      existingJob: {
        ...baseJobRow,
        id: "scan-2",
        status: "scanned" as const,
        scanned_at: "2026-12-20T00:00:00Z",
        is_flyer: true,
        show_date: "12-25-2026",
        headliners: ["Ahmed Guyo"],
        features: ["Masih Ahmad"],
      },
      earlierJobs: [
        {
          id: "dec25-cap2",
          status: "ready_for_audio",
          show_date: "12-25-2026",
          caption_file: "caption-2.txt",
          caption_text: "Christmas Day Comedy Open Mic & Food Drive\n\nSign up at stagetimepnw.tapandlaunch.com",
          updated_at: "2026-12-19T17:00:00Z",
        },
      ],
      updatedJob: { ...baseJobRow, status: "queued", caption_choice: "add_names", replaces_job_id: "dec25-cap2" },
    });
    const res = await queueFlyerJob("app-1", "req-1", 0, admin, { captionChoice: "add_names" });
    expect(res.ok).toBe(true);
    expect(calls.find((c) => c.op === "update")?.payload).toMatchObject({
      status: "queued",
      caption_choice: "add_names",
      replaces_job_id: "dec25-cap2",
      added_names: ["Ahmed Guyo", "Masih Ahmad"],
    });
    const payload = calls.find((c) => c.op === "update")?.payload as { suggested_caption?: string };
    expect(payload.suggested_caption).toContain("Ahmed Guyo headlines, Masih Ahmad features.");
  });

  it("refuses add_names when no new names can be read from the flyer (C4)", async () => {
    const { admin } = makeMockAdmin({
      request: pngRequest,
      existingJob: {
        ...baseJobRow,
        id: "scan-2",
        status: "scanned" as const,
        scanned_at: "2026-12-20T00:00:00Z",
        is_flyer: true,
        show_date: "12-25-2026",
        headliners: [],
        features: [],
      },
      earlierJobs: [
        {
          id: "dec25-prev",
          status: "ready_for_audio",
          show_date: "12-25-2026",
          caption_file: "caption.txt",
          caption_text: "Christmas Day Comedy Open Mic & Food Drive",
          updated_at: "2026-12-19T17:00:00Z",
        },
      ],
    });
    const res = await queueFlyerJob("app-1", "req-1", 0, admin, { captionChoice: "add_names" });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(400);
  });

  it("does NOT require a choice for a different show date or non-flyer photo (C2)", async () => {
    const otherDate = makeMockAdmin({
      request: pngRequest,
      existingJob: {
        ...baseJobRow,
        id: "scan-ny",
        status: "scanned" as const,
        scanned_at: "2026-12-20T00:00:00Z",
        is_flyer: true,
        show_date: "01-01-2027",
      },
      earlierJobs: [],
      updatedJob: { ...baseJobRow, id: "scan-ny", status: "queued" },
    });
    expect((await queueFlyerJob("app-1", "req-1", 0, otherDate.admin)).ok).toBe(true);

    const nonFlyer = makeMockAdmin({
      request: pngRequest,
      existingJob: {
        ...baseJobRow,
        id: "scan-photo",
        status: "scanned" as const,
        scanned_at: "2026-12-20T00:00:00Z",
        is_flyer: false,
        show_date: null,
      },
      earlierJobs: [],
      updatedJob: { ...baseJobRow, id: "scan-photo", status: "queued" },
    });
    expect((await queueFlyerJob("app-1", "req-1", 0, nonFlyer.admin)).ok).toBe(true);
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

describe("saveFlyerScan and listUnscannedFlyerImages (T3)", () => {
  it("retries up to 3 times on scanFailed, then marks unreadable with scan_error and scanned_at", async () => {
    process.env.CLIENT_REQUEST_APP_IDS = "app-1";
    process.env.CLIENT_FLYER_APP_IDS = "app-1";

    // Attempt 1 -> increments scan_attempts to 1, leaves scan_error unset.
    const a1 = makeMockAdmin({
      existingJob: null,
      insertedJob: { ...baseJobRow, status: "scanned", scan_attempts: 1, scanned_at: null, scan_error: null },
    });
    await saveFlyerScan(
      { appId: "app-1", requestId: "req-1", fileIndex: 0, scanFailed: true, error: "timeout" },
      a1.admin
    );
    const p1 = a1.calls.find((c) => c.op === "insert")?.payload as Record<string, unknown>;
    expect(p1.scan_attempts).toBe(1);
    expect(p1.scan_error).toBeUndefined();
    expect(p1.scanned_at).toBeUndefined();

    // Attempt 3 -> marks unreadable (scan_error + scanned_at set).
    const a3 = makeMockAdmin({
      existingJob: { ...baseJobRow, status: "scanned", scan_attempts: 2, scanned_at: null, scan_error: null },
      updatedJob: {
        ...baseJobRow,
        status: "scanned",
        scan_attempts: 3,
        scanned_at: "2026-12-20T00:05:00Z",
        scan_error: "timeout",
      },
    });
    await saveFlyerScan(
      { appId: "app-1", requestId: "req-1", fileIndex: 0, scanFailed: true, error: "timeout" },
      a3.admin
    );
    const p3 = a3.calls.find((c) => c.op === "update")?.payload as Record<string, unknown>;
    expect(p3.scan_attempts).toBe(3);
    expect(p3.scan_error).toBe("timeout");
    expect(typeof p3.scanned_at).toBe("string");
  });

  it("listUnscannedFlyerImages skips rows at MAX_SCAN_ATTEMPTS or with scan_error set", async () => {
    process.env.CLIENT_REQUEST_APP_IDS = "app-1";
    process.env.CLIENT_FLYER_APP_IDS = "app-1";

    const m = makeMockAdmin({
      requests: [
        {
          id: "req-maxed",
          app_id: "app-1",
          files: [{ name: "a.png", path: "app-1/a.png", type: "image/png", size: 10 }],
          files_removed_at: null,
          submitted_at: "2026-12-20T00:01:00Z",
        },
        {
          id: "req-fresh",
          app_id: "app-1",
          files: [{ name: "b.png", path: "app-1/b.png", type: "image/png", size: 10 }],
          files_removed_at: null,
          submitted_at: "2026-12-20T00:02:00Z",
        },
      ],
      scannedRows: [
        { request_id: "req-maxed", file_index: 0, scanned_at: null, scan_attempts: 3, scan_error: null },
      ],
    });
    const list = await listUnscannedFlyerImages(m.admin);
    expect(list.map((i) => i.requestId)).toEqual(["req-fresh"]);
  });
});
