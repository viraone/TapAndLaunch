import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const mocks = vi.hoisted(() => ({
  getPublishedApp: vi.fn(),
  showProjectFor: vi.fn(),
  comicFromToken: vi.fn(),
  isHostToken: vi.fn(),
  showClient: vi.fn(),
  createAdminClient: vi.fn(),
  fromSpy: vi.fn(),
}));

vi.mock("@/lib/pwa/data", () => ({
  getPublishedApp: mocks.getPublishedApp,
}));

vi.mock("@/lib/openmic/push-server", () => ({
  showProjectFor: mocks.showProjectFor,
  comicFromToken: mocks.comicFromToken,
  isHostToken: mocks.isHostToken,
  showClient: mocks.showClient,
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: mocks.createAdminClient,
}));

describe("POST /published-apps/[appSlug]/openmic/ai/log", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.getPublishedApp.mockResolvedValue({
      app: { id: "app-1", created_by: "owner-id" },
    });

    mocks.showProjectFor.mockResolvedValue({});
    mocks.isHostToken.mockResolvedValue(true);

    mocks.showClient.mockReturnValue({
      from: () => ({
        select: async () => ({
          data: [{ email: "owner@x.com", display_name: "Owner" }],
          error: null,
        }),
      }),
    });

    mocks.fromSpy.mockImplementation((table: string) => ({
      select: () => ({
        eq: () => ({
          order: () => ({
            limit: async () => {
              if (table === "openmic_ai_log") {
                return {
                  data: [
                    {
                      id: 1,
                      created_at: "2026-12-25T00:00:00Z",
                      host_email: "owner@x.com",
                      message: "m",
                      reply: "r",
                      command: null,
                      outcome: "answered",
                    },
                  ],
                  error: null,
                };
              }
              return { data: [], error: null };
            },
          }),
        }),
      }),
    }));

    mocks.createAdminClient.mockReturnValue({
      auth: {
        admin: {
          getUserById: async () => ({
            data: { user: { email: "owner@x.com" } },
          }),
        },
      },
      from: mocks.fromSpy,
    });
  });

  it("owner reads the log", async () => {
    mocks.comicFromToken.mockResolvedValue({ email: "Owner@x.com" });

    const request = new Request("http://x", {
      method: "POST",
      body: JSON.stringify({ token: "t".repeat(30) }),
    });

    const response = await POST(request, {
      params: Promise.resolve({ appSlug: "s" }),
    });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.entries).toHaveLength(1);
    expect(body.entries[0].who).toBe("Owner");
  });

  it("another host is refused", async () => {
    mocks.comicFromToken.mockResolvedValue({ email: "other@x.com" });

    const request = new Request("http://x", {
      method: "POST",
      body: JSON.stringify({ token: "t".repeat(30) }),
    });

    const response = await POST(request, {
      params: Promise.resolve({ appSlug: "s" }),
    });

    expect(response.status).toBe(403);
    expect(mocks.fromSpy).not.toHaveBeenCalled();
  });

  it("check as owner returns allowed true", async () => {
    mocks.comicFromToken.mockResolvedValue({ email: "Owner@x.com" });

    const request = new Request("http://x", {
      method: "POST",
      body: JSON.stringify({ token: "t".repeat(30), check: true }),
    });

    const response = await POST(request, {
      params: Promise.resolve({ appSlug: "s" }),
    });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual({ allowed: true });
  });

  it("check as another host returns allowed false", async () => {
    mocks.comicFromToken.mockResolvedValue({ email: "other@x.com" });

    const request = new Request("http://x", {
      method: "POST",
      body: JSON.stringify({ token: "t".repeat(30), check: true }),
    });

    const response = await POST(request, {
      params: Promise.resolve({ appSlug: "s" }),
    });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual({ allowed: false });
  });

  it("includes sheet log entries", async () => {
    mocks.comicFromToken.mockResolvedValue({ email: "Owner@x.com" });

    mocks.fromSpy.mockImplementation((table: string) => ({
      select: () => ({
        eq: () => ({
          order: () => ({
            limit: async () => {
              if (table === "openmic_ai_log") {
                return {
                  data: [
                    {
                      id: 1,
                      created_at: "2026-12-25T00:00:00Z",
                      host_email: "owner@x.com",
                      message: "m",
                      reply: "r",
                      command: null,
                      outcome: "answered",
                    },
                  ],
                  error: null,
                };
              }
              if (table === "openmic_sheet_log") {
                return {
                  data: [
                    {
                      id: 10,
                      created_at: "2026-12-26T00:00:00Z",
                      changes: ["Added Sam (row 9)"],
                    },
                  ],
                  error: null,
                };
              }
              return { data: [], error: null };
            },
          }),
        }),
      }),
    }));

    const request = new Request("http://x", {
      method: "POST",
      body: JSON.stringify({ token: "t".repeat(30) }),
    });

    const response = await POST(request, {
      params: Promise.resolve({ appSlug: "s" }),
    });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.entries).toHaveLength(2);
    expect(body.entries[0].who).toBe("Google Sheet");
  });

  it("sheet read error still returns 200 with ai log entries", async () => {
    mocks.comicFromToken.mockResolvedValue({ email: "Owner@x.com" });

    mocks.fromSpy.mockImplementation((table: string) => ({
      select: () => ({
        eq: () => ({
          order: () => ({
            limit: async () => {
              if (table === "openmic_ai_log") {
                return {
                  data: [
                    {
                      id: 1,
                      created_at: "2026-12-25T00:00:00Z",
                      host_email: "owner@x.com",
                      message: "m",
                      reply: "r",
                      command: null,
                      outcome: "answered",
                    },
                  ],
                  error: null,
                };
              }
              if (table === "openmic_sheet_log") {
                return { data: null, error: { message: "no table" } };
              }
              return { data: [], error: null };
            },
          }),
        }),
      }),
    }));

    const request = new Request("http://x", {
      method: "POST",
      body: JSON.stringify({ token: "t".repeat(30) }),
    });

    const response = await POST(request, {
      params: Promise.resolve({ appSlug: "s" }),
    });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.entries).toHaveLength(1);
  });
});
