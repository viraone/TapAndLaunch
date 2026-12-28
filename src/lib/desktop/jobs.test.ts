import { describe, it, expect } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { queueDesktopJobs, claimDesktopJobs } from "./jobs";
import type { RecentClientFile } from "./jobs";

function makeFakeAdmin(overrides: Record<string, unknown> = {}): SupabaseClient<Database> {
  return {
    from: () => ({
      insert: () => Promise.resolve({ error: null }),
      update: () => ({
        eq: () => ({
          eq: () => ({
            gte: () => ({
              select: () => Promise.resolve({ data: [], error: null }),
            }),
          }),
        }),
      }),
      ...overrides,
    }),
  } as unknown as SupabaseClient<Database>;
}

describe("queueDesktopJobs", () => {
  const files: RecentClientFile[] = [
    {
      id: "abc12345-0",
      name: "photo.jpg",
      type: "image/jpeg",
      size: 1024,
      submittedAt: "2025-01-01T00:00:00Z",
      path: "app1/req1/0-photo.jpg",
    },
  ];

  it("maps a save op to the file's path", async () => {
    let insertedRows: unknown[] = [];
    const admin = makeFakeAdmin({
      insert: (rows: unknown[]) => {
        insertedRows = rows;
        return Promise.resolve({ error: null });
      },
    });

    const result = await queueDesktopJobs(admin, {
      appId: "app1",
      ownerId: "owner1",
      ops: [{ op: "save", file: "abc12345-0", folder: "sub" }],
      depth: 1,
      files,
    });

    expect(result.queued).toBe(1);
    expect(result.problems).toEqual([]);
    expect(insertedRows).toHaveLength(1);
    const row = insertedRows[0] as Record<string, unknown>;
    expect(row.file_path).toBe("app1/req1/0-photo.jpg");
    expect(row.file_name).toBe("photo.jpg");
    expect(row.path).toBe("sub");
    expect(row.op).toBe("save");
  });

  it("reports an unknown id as a problem and inserts no row", async () => {
    let insertedRows: unknown[] | null = null;
    const admin = makeFakeAdmin({
      insert: (rows: unknown[]) => {
        insertedRows = rows;
        return Promise.resolve({ error: null });
      },
    });

    const result = await queueDesktopJobs(admin, {
      appId: "app1",
      ownerId: "owner1",
      ops: [{ op: "save", file: "nonexistent-0", folder: "" }],
      depth: 0,
      files,
    });

    expect(result.queued).toBe(0);
    expect(result.problems).toContain("I couldn't find that file.");
    expect(insertedRows).toBeNull();
  });
});

describe("claimDesktopJobs", () => {
  it("returns [] for undefined owner without touching the fake", async () => {
    let fromCalled = false;
    const admin = makeFakeAdmin({
      update: () => {
        fromCalled = true;
        return {
          eq: () => ({
            eq: () => ({
              gte: () => ({
                select: () => Promise.resolve({ data: [], error: null }),
              }),
            }),
          }),
        };
      },
    });

    const result = await claimDesktopJobs(admin, undefined);
    expect(result).toEqual([]);
    expect(fromCalled).toBe(false);
  });
});
