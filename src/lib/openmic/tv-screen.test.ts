import { describe, it, expect } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { readTvBoard, setTvBoard, TV_SAVE_FAILED } from "./tv-screen";

/**
 * Builds a fake Supabase client whose `from` returns an object that chains
 * `.select().eq().maybeSingle()` (for reads) or `.update().eq().select().abortSignal()` (for writes).
 * `signals` collects every signal handed to `abortSignal`.
 */
function fakeClient(
  result: { data?: unknown; error?: unknown },
  signals: AbortSignal[] = [],
) {
  const chain = {
    select: () => chain,
    eq: () => chain,
    update: () => chain,
    maybeSingle: () => Promise.resolve(result),
    abortSignal: (signal: AbortSignal) => {
      signals.push(signal);
      return Promise.resolve(result);
    },
    then: (resolve: (v: unknown) => void) => resolve(result),
  };
  return { from: () => chain } as unknown as SupabaseClient;
}

describe("readTvBoard", () => {
  it("returns true when the row has board: true", async () => {
    const client = fakeClient({ data: { board: true } });
    expect(await readTvBoard(client)).toBe(true);
  });

  it("returns null when data is null", async () => {
    const client = fakeClient({ data: null });
    expect(await readTvBoard(client)).toBeNull();
  });

  it("returns null when there is an error", async () => {
    const client = fakeClient({ error: { message: "x" } });
    expect(await readTvBoard(client)).toBeNull();
  });
});

describe("setTvBoard", () => {
  it("returns null when the update changed a row", async () => {
    const client = fakeClient({ data: [{ board: true }] });
    expect(await setTvBoard(client, true)).toBeNull();
  });

  it("returns the host-only message when no row was changed", async () => {
    const client = fakeClient({ data: [] });
    expect(await setTvBoard(client, true)).toBe("Only the hosts can change the TV.");
  });

  it("returns the fixed message when the update failed", async () => {
    const client = fakeClient({ error: { message: "boom" } });
    expect(await setTvBoard(client, true)).toBe(TV_SAVE_FAILED);
  });

  it("passes an AbortSignal to abortSignal", async () => {
    const signals: AbortSignal[] = [];
    const client = fakeClient({ data: [{ board: true }] }, signals);
    await setTvBoard(client, true);
    expect(signals).toHaveLength(1);
    expect(signals[0]).toBeInstanceOf(AbortSignal);
  });
});
