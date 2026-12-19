import { afterEach, describe, expect, it } from "vitest";
import { isClientFlyerApp } from "./config";

const originalFlyer = process.env.CLIENT_FLYER_APP_IDS;
const originalRequests = process.env.CLIENT_REQUEST_APP_IDS;

afterEach(() => {
  process.env.CLIENT_FLYER_APP_IDS = originalFlyer;
  process.env.CLIENT_REQUEST_APP_IDS = originalRequests;
});

describe("isClientFlyerApp", () => {
  it("returns false when CLIENT_FLYER_APP_IDS is unset or blank", () => {
    delete process.env.CLIENT_FLYER_APP_IDS;
    process.env.CLIENT_REQUEST_APP_IDS = "app1";
    expect(isClientFlyerApp("app1")).toBe(false);

    process.env.CLIENT_FLYER_APP_IDS = "";
    expect(isClientFlyerApp("app1")).toBe(false);
  });

  it("returns false when app is in CLIENT_FLYER_APP_IDS but not in CLIENT_REQUEST_APP_IDS", () => {
    process.env.CLIENT_FLYER_APP_IDS = "app1";
    process.env.CLIENT_REQUEST_APP_IDS = "app2";
    expect(isClientFlyerApp("app1")).toBe(false);
  });

  it("returns false when app is in CLIENT_REQUEST_APP_IDS but not in CLIENT_FLYER_APP_IDS", () => {
    process.env.CLIENT_FLYER_APP_IDS = "app2";
    process.env.CLIENT_REQUEST_APP_IDS = "app1";
    expect(isClientFlyerApp("app1")).toBe(false);
  });

  it("returns true when app is in both (comma-separated with spaces)", () => {
    process.env.CLIENT_FLYER_APP_IDS = "app1, app2";
    process.env.CLIENT_REQUEST_APP_IDS = "app2, app1";
    expect(isClientFlyerApp("app1")).toBe(true);
    expect(isClientFlyerApp("app2")).toBe(true);
  });

  it("returns false for empty appId", () => {
    process.env.CLIENT_FLYER_APP_IDS = "app1";
    process.env.CLIENT_REQUEST_APP_IDS = "app1";
    expect(isClientFlyerApp("")).toBe(false);
  });
});
