import { describe, expect, it } from "vitest";
import { loginPath, safeNextPath, withNext } from "./next-path";

describe("safeNextPath", () => {
  it("keeps paths on this site", () => {
    expect(safeNextPath("/reset-password", "/onboarding")).toBe("/reset-password");
    expect(safeNextPath("/dashboard?x=1", "/onboarding")).toBe("/dashboard?x=1");
  });
  it("falls back for anything else", () => {
    for (const bad of [null, undefined, "", "https://evil.example", "//evil.example", "/\\evil.example", "reset", "/" + "a".repeat(300)]) {
      expect(safeNextPath(bad, "/onboarding")).toBe("/onboarding");
    }
  });
});

describe("withNext", () => {
  it("carries the path along, encoded, or leaves the address plain", () => {
    expect(withNext("/login", "/domains?q=a b")).toBe("/login?next=%2Fdomains%3Fq%3Da%20b");
    expect(withNext("/login", null)).toBe("/login");
  });
});

describe("loginPath", () => {
  it("sends a signed-out visitor back to the page they asked for", () => {
    expect(loginPath("/dashboard/apps/abc/requests")).toBe("/login?next=%2Fdashboard%2Fapps%2Fabc%2Frequests");
    expect(loginPath("/dashboard/apps/abc?tab=2")).toBe("/login?next=%2Fdashboard%2Fapps%2Fabc%3Ftab%3D2");
  });
  it("falls back to plain login for missing or unsafe paths", () => {
    expect(loginPath(null)).toBe("/login");
    expect(loginPath("")).toBe("/login");
    expect(loginPath("//evil.example")).toBe("/login");
    expect(loginPath("https://evil.example")).toBe("/login");
  });
});
