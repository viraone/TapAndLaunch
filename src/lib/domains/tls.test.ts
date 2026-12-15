import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const db = vi.hoisted(() => ({ rows: [] as { id: string }[], error: null as { message: string } | null, asked: [] as string[][] }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    const query = {
      select: () => query,
      in: (_column: string, hosts: string[]) => {
        db.asked.push(hosts);
        return query;
      },
      is: () => query,
      limit: async () => ({ data: db.rows, error: db.error }),
    };
    return { from: () => query };
  },
}));
import { certificateHosts, isCertificateAllowed } from "./tls";

beforeEach(() => {
  process.env.NEXT_PUBLIC_ROOT_DOMAIN = "tapandlaunch.com";
  process.env.NEXT_PUBLIC_CODE_APPS_DOMAIN = "tapandlaunch.app";
  db.rows = [];
  db.error = null;
  db.asked = [];
});

afterEach(() => {
  delete process.env.NEXT_PUBLIC_ROOT_DOMAIN;
  delete process.env.NEXT_PUBLIC_CODE_APPS_DOMAIN;
});

describe("certificateHosts", () => {
  it("returns the host and its www/root twin", () => {
    expect(certificateHosts("brand.com")).toEqual(["brand.com", "www.brand.com"]);
    expect(certificateHosts("WWW.Brand.com.")).toEqual(["www.brand.com", "brand.com"]);
    expect(certificateHosts("app.brand.com")).toEqual(["app.brand.com"]);
  });

  it("returns [] for anything that cannot be a customer domain", () => {
    for (const host of [null, "", "localhost", "66.42.75.7", "brand.com:443", "bad_name.com", "tapandlaunch.com", "www.tapandlaunch.com", "myapp.tapandlaunch.com", "a.b.tapandlaunch.com", "myapp.tapandlaunch.app"]) {
      expect(certificateHosts(host)).toEqual([]);
    }
  });
});

describe("isCertificateAllowed", () => {
  it("is true when an app owns the host or its twin", async () => {
    db.rows = [{ id: "app1" }];

    await expect(isCertificateAllowed("www.brand.com")).resolves.toBe(true);
    expect(db.asked).toEqual([["www.brand.com", "brand.com"]]);
  });

  it("is false when no app owns it", async () => {
    db.rows = [];

    await expect(isCertificateAllowed("brand.com")).resolves.toBe(false);
  });

  it("is false on a database error", async () => {
    db.rows = [{ id: "app1" }];
    db.error = { message: "down" };

    await expect(isCertificateAllowed("brand.com")).resolves.toBe(false);
  });

  it("is false for our own domains without a database call", async () => {
    await expect(isCertificateAllowed("myapp.tapandlaunch.com")).resolves.toBe(false);
    expect(db.asked).toEqual([]);
  });
});
