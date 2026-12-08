import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { isClientChangesApp } from "./config";

const originalChange = process.env.CLIENT_CHANGE_APP_IDS;
const originalRequest = process.env.CLIENT_REQUEST_APP_IDS;

beforeEach(() => {
  delete process.env.CLIENT_CHANGE_APP_IDS;
  delete process.env.CLIENT_REQUEST_APP_IDS;
});

afterEach(() => {
  if (originalChange === undefined) delete process.env.CLIENT_CHANGE_APP_IDS;
  else process.env.CLIENT_CHANGE_APP_IDS = originalChange;
  if (originalRequest === undefined) delete process.env.CLIENT_REQUEST_APP_IDS;
  else process.env.CLIENT_REQUEST_APP_IDS = originalRequest;
});

describe("isClientChangesApp", () => {
  it("is false when the change list is unset but the chat list has the id", () => {
    process.env.CLIENT_REQUEST_APP_IDS = "app-1";
    expect(isClientChangesApp("app-1")).toBe(false);
  });

  it("is true when the id is in both lists", () => {
    process.env.CLIENT_CHANGE_APP_IDS = "app-1";
    process.env.CLIENT_REQUEST_APP_IDS = "app-1";
    expect(isClientChangesApp("app-1")).toBe(true);
  });

  it("is false when the id is only in the chat list", () => {
    process.env.CLIENT_REQUEST_APP_IDS = "app-1";
    process.env.CLIENT_CHANGE_APP_IDS = "app-2";
    expect(isClientChangesApp("app-1")).toBe(false);
  });

  it("is false when the id is only in the change list", () => {
    process.env.CLIENT_CHANGE_APP_IDS = "app-1";
    process.env.CLIENT_REQUEST_APP_IDS = "app-2";
    expect(isClientChangesApp("app-1")).toBe(false);
  });

  it("is false for a blank appId", () => {
    process.env.CLIENT_CHANGE_APP_IDS = "app-1";
    process.env.CLIENT_REQUEST_APP_IDS = "app-1";
    expect(isClientChangesApp("")).toBe(false);
  });
});
