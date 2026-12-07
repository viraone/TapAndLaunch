import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  ABANDONED_UPLOAD_MS,
  ARCHIVE_GRACE_MS,
  checkWorkerAuthorization,
  configuredWorkerKey,
  filesMatchRequest,
  isAbandonedUpload,
  isArchiveCleanupDue,
  parseArchiveBody,
} from "./worker";

const originalKey = process.env.CLIENT_REQUEST_WORKER_KEY;

afterEach(() => {
  if (originalKey === undefined) delete process.env.CLIENT_REQUEST_WORKER_KEY;
  else process.env.CLIENT_REQUEST_WORKER_KEY = originalKey;
});

function authRequest(authorization?: string) {
  return new Request("http://localhost/api/worker/client-requests", {
    headers: authorization === undefined ? undefined : { authorization },
  });
}

describe("configuredWorkerKey", () => {
  it("accepts a trimmed key of at least 32 characters", () => {
    expect(configuredWorkerKey(`  ${"k".repeat(32)}  `)).toBe("k".repeat(32));
  });

  it("treats an unset, blank or short key as not configured", () => {
    expect(configuredWorkerKey(undefined)).toBeNull();
    expect(configuredWorkerKey("")).toBeNull();
    expect(configuredWorkerKey("   ")).toBeNull();
    expect(configuredWorkerKey("k".repeat(31))).toBeNull();
  });
});

describe("worker authorization", () => {
  it("404s every route when the key is unset, blank or shorter than 32 characters", () => {
    delete process.env.CLIENT_REQUEST_WORKER_KEY;
    expect(checkWorkerAuthorization(authRequest("Bearer anything"))?.status).toBe(404);

    process.env.CLIENT_REQUEST_WORKER_KEY = "   ";
    expect(checkWorkerAuthorization(authRequest("Bearer anything"))?.status).toBe(404);

    process.env.CLIENT_REQUEST_WORKER_KEY = "k".repeat(31);
    expect(checkWorkerAuthorization(authRequest(`Bearer ${"k".repeat(31)}`))?.status).toBe(404);
  });

  it("lets the request through with exactly the configured key", () => {
    process.env.CLIENT_REQUEST_WORKER_KEY = "k".repeat(32);
    expect(checkWorkerAuthorization(authRequest(`Bearer ${"k".repeat(32)}`))).toBeNull();
  });

  it.each([
    ["a missing header", undefined],
    ["an empty header", ""],
    ["a header without Bearer", "k".repeat(32)],
    ["a same-length wrong key", `Bearer ${"x".repeat(32)}`],
    ["a longer key", `Bearer ${"k".repeat(33)}`],
    ["a shorter key", `Bearer ${"k".repeat(31)}`],
  ])("401s on %s", async (_label, authorization) => {
    process.env.CLIENT_REQUEST_WORKER_KEY = "k".repeat(32);

    const response = checkWorkerAuthorization(authRequest(authorization));

    expect(response?.status).toBe(401);
    await expect(response?.json()).resolves.toEqual({ error: "Unauthorized" });
  });
});

describe("parseArchiveBody", () => {
  it("keeps valid path and size pairs", () => {
    expect(parseArchiveBody({ files: [{ path: "app/req/0-a.jpg", size: 10 }] })).toEqual([
      { path: "app/req/0-a.jpg", size: 10 },
    ]);
    expect(parseArchiveBody({ files: [] })).toEqual([]);
  });

  it("rejects anything that is not a files array", () => {
    expect(parseArchiveBody(null)).toBeNull();
    expect(parseArchiveBody({})).toBeNull();
    expect(parseArchiveBody({ files: "x" })).toBeNull();
    expect(parseArchiveBody({ files: [null] })).toBeNull();
  });

  it("rejects a bad path or size", () => {
    expect(parseArchiveBody({ files: [{ path: "", size: 10 }] })).toBeNull();
    expect(parseArchiveBody({ files: [{ path: 1, size: 10 }] })).toBeNull();
    expect(parseArchiveBody({ files: [{ path: "a", size: 0 }] })).toBeNull();
    expect(parseArchiveBody({ files: [{ path: "a", size: -1 }] })).toBeNull();
    expect(parseArchiveBody({ files: [{ path: "a", size: 1.5 }] })).toBeNull();
    expect(parseArchiveBody({ files: [{ path: "a", size: "10" }] })).toBeNull();
  });
});

