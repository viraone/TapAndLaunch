import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createClient } from "@/lib/supabase/server";
import { isAppEditor } from "@/lib/org";
import { askDeepSeek } from "@/lib/ai/deepseek";
import { POST } from "./route";

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}));

vi.mock("@/lib/org", () => ({
  isAppEditor: vi.fn(),
}));

vi.mock("@/lib/ai/deepseek", () => ({
  askDeepSeek: vi.fn(),
}));

const APP_ID = "app-1";
const originalApps = process.env.CLIENT_REQUEST_APP_IDS;
const originalKey = process.env.DEEPSEEK_API_KEY;

function makeSupabaseMock(user: unknown) {
  return {
    auth: {
      getUser: vi.fn(async () => ({ data: { user } })),
    },
  };
}

function post(body: unknown, appId = APP_ID) {
  return POST(
    new Request(`http://localhost/api/apps/${appId}/client-requests/polish`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ appId }) }
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.CLIENT_REQUEST_APP_IDS = APP_ID;
  process.env.DEEPSEEK_API_KEY = "test-key";
  vi.mocked(isAppEditor).mockResolvedValue(true);
  vi.mocked(createClient).mockResolvedValue(makeSupabaseMock({ id: "user-1" }) as never);
  vi.mocked(askDeepSeek).mockResolvedValue("  Shorter draft  ");
});

afterEach(() => {
  if (originalApps === undefined) delete process.env.CLIENT_REQUEST_APP_IDS;
  else process.env.CLIENT_REQUEST_APP_IDS = originalApps;
  if (originalKey === undefined) delete process.env.DEEPSEEK_API_KEY;
  else process.env.DEEPSEEK_API_KEY = originalKey;
});

describe("POST /api/apps/[appId]/client-requests/polish", () => {
  const validBody = { text: "Hello there Noah", mode: "casual", clientName: "Noah Rubin" };

  it("404s an app that is not switched on", async () => {
    const response = await post(validBody, "other-app");
    expect(response.status).toBe(404);
    expect(askDeepSeek).not.toHaveBeenCalled();
  });

  it("401s when signed out", async () => {
    vi.mocked(createClient).mockResolvedValue(makeSupabaseMock(null) as never);
    const response = await post(validBody);
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Sign in first" });
  });

  it("403s a non-editor without calling DeepSeek", async () => {
    vi.mocked(isAppEditor).mockResolvedValue(false);
    const response = await post(validBody);
    expect(response.status).toBe(403);
    expect(askDeepSeek).not.toHaveBeenCalled();
  });

  it("503s when the DeepSeek key is missing", async () => {
    delete process.env.DEEPSEEK_API_KEY;
    const response = await post(validBody);
    expect(response.status).toBe(503);
    expect(askDeepSeek).not.toHaveBeenCalled();
  });

  it("400s an empty draft or an unknown mode", async () => {
    const empty = await post({ text: "   ", mode: "casual" });
    expect(empty.status).toBe(400);
    expect(await empty.json()).toEqual({ error: "Write a message first." });
    const unknown = await post({ text: "Hi", mode: "longer" });
    expect(unknown.status).toBe(400);
    expect(askDeepSeek).not.toHaveBeenCalled();
  });

  it("returns the trimmed rewrite and asks DeepSeek with thinking off", async () => {
    const response = await post(validBody);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ text: "Shorter draft" });
    expect(askDeepSeek).toHaveBeenCalledTimes(1);
    const input = vi.mocked(askDeepSeek).mock.calls[0][0];
    expect(input.apiKey).toBe("test-key");
    expect(input.thinking).toBe(false);
    expect(input.turns).toEqual([{ role: "user", content: "Hello there Noah" }]);
    expect(input.system).toContain("like a friendly text to Noah.");
  });

  it("502s without leaking the key when DeepSeek fails", async () => {
    vi.mocked(askDeepSeek).mockRejectedValue(new Error("DeepSeek answered 500."));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await post(validBody);
    expect(response.status).toBe(502);
    const text = await response.text();
    expect(text).not.toContain("test-key");
    expect(text).toContain("couldn't rewrite");
    spy.mockRestore();
  });
});
