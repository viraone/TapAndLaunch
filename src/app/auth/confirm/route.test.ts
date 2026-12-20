import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET } from "./route";

const mockVerifyOtp = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(() => ({
    auth: {
      verifyOtp: mockVerifyOtp,
    },
  })),
}));

vi.mock("@/lib/site", () => ({
  siteOrigin: vi.fn(() => "https://tapandlaunch.com"),
}));

describe("auth confirm route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects to the real site origin on success", async () => {
    mockVerifyOtp.mockResolvedValue({ error: null });
    const request = new Request(
      "http://localhost:3000/auth/confirm?token_hash=abc&type=magiclink&next=%2Fshows%2Fapp-1"
    );

    const response = await GET(request);

    expect(mockVerifyOtp).toHaveBeenCalledWith({ type: "magiclink", token_hash: "abc" });
    expect(response.headers.get("location")).toBe("https://tapandlaunch.com/shows/app-1");
  });

  it("redirects to shows with error=link on verification failure for shows", async () => {
    mockVerifyOtp.mockResolvedValue({ error: { message: "expired" } });
    const request = new Request(
      "http://localhost:3000/auth/confirm?token_hash=abc&type=magiclink&next=%2Fshows%2Fapp-1"
    );

    const response = await GET(request);

    expect(response.headers.get("location")).toBe("https://tapandlaunch.com/shows/app-1?error=link");
  });

  it("redirects to forgot-password with error=link on recovery failure", async () => {
    mockVerifyOtp.mockResolvedValue({ error: { message: "expired" } });
    const request = new Request(
      "http://localhost:3000/auth/confirm?token_hash=abc&type=recovery&next=%2Fdashboard"
    );

    const response = await GET(request);

    expect(response.headers.get("location")).toBe("https://tapandlaunch.com/forgot-password?error=link");
  });

  it("redirects to login with error=auth_callback_failed on other failures", async () => {
    mockVerifyOtp.mockResolvedValue({ error: { message: "expired" } });
    const request = new Request(
      "http://localhost:3000/auth/confirm?token_hash=abc&type=magiclink&next=%2Fdashboard"
    );

    const response = await GET(request);

    expect(response.headers.get("location")).toBe("https://tapandlaunch.com/login?error=auth_callback_failed");
  });
});
