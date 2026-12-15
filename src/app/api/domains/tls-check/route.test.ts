import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ selfHosted: true, allowed: true, asked: [] as (string | null)[] }));
vi.mock("@/lib/domains/selfhost", () => ({ isSelfHosted: () => state.selfHosted }));
vi.mock("@/lib/domains/tls", () => ({ isCertificateAllowed: async (host: string | null) => { state.asked.push(host); return state.allowed; } }));
import { GET } from "./route";

const ask = (host: string, query = "?domain=brand.com") => GET(new Request(`http://127.0.0.1:3000/api/domains/tls-check${query}`, { headers: { host } }));

beforeEach(() => {
  state.selfHosted = true;
  state.allowed = true;
  state.asked = [];
});

describe("GET /api/domains/tls-check", () => {
  it("200s for a local host and passes the domain through", async () => {
    const response = await ask("127.0.0.1:3000");

    expect(response.status).toBe(200);
    expect(state.asked).toEqual(["brand.com"]);
  });

  it("200s for localhost", async () => {
    const response = await ask("localhost:3000");

    expect(response.status).toBe(200);
  });

  it("404s when the certificate is not allowed", async () => {
    state.allowed = false;

    const response = await ask("127.0.0.1:3000");

    expect(response.status).toBe(404);
  });

  it("refuses a public host without a lookup", async () => {
    const response = await ask("tapandlaunch.com");

    expect(response.status).toBe(404);
    expect(state.asked).toEqual([]);
  });

  it("refuses when not self-hosted", async () => {
    state.selfHosted = false;

    const response = await ask("127.0.0.1:3000");

    expect(response.status).toBe(404);
    expect(state.asked).toEqual([]);
  });

  it("passes a null domain through", async () => {
    const response = await ask("127.0.0.1:3000", "");

    expect(response.status).toBe(200);
    expect(state.asked).toEqual([null]);
  });
});
