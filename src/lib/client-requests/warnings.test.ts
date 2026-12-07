import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  CLIENT_FILES_STALE_MS,
  CLIENT_FILES_WARNING_BYTES,
  formatClientBytes,
  isStaleClientRequest,
  remainingClientFileBytes,
  renderStaleArchiveEmail,
  renderStorageSizeEmail,
} from "./warnings";

const now = new Date("2026-12-07T12:00:00.000Z");

const file = (path: string, size: number) => ({ path, name: path.split("/").pop() ?? "f", type: "image/jpeg", size });

function submittedAgo(ms: number): string {
  return new Date(now.getTime() - ms).toISOString();
}

describe("isStaleClientRequest", () => {
  const stale = {
    status: "new" as const,
    submitted_at: submittedAgo(CLIENT_FILES_STALE_MS + 60_000),
    archived_at: null,
    files: [file("app/req/0-a.jpg", 10)],
  };

  it("warns about a submitted request older than 24 hours with files and no archive", () => {
    expect(isStaleClientRequest(stale, now)).toBe(true);
    expect(isStaleClientRequest({ ...stale, status: "done" }, now)).toBe(true);
  });

  it("does not warn about a request younger than 24 hours", () => {
    expect(isStaleClientRequest({ ...stale, submitted_at: submittedAgo(CLIENT_FILES_STALE_MS - 60_000) }, now)).toBe(false);
  });

  it("does not warn when the request has no files, no submitted time, or is not submitted", () => {
    expect(isStaleClientRequest({ ...stale, files: [] }, now)).toBe(false);
    expect(isStaleClientRequest({ ...stale, files: [null] }, now)).toBe(false);
    expect(isStaleClientRequest({ ...stale, submitted_at: null }, now)).toBe(false);
    expect(isStaleClientRequest({ ...stale, status: "uploading" }, now)).toBe(false);
  });

  it("does not warn once the Mac Studio has confirmed the copy", () => {
    expect(isStaleClientRequest({ ...stale, archived_at: now.toISOString() }, now)).toBe(false);
  });
});

describe("remainingClientFileBytes", () => {
  it("adds up the files of rows whose files are still in storage", () => {
    expect(
      remainingClientFileBytes([
        { files_removed_at: null, files: [file("a/r/0-a.jpg", 10), file("a/r/1-b.mp4", 20)] },
        { files_removed_at: null, files: [file("a/r2/0-c.jpg", 5)] },
      ])
    ).toBe(35);
  });

  it("skips rows whose files were removed and malformed entries", () => {
    expect(
      remainingClientFileBytes([
        { files_removed_at: now.toISOString(), files: [file("a/r/0-a.jpg", 10)] },
        { files_removed_at: null, files: [null, { path: 1 }, file("a/r/1-b.mp4", 20)] },
      ])
    ).toBe(20);
  });

  it("is zero for no rows", () => {
    expect(remainingClientFileBytes([])).toBe(0);
  });

  it("crosses the 500 MB warning line only when the remaining files do", () => {
    const atLimit = remainingClientFileBytes([
      { files_removed_at: null, files: [file("a/r/0-a.mp4", CLIENT_FILES_WARNING_BYTES)] },
    ]);
    const overLimit = remainingClientFileBytes([
      { files_removed_at: null, files: [file("a/r/0-a.mp4", CLIENT_FILES_WARNING_BYTES + 1)] },
    ]);

    expect(atLimit > CLIENT_FILES_WARNING_BYTES).toBe(false);
    expect(overLimit > CLIENT_FILES_WARNING_BYTES).toBe(true);
  });
});

describe("formatClientBytes", () => {
  it("shows megabytes below a gigabyte and gigabytes above", () => {
    expect(formatClientBytes(CLIENT_FILES_WARNING_BYTES)).toBe("500 MB");
    expect(formatClientBytes(1.25 * 1024 ** 3)).toBe("1.3 GB");
  });
});

describe("warning emails", () => {
  it("escapes a client name before putting it in the HTML", () => {
    const { html } = renderStaleArchiveEmail({
      appName: "Bakery <script>",
      inboxUrl: "https://tapandlaunch.com/dashboard",
      requests: [{ clientName: "<img src=x onerror=alert(1)>", submittedAt: "2026-12-01T10:00:00Z", fileCount: 2 }],
    });

    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;img src=x");
    expect(html).toContain("Bakery &lt;script&gt;");
    expect(html).toContain("2 files");
  });

  it("names the total in the storage email", () => {
    const { subject, html } = renderStorageSizeEmail({
      appName: "Bakery",
      inboxUrl: "https://tapandlaunch.com/dashboard",
      totalBytes: 620 * 1024 * 1024,
    });

    expect(subject).toContain("500 MB");
    expect(html).toContain("620 MB");
  });
});