describe("filesMatchRequest", () => {
  const stored = [
    { path: "app/req/0-one.jpg", name: "one.jpg", type: "image/jpeg", size: 10 },
    { path: "app/req/1-two.mp4", name: "two.mp4", type: "video/mp4", size: 20 },
  ];

  it("matches the same paths and sizes in any order", () => {
    expect(
      filesMatchRequest(stored, [
        { path: "app/req/1-two.mp4", size: 20 },
        { path: "app/req/0-one.jpg", size: 10 },
      ])
    ).toBe(true);
  });

  it("accepts an empty list only for a row with no files", () => {
    expect(filesMatchRequest([], [])).toBe(true);
    expect(filesMatchRequest(stored, [])).toBe(false);
    expect(filesMatchRequest([], [{ path: "app/req/0-one.jpg", size: 10 }])).toBe(false);
  });

  it("rejects a missing, extra, renamed or different-sized file", () => {
    expect(filesMatchRequest(stored, [{ path: "app/req/0-one.jpg", size: 10 }])).toBe(false);
    expect(
      filesMatchRequest(stored, [
        { path: "app/req/0-one.jpg", size: 10 },
        { path: "app/req/1-two.mp4", size: 20 },
        { path: "app/req/2-three.jpg", size: 30 },
      ])
    ).toBe(false);
    expect(
      filesMatchRequest(stored, [
        { path: "app/req/0-other.jpg", size: 10 },
        { path: "app/req/1-two.mp4", size: 20 },
      ])
    ).toBe(false);
    expect(
      filesMatchRequest(stored, [
        { path: "app/req/0-one.jpg", size: 11 },
        { path: "app/req/1-two.mp4", size: 20 },
      ])
    ).toBe(false);
  });

  it("rejects a repeated path that would hide a missing file", () => {
    expect(
      filesMatchRequest(stored, [
        { path: "app/req/0-one.jpg", size: 10 },
        { path: "app/req/0-one.jpg", size: 10 },
      ])
    ).toBe(false);
  });
});

describe("cleanup eligibility", () => {
  const now = new Date("2026-12-07T12:00:00.000Z");
  const olderThan = (ms: number) => new Date(now.getTime() - ms - 60_000).toISOString();
  const youngerThan = (ms: number) => new Date(now.getTime() - ms + 60_000).toISOString();

  const archivedOld = {
    archived_at: now.toISOString(),
    files_removed_at: null,
    submitted_at: olderThan(ARCHIVE_GRACE_MS),
  };

  it("allows an archived row older than seven days", () => {
    expect(isArchiveCleanupDue(archivedOld, now)).toBe(true);
  });

  it("never allows a row that is not archived, however old it is", () => {
    expect(isArchiveCleanupDue({ ...archivedOld, archived_at: null }, now)).toBe(false);
  });

  it("does not allow a row younger than seven days", () => {
    expect(isArchiveCleanupDue({ ...archivedOld, submitted_at: youngerThan(ARCHIVE_GRACE_MS) }, now)).toBe(false);
    expect(isArchiveCleanupDue({ ...archivedOld, submitted_at: null }, now)).toBe(false);
  });

  it("does not allow a row whose files are already removed", () => {
    expect(isArchiveCleanupDue({ ...archivedOld, files_removed_at: now.toISOString() }, now)).toBe(false);
  });

  it("allows only uploading rows older than 24 hours to be deleted", () => {
    expect(isAbandonedUpload({ status: "uploading", created_at: olderThan(ABANDONED_UPLOAD_MS) }, now)).toBe(true);
    expect(isAbandonedUpload({ status: "uploading", created_at: youngerThan(ABANDONED_UPLOAD_MS) }, now)).toBe(false);
    expect(isAbandonedUpload({ status: "new", created_at: olderThan(ABANDONED_UPLOAD_MS) }, now)).toBe(false);
    expect(isAbandonedUpload({ status: "done", created_at: olderThan(ABANDONED_UPLOAD_MS) }, now)).toBe(false);
  });
});
