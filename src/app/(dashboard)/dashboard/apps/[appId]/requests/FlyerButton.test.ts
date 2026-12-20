import { describe, expect, it } from "vitest";
import { shouldShowFlyerJobRow } from "./FlyerButton";

describe("shouldShowFlyerJobRow", () => {
  it("returns false when the job failed and the message is done", () => {
    expect(shouldShowFlyerJobRow({ status: "failed" }, true)).toBe(false);
  });

  it("returns true when the job failed but the message is not done (or re-opened)", () => {
    expect(shouldShowFlyerJobRow({ status: "failed" }, false)).toBe(true);
  });

  it("returns true for undefined even when the message is done", () => {
    expect(shouldShowFlyerJobRow(undefined, true)).toBe(true);
  });

  it("returns true for scanned even when the message is done", () => {
    expect(shouldShowFlyerJobRow({ status: "scanned" }, true)).toBe(true);
  });

  it("returns true for queued even when the message is done", () => {
    expect(shouldShowFlyerJobRow({ status: "queued" }, true)).toBe(true);
  });

  it("returns true for running even when the message is done", () => {
    expect(shouldShowFlyerJobRow({ status: "running" }, true)).toBe(true);
  });

  it("returns true for ready_for_audio even when the message is done", () => {
    expect(shouldShowFlyerJobRow({ status: "ready_for_audio" }, true)).toBe(true);
  });
});
