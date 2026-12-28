import { describe, it, expect } from "vitest";
import { shouldSendOnEnter } from "./send-on-enter";

describe("shouldSendOnEnter", () => {
  it("returns true when key is Enter, shiftKey is false, isComposing is false, and finePointer is true", () => {
    expect(
      shouldSendOnEnter({
        key: "Enter",
        shiftKey: false,
        isComposing: false,
        finePointer: true,
      })
    ).toBe(true);
  });

  it("returns false when key is not Enter", () => {
    expect(
      shouldSendOnEnter({
        key: "a",
        shiftKey: false,
        isComposing: false,
        finePointer: true,
      })
    ).toBe(false);
  });

  it("returns false when shiftKey is true", () => {
    expect(
      shouldSendOnEnter({
        key: "Enter",
        shiftKey: true,
        isComposing: false,
        finePointer: true,
      })
    ).toBe(false);
  });

  it("returns false when isComposing is true", () => {
    expect(
      shouldSendOnEnter({
        key: "Enter",
        shiftKey: false,
        isComposing: true,
        finePointer: true,
      })
    ).toBe(false);
  });

  it("returns false when finePointer is false", () => {
    expect(
      shouldSendOnEnter({
        key: "Enter",
        shiftKey: false,
        isComposing: false,
        finePointer: false,
      })
    ).toBe(false);
  });
});
