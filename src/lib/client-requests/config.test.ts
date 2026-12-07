import { describe, expect, it } from "vitest";
import { isClientRequestsApp } from "./config";

describe("isClientRequestsApp", () => {
  it("is off when the list is unset or blank", () => {
    expect(isClientRequestsApp("app-1", undefined)).toBe(false);
    expect(isClientRequestsApp("app-1", "")).toBe(false);
    expect(isClientRequestsApp("app-1", "   ")).toBe(false);
    expect(isClientRequestsApp("app-1", " , , ")).toBe(false);
  });

  it("matches an id in the comma separated list", () => {
    expect(isClientRequestsApp("app-1", "app-1")).toBe(true);
    expect(isClientRequestsApp("app-1", "app-0, app-1 ,app-2")).toBe(true);
  });

  it("does not match another id or a partial id", () => {
    expect(isClientRequestsApp("app-1", "app-10")).toBe(false);
    expect(isClientRequestsApp("app-1", "app-0,app-2")).toBe(false);
  });

  it("does not match when the app id is empty", () => {
    expect(isClientRequestsApp("", "app-0,app-1")).toBe(false);
  });
});
