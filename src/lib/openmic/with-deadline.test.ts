import { describe, expect, it, vi } from "vitest";
import { withDeadline } from "./with-deadline";

describe("withDeadline", () => {
  it("a promise that resolves 'ok' gives 'ok'", async () => {
    await expect(withDeadline(Promise.resolve("ok"), 1000, "fallback")).resolves.toBe("ok");
  });

  it("a promise that rejects gives the fallback", async () => {
    await expect(withDeadline(Promise.reject(new Error("boom")), 1000, "fallback")).resolves.toBe("fallback");
  });

  it("a promise that never settles gives the fallback after ms", async () => {
    vi.useFakeTimers();
    try {
      const ms = 5000;
      const p = withDeadline(new Promise<string>(() => {}), ms, "fallback");
      await vi.advanceTimersByTimeAsync(ms);
      await expect(p).resolves.toBe("fallback");
    } finally {
      vi.useRealTimers();
    }
  });
});
