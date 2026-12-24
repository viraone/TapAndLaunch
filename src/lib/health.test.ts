import { beforeEach, describe, expect, it } from "vitest";
import { databaseAnswers, healthReport, resetHealthCache } from "./health";

describe("databaseAnswers", () => {
  beforeEach(() => resetHealthCache());

  it("resolves true when the ping resolves true", async () => {
    await expect(databaseAnswers(async () => true, 1000)).resolves.toBe(true);
  });

  it("resolves false when the ping resolves false", async () => {
    await expect(databaseAnswers(async () => false, 1000)).resolves.toBe(false);
  });

  it("resolves false when the ping throws", async () => {
    await expect(
      databaseAnswers(
        async () => {
          throw new Error("no");
        },
        1000,
      ),
    ).resolves.toBe(false);
  });

  it("reuses the cached answer inside the freshness window", async () => {
    await databaseAnswers(async () => true, 1000);
    let calls = 0;
    const ping2 = async () => {
      calls += 1;
      return false;
    };
    await expect(databaseAnswers(ping2, 1000 + 29_999)).resolves.toBe(true);
    expect(calls).toBe(0);
  });

  it("pings again once the freshness window has passed", async () => {
    await databaseAnswers(async () => true, 1000);
    let calls = 0;
    const ping2 = async () => {
      calls += 1;
      return false;
    };
    await expect(databaseAnswers(ping2, 1000 + 30_000)).resolves.toBe(false);
    expect(calls).toBe(1);
  });
});

describe("healthReport", () => {
  it("reports ok when the database is ok", () => {
    expect(healthReport(true, "abc")).toEqual({ ok: true, database: "ok", release: "abc" });
  });

  it("reports down when the database is down", () => {
    expect(healthReport(false, "abc")).toEqual({ ok: false, database: "down", release: "abc" });
  });
});
