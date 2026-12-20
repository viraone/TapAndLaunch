import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "./route";

const mockIsEmailEventManagerForApp = vi.fn();
const mockCreateAdminClient = vi.fn();
const mockIsEmailConfigured = vi.fn();
const mockSendEmailBatch = vi.fn();
const mockSiteOrigin = vi.fn(() => "https://tapandlaunch.com");

vi.mock("@/lib/shows/auth", () => ({
  isEmailEventManagerForApp: (...args: unknown[]) =>
    mockIsEmailEventManagerForApp(...args),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => mockCreateAdminClient(),
}));

vi.mock("@/lib/notifications/email", () => ({
  isEmailConfigured: () => mockIsEmailConfigured(),
  sendEmailBatch: (...args: unknown[]) => mockSendEmailBatch(...args),
}));

vi.mock("@/lib/site", () => ({
  siteOrigin: () => mockSiteOrigin(),
}));

function makeRequest(appId: string, email: string): NextRequest {
  return new NextRequest(
    `http://localhost/api/shows/${appId}/magic-link`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    }
  );
}

function makeAdminMock(opts: {
  appName?: string;
  generateLinkResult?: {
    data?: { properties?: { hashed_token?: string; verification_type?: string } };
    error?: { message: string } | null;
  };
}) {
  const maybeSingle = vi.fn().mockResolvedValue({
    data: opts.appName ? { name: opts.appName } : null,
  });
  const select = vi.fn().mockReturnValue({
    eq: vi.fn().mockReturnValue({
      maybeSingle,
    }),
  });
  const from = vi.fn().mockReturnValue({ select });
  const generateLink = vi.fn().mockResolvedValue(
    opts.generateLinkResult ?? {
      data: {
        properties: {
          hashed_token: "test-hash-token",
          verification_type: "magiclink",
        },
      },
      error: null,
    }
  );
  const admin = {
    from,
    auth: {
      admin: {
        generateLink,
      },
    },
  };
  mockCreateAdminClient.mockReturnValue(admin);
  return { admin, generateLink };
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.RESEND_FROM_EMAIL = "noreply@tapandlaunch.com";
  mockIsEmailConfigured.mockReturnValue(true);
  mockIsEmailEventManagerForApp.mockResolvedValue(true);
  mockSendEmailBatch.mockResolvedValue({ sent: 1, failed: 0 });
});

describe("POST /api/shows/[appId]/magic-link", () => {
  it("returns 200 { ok: true } for non-manager email without calling generateLink or sendEmailBatch", async () => {
    mockIsEmailEventManagerForApp.mockResolvedValue(false);
    const { generateLink } = makeAdminMock({});

    const res = await POST(
      makeRequest("app-nonmanager", "notamanager@example.com"),
      { params: Promise.resolve({ appId: "app-nonmanager" }) }
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ ok: true });
    expect(generateLink).not.toHaveBeenCalled();
    expect(mockSendEmailBatch).not.toHaveBeenCalled();
  });

  it("calls generateLink, builds /auth/confirm URL on https://tapandlaunch.com, and sends 1 email", async () => {
    const { generateLink } = makeAdminMock({
      appName: "MyApp",
      generateLinkResult: {
        data: {
          properties: {
            hashed_token: "abc123hash",
            verification_type: "magiclink",
          },
        },
        error: null,
      },
    });

    const res = await POST(
      makeRequest("app-valid", "manager@example.com"),
      { params: Promise.resolve({ appId: "app-valid" }) }
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ ok: true });

    expect(generateLink).toHaveBeenCalledWith({
      type: "magiclink",
      email: "manager@example.com",
    });

    expect(mockSendEmailBatch).toHaveBeenCalledTimes(1);
    const [from, emails] = mockSendEmailBatch.mock.calls[0];
    expect(from).toContain("noreply@tapandlaunch.com");
    expect(emails).toHaveLength(1);
    expect(emails[0].to).toBe("manager@example.com");
    expect(emails[0].subject).toContain("MyApp");
    expect(emails[0].html).toContain("https://tapandlaunch.com/auth/confirm");
    expect(emails[0].html).not.toContain("localhost");
  });

  it("two rapid POSTs for same appId+email both return 200 but generateLink and sendEmailBatch called only once", async () => {
    const { generateLink } = makeAdminMock({
      appName: "MyApp",
    });

    const [res1, res2] = await Promise.all([
      POST(
        makeRequest("app-cooldown", "dup@example.com"),
        { params: Promise.resolve({ appId: "app-cooldown" }) }
      ),
      POST(
        makeRequest("app-cooldown", "dup@example.com"),
        { params: Promise.resolve({ appId: "app-cooldown" }) }
      ),
    ]);

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
    const body1 = await res1.json();
    const body2 = await res2.json();
    expect(body1).toEqual({ ok: true });
    expect(body2).toEqual({ ok: true });

    expect(generateLink).toHaveBeenCalledTimes(1);
    expect(mockSendEmailBatch).toHaveBeenCalledTimes(1);
  });

  it("when sendEmailBatch fails, returns 500 with error and clears cooldown so retry succeeds", async () => {
    const { generateLink } = makeAdminMock({
      appName: "MyApp",
    });

    mockSendEmailBatch.mockResolvedValueOnce({
      sent: 0,
      failed: 1,
      error: "boom",
    });

    const res1 = await POST(
      makeRequest("app-fail", "fail@example.com"),
      { params: Promise.resolve({ appId: "app-fail" }) }
    );

    expect(res1.status).toBe(500);
    const body1 = await res1.json();
    expect(body1).toHaveProperty("error");

    // Cooldown should be cleared, so retry succeeds
    mockSendEmailBatch.mockResolvedValueOnce({ sent: 1, failed: 0 });

    const res2 = await POST(
      makeRequest("app-fail", "fail@example.com"),
      { params: Promise.resolve({ appId: "app-fail" }) }
    );

    expect(res2.status).toBe(200);
    const body2 = await res2.json();
    expect(body2).toEqual({ ok: true });
    expect(generateLink).toHaveBeenCalledTimes(2);
    expect(mockSendEmailBatch).toHaveBeenCalledTimes(2);
  });

  it("when isEmailConfigured returns false, returns 500 without calling generateLink", async () => {
    mockIsEmailConfigured.mockReturnValue(false);
    const { generateLink } = makeAdminMock({});

    const res = await POST(
      makeRequest("app-noconfig", "noconfig@example.com"),
      { params: Promise.resolve({ appId: "app-noconfig" }) }
    );

    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body).toHaveProperty("error");
    expect(generateLink).not.toHaveBeenCalled();
    expect(mockSendEmailBatch).not.toHaveBeenCalled();
  });
});
