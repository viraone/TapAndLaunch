import { describe, it, expect } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { queueDesktopJobs, claimDesktopJobs, listRecentClientFiles, addDesktopJobProgress, listLiveDesktopJobs } from "./jobs";
import type { RecentClientFile } from "./jobs";
import { upcomingFriday } from "./flyer";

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

  it("saves an AI-chat attachment by its short id", async () => {
    let insertedRows: unknown[] = [];
    const admin = makeFakeAdmin({
      insert: (rows: unknown[]) => {
        insertedRows = rows;
        return Promise.resolve({ error: null });
      },
    });

    const aiFiles: RecentClientFile[] = [
      {
        id: "msg12345-0",
        name: "screenshot.png",
        type: "image/png",
        size: 2048,
        submittedAt: "2025-06-01T12:00:00Z",
        path: "app1/chat/screenshot.png",
        label: "attached by Viradeth in the AI chat",
      },
    ];

    const result = await queueDesktopJobs(admin, {
      appId: "app1",
      ownerId: "owner1",
      ops: [{ op: "save", file: "msg12345-0", folder: "screenshots" }],
      depth: 0,
      files: aiFiles,
    });

    expect(result.queued).toBe(1);
    expect(result.problems).toEqual([]);
    expect(insertedRows).toHaveLength(1);
    const row = insertedRows[0] as Record<string, unknown>;
    expect(row.file_path).toBe("app1/chat/screenshot.png");
    expect(row.file_name).toBe("screenshot.png");
    expect(row.path).toBe("screenshots");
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

  it("queues an instagram op with path and caption", async () => {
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
      ops: [{ op: "instagram", path: "videos/clip.mp4", caption: "Check this out" }],
      depth: 1,
      files,
    });

    expect(result.queued).toBe(1);
    expect(result.problems).toEqual([]);
    expect(insertedRows).toHaveLength(1);
    const row = insertedRows[0] as Record<string, unknown>;
    expect(row.op).toBe("instagram");
    expect(row.path).toBe("videos/clip.mp4");
    expect(row.caption).toBe("Check this out");
  });

  it("queues an instagram_share op with empty path", async () => {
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
      ops: [{ op: "instagram_share" }],
      depth: 1,
      files,
    });

    expect(result.queued).toBe(1);
    expect(result.problems).toEqual([]);
    expect(insertedRows).toHaveLength(1);
    const row = insertedRows[0] as Record<string, unknown>;
    expect(row.op).toBe("instagram_share");
    expect(row.path).toBe("");
  });

  it("queues flyer_story with image stores the image name as path", async () => {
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
      ops: [{ op: "flyer_story", image: "rickshaw01" }],
      depth: 1,
      files,
    });

    expect(result.queued).toBe(1);
    expect(result.problems).toEqual([]);
    expect(insertedRows).toHaveLength(1);
    const row = insertedRows[0] as Record<string, unknown>;
    expect(row.op).toBe("flyer_story");
    expect(row.path).toBe("rickshaw01");
  });

  it("queues flyer_story without image stores upcomingFriday folder as path", async () => {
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
      ops: [{ op: "flyer_story" }],
      depth: 1,
      files,
    });

    expect(result.queued).toBe(1);
    expect(result.problems).toEqual([]);
    expect(insertedRows).toHaveLength(1);
    const row = insertedRows[0] as Record<string, unknown>;
    expect(row.op).toBe("flyer_story");
    expect(row.path).toBe(upcomingFriday(new Date()).folder);
  });
});

