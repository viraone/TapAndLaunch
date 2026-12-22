import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const state = vi.hoisted(() => ({
  user: { id: "user-1" } as { id: string } | null,
  editor: true,
  link: { id: "link-1", token: "t".repeat(43), client_email: "client@example.com" } as Record<
    string,
    unknown
  > | null,
  app: { name: "Bakery" } as Record<string, unknown> | null,
  inserted: [] as Record<string, unknown>[],
  reply: { id: "reply-1", body: "Thanks!", created_at: "2026-12-07T12:00:00.000Z" } as Record<string, unknown>,
  earlierCount: 0,
  notified: [] as Record<string, unknown>[],
  uploadPaths: [] as string[],
  uploadError: false,
  deleted: 0,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
  }),
}));

vi.mock("@/lib/org", () => ({
  isAppEditor: async () => state.editor,
}));

vi.mock("@/lib/client-requests/notify", () => ({
  notifyClientReply: async (input: Record<string, unknown>) => {
    state.notified.push(input);
  },
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      const builder: Record<string, unknown> = {};
      for (const method of ["select", "eq", "is", "in", "gte", "neq", "order", "limit", "update"]) {
        builder[method] = () => builder;
      }
      builder.insert = (row: Record<string, unknown>) => {
        state.inserted.push(row);
        return builder;
      };
      builder.delete = () => {
        state.deleted += 1;
        return builder;
      };
      builder.maybeSingle = async () => {
        if (table === "client_request_links") return { data: state.link, error: null };
        if (table === "apps") return { data: state.app, error: null };
        return { data: null, error: null };
      };
      builder.single = async () => ({ data: state.reply, error: null });
      // The "was there another reply in the last ten minutes?" count query ends here.
      builder.then = (resolve: (value: unknown) => unknown) =>
        Promise.resolve({ data: null, count: state.earlierCount, error: null }).then(resolve);
      return builder;
    },
    storage: {
      from: () => ({
        createSignedUploadUrl: async (path: string) => {
          state.uploadPaths.push(path);
          if (state.uploadError) return { data: null, error: { message: "nope" } };
          return { data: { token: `token-${path}`, signedUrl: `https://upload.example/${path}` }, error: null };
        },
      }),
    },
  }),
}));

import { POST } from "./route";

const APP_ID = "app-1";
const originalApps = process.env.CLIENT_REQUEST_APP_IDS;

function file(overrides: Partial<{ name: string; type: string; size: number }> = {}) {
  return { name: "photo.jpg", type: "image/jpeg", size: 1024, ...overrides };
}

function post(body: unknown, appId = APP_ID) {
  return POST(
    new Request(`http://localhost/api/apps/${appId}/client-requests/replies`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ appId }) }
  );
}

beforeEach(() => {
  process.env.CLIENT_REQUEST_APP_IDS = APP_ID;
  state.user = { id: "user-1" };
  state.editor = true;
  state.link = { id: "link-1", token: "t".repeat(43), client_email: "client@example.com" };
  state.app = { name: "Bakery" };
  state.inserted = [];
  state.reply = { id: "reply-1", body: "Thanks!", created_at: "2026-12-07T12:00:00.000Z" };
  state.earlierCount = 0;
  state.notified = [];
  state.uploadPaths = [];
  state.uploadError = false;
  state.deleted = 0;
});

afterEach(() => {
  if (originalApps === undefined) delete process.env.CLIENT_REQUEST_APP_IDS;
  else process.env.CLIENT_REQUEST_APP_IDS = originalApps;
});

