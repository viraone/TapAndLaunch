import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { resetClock, startClock, stopClock } from "./show-clock-actions";

function fakeClient(abortSignal: ReturnType<typeof vi.fn>) {
  return {
    from: () => ({
      update: () => ({
        eq: () => ({ abortSignal }),
      }),
    }),
  } as unknown as SupabaseClient;
}

describe("show-clock-actions", () => {
  it("startClock resolves null and abortSignal was called once with an AbortSignal", async () => {
    const abortSignal = vi.fn<(signal: AbortSignal) => Promise<{ error: { message: string } | null }>>(async () => ({ error: null }));
    const client = fakeClient(abortSignal);
    const result = await startClock(client, "2026-12-11", [{ name: "A", set_length: "3 min", start_time: "7:00 PM" }], 0);
    expect(result).toBeNull();
    expect(abortSignal).toHaveBeenCalledTimes(1);
    expect(abortSignal.mock.calls[0][0]).toBeInstanceOf(AbortSignal);
  });

  it("stopClock resolves null and abortSignal was called once with an AbortSignal", async () => {
    const abortSignal = vi.fn<(signal: AbortSignal) => Promise<{ error: { message: string } | null }>>(async () => ({ error: null }));
    const client = fakeClient(abortSignal);
    const spotlight = { show_date: "2026-12-11", position: 0, name: "A", set_at: "2026-12-12T03:00:00Z", set_by: "T", stopped_at: null, sets: [] };
    const result = await stopClock(client, spotlight);
    expect(result).toBeNull();
    expect(abortSignal).toHaveBeenCalledTimes(1);
    expect(abortSignal.mock.calls[0][0]).toBeInstanceOf(AbortSignal);
  });

  it("resetClock resolves null and abortSignal was called once with an AbortSignal", async () => {
    const abortSignal = vi.fn<(signal: AbortSignal) => Promise<{ error: { message: string } | null }>>(async () => ({ error: null }));
    const client = fakeClient(abortSignal);
    const result = await resetClock(client, "2026-12-11");
    expect(result).toBeNull();
    expect(abortSignal).toHaveBeenCalledTimes(1);
    expect(abortSignal.mock.calls[0][0]).toBeInstanceOf(AbortSignal);
  });

  it("when abortSignal resolves { error: { message: 'aborted' } }, startClock resolves 'aborted'", async () => {
    const abortSignal = vi.fn<(signal: AbortSignal) => Promise<{ error: { message: string } | null }>>(async () => ({ error: { message: "aborted" } }));
    const client = fakeClient(abortSignal);
    const result = await startClock(client, "2026-12-11", [{ name: "A", set_length: "3 min", start_time: "7:00 PM" }], 0);
    expect(result).toBe("aborted");
  });
});
