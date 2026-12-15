import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { isSelfHosted, pointsHere, selfHostStatus } from "./selfhost";

const IP = "203.0.113.7";
const CNAME = "sites.example.test";

beforeEach(() => {
  process.env.SELF_HOSTED_IPV4 = IP;
  process.env.SELF_HOSTED_CNAME = CNAME;
});

afterEach(() => {
  delete process.env.SELF_HOSTED_IPV4;
  delete process.env.SELF_HOSTED_CNAME;
});

const dns = (table: Record<string, string[]>) => vi.fn(async (host: string) => table[host] ?? []);

describe("isSelfHosted", () => {
  it("is true with both set, false when either is missing", () => {
    expect(isSelfHosted()).toBe(true);
    delete process.env.SELF_HOSTED_CNAME;
    expect(isSelfHosted()).toBe(false);
    process.env.SELF_HOSTED_CNAME = CNAME;
    delete process.env.SELF_HOSTED_IPV4;
    expect(isSelfHosted()).toBe(false);
  });
});

describe("pointsHere", () => {
  it("is true when the domain resolves to our address", async () => {
    expect(await pointsHere("brand.com", dns({ "brand.com": [IP] }))).toBe(true);
  });
  it("is false for no answer, another address, a mixed answer, or a failing lookup", async () => {
    expect(await pointsHere("brand.com", dns({}))).toBe(false);
    expect(await pointsHere("brand.com", dns({ "brand.com": ["198.51.100.1"] }))).toBe(false);
    expect(await pointsHere("brand.com", dns({ "brand.com": [IP, "198.51.100.1"] }))).toBe(false);
    expect(await pointsHere("brand.com", vi.fn(async () => { throw new Error("timeout"); }))).toBe(false);
  });
});

describe("selfHostStatus", () => {
  it("is verified with nothing missing when both spellings point here", async () => {
    expect(await selfHostStatus("brand.com", {}, dns({ "brand.com": [IP], "www.brand.com": [IP] }))).toEqual({ verified: true, verification: [] });
  });
  it("asks for both records when nothing points here", async () => {
    expect(await selfHostStatus("brand.com", {}, dns({}))).toEqual({
      verified: false,
      verification: [
        { type: "A", domain: "@", value: IP, reason: "Points your domain at TapAndLaunch" },
        { type: "CNAME", domain: "www", value: CNAME, reason: "Sends www.brand.com to brand.com" },
      ],
    });
  });
  it("asks only for the www record when the root already points here", async () => {
    const result = await selfHostStatus("brand.com", {}, dns({ "brand.com": [IP] }));
    expect(result.verified).toBe(true);
    expect(result.verification).toEqual([{ type: "CNAME", domain: "www", value: CNAME, reason: "Sends www.brand.com to brand.com" }]);
  });
  it("skips the companion lookup when companion is false", async () => {
    const lookup = dns({});
    expect(await selfHostStatus("brand.com", { companion: false }, lookup)).toEqual({
      verified: false,
      verification: [{ type: "A", domain: "@", value: IP, reason: "Points your domain at TapAndLaunch" }],
    });
    expect(lookup).toHaveBeenCalledTimes(1);
  });
  it("asks for a CNAME for a plain subdomain", async () => {
    expect(await selfHostStatus("app.brand.com", {}, dns({}))).toEqual({
      verified: false,
      verification: [{ type: "CNAME", domain: "app", value: CNAME, reason: "Points your domain at TapAndLaunch" }],
    });
  });
  it("asks for the root A record when the customer connected www", async () => {
    const result = await selfHostStatus("www.brand.com", {}, dns({ "www.brand.com": [IP] }));
    expect(result.verified).toBe(true);
    expect(result.verification).toEqual([{ type: "A", domain: "@", value: IP, reason: "Sends brand.com to www.brand.com" }]);
  });
});
