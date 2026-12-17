import { afterEach, describe, expect, it, vi } from "vitest";
import { broadcastLineupRefresh, freshUrl, lineupChangedRecently, FRESH_WINDOW_MS } from "./lineup-refresh";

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

describe("freshUrl", () => {
  it("appends fresh=1 with a question mark when there is no query", () => {
    expect(freshUrl("https://x.test/functions/v1/lineup-feed")).toBe("https://x.test/functions/v1/lineup-feed?fresh=1");
  });

  it("appends fresh=1 with an ampersand when there is already a query", () => {
    expect(freshUrl("https://x.test/feed?a=1")).toBe("https://x.test/feed?a=1&fresh=1");
  });

  it("returns the url unchanged when it already contains fresh=1", () => {
    expect(freshUrl("https://x.test/feed?fresh=1")).toBe("https://x.test/feed?fresh=1");
  });
});

describe("lineupChangedRecently", () => {
  it("is false when nothing was stored", () => {
    const store = new Map<string, string>();
    const fake = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    (globalThis as { window?: unknown }).window = { dispatchEvent: vi.fn(), sessionStorage: fake };

    expect(lineupChangedRecently()).toBe(false);
  });

  it("is true at the real time after broadcastLineupRefresh", () => {
    const store = new Map<string, string>();
    const fake = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    (globalThis as { window?: unknown }).window = { dispatchEvent: vi.fn(), sessionStorage: fake };

    broadcastLineupRefresh();

    expect(lineupChangedRecently()).toBe(true);
  });

  it("is true just inside the window and false at its edge", () => {
    const store = new Map<string, string>();
    const fake = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    (globalThis as { window?: unknown }).window = { dispatchEvent: vi.fn(), sessionStorage: fake };

    broadcastLineupRefresh();
    const at = Number(fake.getItem("openmic-lineup-dirty-at"));

    expect(lineupChangedRecently(at + FRESH_WINDOW_MS - 1)).toBe(true);
    expect(lineupChangedRecently(at + FRESH_WINDOW_MS)).toBe(false);
  });

  it("is false (no throw) when getItem throws", () => {
    const fake = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => undefined,
    };
    (globalThis as { window?: unknown }).window = { dispatchEvent: vi.fn(), sessionStorage: fake };

    expect(() => lineupChangedRecently()).not.toThrow();
    expect(lineupChangedRecently()).toBe(false);
  });

  it("is false when window is undefined", () => {
    delete (globalThis as { window?: unknown }).window;
    expect(lineupChangedRecently()).toBe(false);
  });
});
