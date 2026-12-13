import { afterEach, describe, expect, it, vi } from "vitest";
import { broadcastLineupRefresh } from "./lineup-refresh";

const originalWindow = globalThis.window;

afterEach(() => {
  if (originalWindow === undefined) delete (globalThis as { window?: unknown }).window;
  else (globalThis as { window?: unknown }).window = originalWindow;
});

describe("broadcastLineupRefresh", () => {
  it("dispatches one openmic-lineup-refresh event on window", () => {
    const dispatchEvent = vi.fn();
    (globalThis as { window?: unknown }).window = { dispatchEvent };

    broadcastLineupRefresh();

    expect(dispatchEvent).toHaveBeenCalledTimes(1);
    const event = dispatchEvent.mock.calls[0]?.[0] as Event;
    expect(event.type).toBe("openmic-lineup-refresh");
  });

  it("does not throw when window is undefined", () => {
    delete (globalThis as { window?: unknown }).window;
    expect(() => broadcastLineupRefresh()).not.toThrow();
  });
});