describe("POST /api/apps/[appId]/client-requests/replies", () => {
  it("404s an app that is not switched on", async () => {
    const response = await post({ body: "Hello" }, "other-app");

    expect(response.status).toBe(404);
    expect(state.inserted).toHaveLength(0);
  });

  it("401s when signed out", async () => {
    state.user = null;

    const response = await post({ body: "Hello" });

    expect(response.status).toBe(401);
    expect(state.inserted).toHaveLength(0);
  });

  it("403s a non-editor", async () => {
    state.editor = false;

    const response = await post({ body: "Hello" });

    expect(response.status).toBe(403);
    expect(state.inserted).toHaveLength(0);
  });

  it("400s an empty reply with no files", async () => {
    const response = await post({ body: "   " });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "Write a reply or attach at least one file." });
    expect(state.inserted).toHaveLength(0);
  });

  it("400s a file type the bucket cannot take", async () => {
    const response = await post({ body: "", files: [file({ name: "notes.pdf", type: "application/pdf" })] });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "Each file needs to be a JPEG, PNG, WebP, GIF, HEIC or an MP4, QuickTime or WebM video.",
    });
    expect(state.inserted).toHaveLength(0);
  });

  it("writes a text-only reply as sent and emails the client once", async () => {
    const response = await post({ body: "  Thanks!  " });
    const body = (await response.json()) as { reply: { id: string; body: string; files: unknown[] } };

    expect(response.status).toBe(200);
    expect(body.reply).toMatchObject({ id: "reply-1", body: "Thanks!", files: [] });
    expect(state.inserted).toHaveLength(1);
    expect(state.inserted[0]).toMatchObject({
      app_id: APP_ID,
      link_id: "link-1",
      body: "Thanks!",
      files: [],
      status: "sent",
    });
    expect(state.uploadPaths).toEqual([]);
    expect(state.notified).toHaveLength(1);
    expect(state.notified[0]).toMatchObject({
      appName: "Bakery",
      to: "client@example.com",
    });
    expect(String(state.notified[0].chatUrl)).toMatch(new RegExp(`/request/${"t".repeat(43)}$`));
  });

  it("writes a reply with files as uploading, returns signed uploads and sends no email yet", async () => {
    const response = await post({ body: "", files: [file()] });
    const body = (await response.json()) as {
      replyId: string;
      uploads: { path: string; token: string; signedUrl: string; name: string; type: string }[];
    };

    expect(response.status).toBe(200);
    expect(body.replyId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(state.inserted).toHaveLength(1);
    expect(state.inserted[0]).toMatchObject({
      id: body.replyId,
      app_id: APP_ID,
      link_id: "link-1",
      body: "",
      status: "uploading",
    });
    expect(state.inserted[0].files).toEqual([
      {
        path: `${APP_ID}/${body.replyId}/0-photo.jpg`,
        name: "photo.jpg",
        type: "image/jpeg",
        size: 1024,
      },
    ]);
    expect(body.uploads).toEqual([
      {
        path: `${APP_ID}/${body.replyId}/0-photo.jpg`,
        token: `token-${APP_ID}/${body.replyId}/0-photo.jpg`,
        signedUrl: `https://upload.example/${APP_ID}/${body.replyId}/0-photo.jpg`,
        name: "photo.jpg",
        type: "image/jpeg",
      },
    ]);
    expect(state.uploadPaths).toEqual([`${APP_ID}/${body.replyId}/0-photo.jpg`]);
    expect(state.notified).toHaveLength(0);
  });

  it("keeps the files' resolved type in the stored metadata", async () => {
    const response = await post({ files: [file({ name: "IMG_0042.HEIC", type: "" })] });
    const body = (await response.json()) as { replyId: string; uploads: { path: string }[] };

    expect(response.status).toBe(200);
    expect(state.inserted[0].files).toEqual([
      {
        path: `${APP_ID}/${body.replyId}/0-IMG_0042.heic`,
        name: "IMG_0042.HEIC",
        type: "image/heic",
        size: 1024,
      },
    ]);
  });

  it("deletes the half-made reply when a signed upload cannot be made", async () => {
    state.uploadError = true;

    const response = await post({ body: "Hi", files: [file()] });

    expect(response.status).toBe(500);
    expect(state.deleted).toBe(1);
    expect(state.notified).toHaveLength(0);
  });

  it("skips the email when this link already had a reply in the last ten minutes", async () => {
    state.earlierCount = 1;

    const response = await post({ body: "Another thought" });

    expect(response.status).toBe(200);
    expect(state.inserted).toHaveLength(1);
    expect(state.notified).toHaveLength(0);
  });

  it("skips the email when the link has no client email", async () => {
    state.link = { id: "link-1", token: "t".repeat(43), client_email: null };

    const response = await post({ body: "Hello" });

    expect(response.status).toBe(200);
    expect(state.notified).toHaveLength(0);
  });

  it("saves a text-only reply with a send time as scheduled and sends no email", async () => {
    const at = new Date(Date.now() + 60 * 60 * 1000).toISOString();

    const response = await post({ body: "Later", scheduledFor: at });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ scheduled: { id: "reply-1", body: "Thanks!", scheduledFor: at, fileCount: 0 } });
    expect(state.inserted[0]).toMatchObject({ status: "scheduled", scheduled_for: at, files: [] });
    expect(state.notified).toHaveLength(0);
  });

  it("keeps a reply with files as uploading and stores its send time", async () => {
    const at = new Date(Date.now() + 60 * 60 * 1000).toISOString();

    await post({ body: "", files: [file()], scheduledFor: at });

    expect(state.inserted[0]).toMatchObject({ status: "uploading", scheduled_for: at });
    expect(state.uploadPaths).toHaveLength(1);
    expect(state.notified).toHaveLength(0);
  });

  it("400s a send time in the past", async () => {
    const response = await post({ body: "Later", scheduledFor: "2020-01-01T00:00:00.000Z" });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "Pick a send time in the future." });
    expect(state.inserted).toHaveLength(0);
  });

  it("stores no send time for a reply sent now", async () => {
    const response = await post({ body: "Thanks!" });

    expect(response.status).toBe(200);
    expect(state.inserted[0].scheduled_for).toBeNull();
    expect(state.inserted[0]).toMatchObject({ status: "sent" });
  });
});
