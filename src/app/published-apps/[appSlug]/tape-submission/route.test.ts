import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const PAGE_ID = "11111111-1111-4111-8111-111111111111";

const state = vi.hoisted(() => ({
  blockRow: null as Record<string, unknown> | null,
  recentCount: 0,
  uploadError: null as { message: string } | null,
  insertError: null as { message: string } | null,
  settingsRow: null as Record<string, unknown> | null,
  uploadedPaths: [] as string[],
  removedPaths: [] as string[],
  insertedRows: [] as Record<string, unknown>[],
}));

vi.mock("@/lib/pwa/data", () => ({
  getPublishedApp: vi.fn(async () => ({
    app: { id: "app-1", name: "Test Club" },
    pages: [{ id: "11111111-1111-4111-8111-111111111111" }],
    preview: false,
  })),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      if (table === "blocks") {
        const builder: Record<string, unknown> = {};
        for (const method of ["select", "eq", "limit"]) {
          builder[method] = () => builder;
        }
        builder.maybeSingle = async () => ({ data: state.blockRow });
        return builder;
      }
      if (table === "tape_submissions") {
        const builder: Record<string, unknown> = {};
        for (const method of ["eq", "gte"]) {
          builder[method] = () => builder;
        }
        builder.select = () => {
          const countBuilder: Record<string, unknown> = {};
          for (const method of ["eq", "gte"]) {
            countBuilder[method] = () => countBuilder;
          }
          countBuilder.then = (resolve: (value: unknown) => unknown) =>
            Promise.resolve({ count: state.recentCount }).then(resolve);
          return countBuilder;
        };
        builder.insert = async (row: Record<string, unknown>) => {
          state.insertedRows.push(row);
          return { error: state.insertError };
        };
        return builder;
      }
      if (table === "tape_submission_settings") {
        const builder: Record<string, unknown> = {};
        for (const method of ["select", "eq"]) {
          builder[method] = () => builder;
        }
        builder.maybeSingle = async () => ({ data: state.settingsRow });
        return builder;
      }
      return {};
    },
    storage: {
      from: () => ({
        upload: async (path: string) => {
          state.uploadedPaths.push(path);
          return { error: state.uploadError };
        },
        remove: async (paths: string[]) => {
          state.removedPaths.push(...paths);
          return { data: [], error: null };
        },
        createSignedUrl: async () => ({ data: { signedUrl: "https://signed.example/h" } }),
      }),
    },
  }),
}));

vi.mock("@/lib/tape-submissions/notify", () => ({
  notifyTapeSubmission: vi.fn(async () => undefined),
}));

import { POST } from "./route";
import { getPublishedApp } from "@/lib/pwa/data";
import { notifyTapeSubmission } from "@/lib/tape-submissions/notify";

function makeRequest(overrides: Record<string, string | null> = {}) {
  const form = new FormData();
  const base: Record<string, string | null> = {
    role: "feature",
    full_name: "Jordan Reyes",
    stage_name: "J Rey",
    email: "jordan@example.com",
    instagram: "jrey.comedy",
    city: "Seattle, WA",
    tape_url: "https://youtu.be/abc",
    bio: "",
    confirm: "yes",
    page_id: PAGE_ID,
    headshot: "FILE",
  };
  const merged = { ...base, ...overrides };
  for (const [key, value] of Object.entries(merged)) {
    if (value === null) continue;
    if (value === "FILE") {
      form.append(key, new File([new Uint8Array(10)], "h.png", { type: "image/png" }));
    } else {
      form.append(key, value);
    }
  }
  return new Request("http://test.local/tape-submission", { method: "POST", body: form });
}

function call(overrides: Record<string, string | null> = {}) {
  return POST(makeRequest(overrides), { params: Promise.resolve({ appSlug: "test" }) });
}

beforeEach(() => {
  state.blockRow = { id: "b1" };
  state.recentCount = 0;
  state.uploadError = null;
  state.insertError = null;
  state.settingsRow = { notify_emails: ["a@example.com", "b@example.com"] };
  state.uploadedPaths = [];
  state.removedPaths = [];
  state.insertedRows = [];
  vi.mocked(getPublishedApp).mockResolvedValue({
    app: { id: "app-1", name: "Test Club" },
    pages: [{ id: PAGE_ID }],
    preview: false,
  } as never);
  vi.mocked(notifyTapeSubmission).mockClear();
});

describe("POST /published-apps/[appSlug]/tape-submission", () => {
  it("404s an unknown app", async () => {
    vi.mocked(getPublishedApp).mockResolvedValueOnce(null as never);
    const response = await call();
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Not found" });
  });

  it("accepts a honeypot submission without saving", async () => {
    const response = await call({ website: "http://spam" });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ ok: true });
    expect(state.insertedRows).toEqual([]);
    expect(notifyTapeSubmission).not.toHaveBeenCalled();
  });

  it("400s an unknown page", async () => {
    const response = await call({ page_id: "22222222-2222-4222-8222-222222222222" });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Invalid page" });
  });

  it("400s a missing full name", async () => {
    const response = await call({ full_name: "" });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Enter your full name." });
  });

  it("400s a missing headshot", async () => {
    const response = await call({ headshot: null });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Add a headshot photo." });
  });

  it("400s when the page has no tape submission block", async () => {
    state.blockRow = null;
    const response = await call();
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Invalid page" });
  });

  it("429s past the hourly limit", async () => {
    state.recentCount = 20;
    const response = await call();
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: "We're getting a lot of tapes right now. Try again in an hour." });
    expect(state.uploadedPaths).toEqual([]);
  });

  it("saves a valid submission and emails the notify list", async () => {
    const response = await call();
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ ok: true });
    expect(state.uploadedPaths).toHaveLength(1);
    expect(state.uploadedPaths[0]).toMatch(/^app-1\/[0-9a-f-]{36}\/headshot\.png$/);
    expect(state.insertedRows).toHaveLength(1);
    expect(state.insertedRows[0]).toEqual(
      expect.objectContaining({
        app_id: "app-1",
        page_id: PAGE_ID,
        role: "feature",
        full_name: "Jordan Reyes",
        instagram: "@jrey.comedy",
        tape_url: "https://youtu.be/abc",
      }),
    );
    expect(state.insertedRows[0]?.headshot_path).toBe(state.uploadedPaths[0]);
    expect(notifyTapeSubmission).toHaveBeenCalledTimes(1);
    expect(notifyTapeSubmission).toHaveBeenCalledWith(
      ["a@example.com", "b@example.com"],
      expect.objectContaining({
        fullName: "Jordan Reyes",
        appName: "Test Club",
        headshotUrl: "https://signed.example/h",
      }),
    );
  });

  it("still succeeds with no notify emails configured", async () => {
    state.settingsRow = null;
    const response = await call();
    expect(response.status).toBe(201);
    expect(notifyTapeSubmission).toHaveBeenCalledWith([], expect.anything());
  });

  it("500s when the photo upload fails", async () => {
    state.uploadError = { message: "boom" };
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await call();
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Couldn't save your photo. Try again." });
    expect(state.insertedRows).toEqual([]);
    spy.mockRestore();
  });

  it("500s and removes the photo when the insert fails", async () => {
    state.insertError = { message: "boom" };
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await call();
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Couldn't send your tape. Try again." });
    expect(state.removedPaths).toEqual(state.uploadedPaths);
    expect(notifyTapeSubmission).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