describe("listRecentClientFiles", () => {
  it("includes AI-chat attachments when userId is given", async () => {
    const admin = {
      from: (table: string) => {
        if (table === "owner_ai_chat_messages") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  eq: () => ({
                    order: () => ({
                      limit: () =>
                        Promise.resolve({
                          data: [
                            {
                              id: "msg12345-aaaa-bbbb-cccc",
                              files: [
                                {
                                  name: "screenshot.png",
                                  type: "image/png",
                                  size: 2048,
                                  path: "app1/chat/screenshot.png",
                                },
                              ],
                              created_at: "2025-06-01T12:00:00Z",
                            },
                          ],
                          error: null,
                        }),
                    }),
                  }),
                }),
              }),
            }),
          };
        }
        return {
          select: () => ({
            eq: () => ({
              in: () => ({
                not: () => ({
                  is: () => ({
                    order: () => ({
                      limit: () =>
                        Promise.resolve({ data: [], error: null }),
                    }),
                  }),
                }),
              }),
            }),
          }),
        };
      },
    } as unknown as SupabaseClient<Database>;

    const result = await listRecentClientFiles(admin, "app1", "user1");

    expect(result).toHaveLength(1);
    expect(result[0].id).toBe("msg12345-0");
    expect(result[0].name).toBe("screenshot.png");
    expect(result[0].label).toBe("attached by Viradeth in the AI chat");
    expect(result[0].path).toBe("app1/chat/screenshot.png");
  });

  it("returns only client-request files when userId is omitted", async () => {
    const admin = {
      from: () => ({
        select: () => ({
          eq: () => ({
            in: () => ({
              not: () => ({
                is: () => ({
                  order: () => ({
                    limit: () =>
                      Promise.resolve({
                        data: [
                          {
                            id: "req-1",
                            files: [
                              {
                                name: "doc.pdf",
                                type: "application/pdf",
                                size: 512,
                                path: "app1/req1/doc.pdf",
                              },
                            ],
                            submitted_at: "2025-05-01T00:00:00Z",
                          },
                        ],
                        error: null,
                      }),
                  }),
                }),
              }),
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient<Database>;

    const result = await listRecentClientFiles(admin, "app1");

    expect(result).toHaveLength(1);
    expect(result[0].name).toBe("doc.pdf");
    expect(result[0].label).toBeUndefined();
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

describe("addDesktopJobProgress", () => {
  it("appends a progress entry for a running job", async () => {
    let updatedProgress: unknown = null;
    const admin = {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: () =>
              Promise.resolve({
                data: { status: "running", progress: [{ message: "first", at: "2025-01-01T00:00:00Z" }] },
                error: null,
              }),
          }),
        }),
        update: (values: Record<string, unknown>) => {
          updatedProgress = values.progress;
          return {
            eq: () => ({
              eq: () => Promise.resolve({ error: null }),
            }),
          };
        },
      }),
    } as unknown as SupabaseClient<Database>;

    const result = await addDesktopJobProgress(admin, "job-1", "second", new Date("2025-06-01T12:00:00Z"));

    expect(result).toBe(true);
    const entries = updatedProgress as { message: string; at: string }[];
    expect(entries).toHaveLength(2);
    expect(entries[1].message).toBe("second");
    expect(entries[1].at).toBe("2025-06-01T12:00:00.000Z");
  });

  it("returns false for a non-running job", async () => {
    const admin = {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: () =>
              Promise.resolve({
                data: { status: "done", progress: [] },
                error: null,
              }),
          }),
        }),
      }),
    } as unknown as SupabaseClient<Database>;

    const result = await addDesktopJobProgress(admin, "job-1", "hello");
    expect(result).toBe(false);
  });
});

describe("listLiveDesktopJobs", () => {
  it("maps rows to camelCase LiveDesktopJob objects", async () => {
    const admin = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              in: () => ({
                order: () =>
                  Promise.resolve({
                    data: [
                      {
                        id: "job-1",
                        op: "list",
                        status: "running",
                        path: "/some/path",
                        created_at: "2025-01-01T00:00:00Z",
                        updated_at: "2025-01-01T00:01:00Z",
                        progress: [{ message: "step", at: "2025-01-01T00:00:30Z" }],
                      },
                    ],
                    error: null,
                  }),
              }),
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient<Database>;

    const result = await listLiveDesktopJobs(admin, "app1", "owner1");

    expect(result).toHaveLength(1);
    expect(result[0].id).toBe("job-1");
    expect(result[0].op).toBe("list");
    expect(result[0].status).toBe("running");
    expect(result[0].path).toBe("/some/path");
    expect(result[0].createdAt).toBe("2025-01-01T00:00:00Z");
    expect(result[0].updatedAt).toBe("2025-01-01T00:01:00Z");
    expect(result[0].progress).toEqual([{ message: "step", at: "2025-01-01T00:00:30Z" }]);
  });
});
