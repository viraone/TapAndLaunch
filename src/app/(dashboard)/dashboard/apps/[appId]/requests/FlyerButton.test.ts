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

  it("returns false when scanned, scannedAt set, no scanError, and isFlyer is false (messageDone false)", () => {
    expect(
      shouldShowFlyerJobRow(
        { status: "scanned", scannedAt: "2026-12-20T01:00:00Z", scanError: null, isFlyer: false },
        false
      )
    ).toBe(false);
  });

  it("returns false when scanned, scannedAt set, no scanError, and isFlyer is false (messageDone true)", () => {
    expect(
      shouldShowFlyerJobRow(
        { status: "scanned", scannedAt: "2026-12-20T01:00:00Z", scanError: null, isFlyer: false },
        true
      )
    ).toBe(false);
  });

  it("returns true when scanned, scannedAt set, no scanError, and isFlyer is true", () => {
    expect(
      shouldShowFlyerJobRow(
        { status: "scanned", scannedAt: "2026-12-20T01:00:00Z", scanError: null, isFlyer: true },
        false
      )
    ).toBe(true);
  });

  it("returns true when scanned but still being read (scannedAt null, scanError null, isFlyer null)", () => {
    expect(
      shouldShowFlyerJobRow(
        { status: "scanned", scannedAt: null, scanError: null, isFlyer: null },
        false
      )
    ).toBe(true);
  });

  it("returns true when scan failed (scanError set) even if isFlyer is false", () => {
    expect(
      shouldShowFlyerJobRow(
        { status: "scanned", scannedAt: "2026-12-20T01:00:00Z", scanError: "Couldn't read", isFlyer: false },
        false
      )
    ).toBe(true);
  });

  it("returns true for queued even when isFlyer is false", () => {
    expect(
      shouldShowFlyerJobRow(
        { status: "queued", scannedAt: null, scanError: null, isFlyer: false },
        false
      )
    ).toBe(true);
  });

  it("returns true for running even when isFlyer is false", () => {
    expect(
      shouldShowFlyerJobRow(
        { status: "running", scannedAt: null, scanError: null, isFlyer: false },
        false
      )
    ).toBe(true);
  });

  it("returns true for ready_for_audio even when isFlyer is false", () => {
    expect(
      shouldShowFlyerJobRow(
        { status: "ready_for_audio", scannedAt: null, scanError: null, isFlyer: false },
        false
      )
    ).toBe(true);
  });
});
