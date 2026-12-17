import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { resetClock, skipComic, startClock, stopClock, unskipComic } from "./show-clock-actions";

function fakeClient(abortSignal: ReturnType<typeof vi.fn>) {
  return {
    from: () => ({
      update: () => ({
        eq: () => ({ abortSignal }),
      }),
    }),
  } as unknown as SupabaseClient;
}

function fakeClientCapturingUpdate(abortSignal: ReturnType<typeof vi.fn>, update: ReturnType<typeof vi.fn>) {
  return {
    from: () => ({
      update,
      eq: () => ({ abortSignal }),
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

describe("skipComic", () => {
  it("updates id 1 with position = index, name = that comic's name, stopped_at set, and sets = earlier sets plus one record with skipped: true, started_at equal to stopped_at", async () => {
    const abortSignal = vi.fn<(signal: AbortSignal) => Promise<{ error: { message: string } | null }>>(async () => ({ error: null }));
    const update = vi.fn<(payload: Record<string, unknown>) => { eq: () => { abortSignal: typeof abortSignal } }>(() => ({ eq: () => ({ abortSignal }) }));
    const client = fakeClientCapturingUpdate(abortSignal, update);
    const earlier = { position: 0, name: "A", started_at: "2026-12-12T03:00:00Z", stopped_at: "2026-12-12T03:03:00Z" };
    const spotlight = { show_date: "2026-12-11", position: 1, name: "B", set_at: "2026-12-12T03:00:00Z", set_by: "T", stopped_at: null, sets: [earlier] };
    const lineup = [{ name: "A", set_length: "3 min", start_time: "7:00 PM" }, { name: "B", set_length: "3 min", start_time: "7:03 PM" }];
    const result = await skipComic(client, spotlight, "2026-12-11", lineup, 1);
    expect(result).toBeNull();
    expect(update).toHaveBeenCalledTimes(1);
    const payload = update.mock.calls[0][0];
    expect(payload.position).toBe(1);
    expect(payload.name).toBe("B");
    expect(typeof payload.stopped_at).toBe("string");
    const sets = payload.sets as Array<Record<string, unknown>>;
    expect(sets.length).toBe(2);
    expect(sets[0]).toEqual(earlier);
    expect(sets[1].skipped).toBe(true);
    expect(sets[1].started_at).toBe(sets[1].stopped_at);
    expect(sets[1].position).toBe(1);
    expect(sets[1].name).toBe("B");
  });

  it("keeps earlier sets in order", async () => {
    const abortSignal = vi.fn<(signal: AbortSignal) => Promise<{ error: { message: string } | null }>>(async () => ({ error: null }));
    const update = vi.fn<(payload: Record<string, unknown>) => { eq: () => { abortSignal: typeof abortSignal } }>(() => ({ eq: () => ({ abortSignal }) }));
    const client = fakeClientCapturingUpdate(abortSignal, update);
    const first = { position: 0, name: "A", started_at: "2026-12-12T03:00:00Z", stopped_at: "2026-12-12T03:03:00Z" };
    const second = { position: 1, name: "B", started_at: "2026-12-12T03:03:00Z", stopped_at: "2026-12-12T03:06:00Z" };
    const spotlight = { show_date: "2026-12-11", position: 2, name: "C", set_at: "2026-12-12T03:00:00Z", set_by: "T", stopped_at: null, sets: [first, second] };
    const lineup = [
      { name: "A", set_length: "3 min", start_time: "7:00 PM" },
      { name: "B", set_length: "3 min", start_time: "7:03 PM" },
      { name: "C", set_length: "3 min", start_time: "7:06 PM" },
    ];
    await skipComic(client, spotlight, "2026-12-11", lineup, 2);
    const sets = update.mock.calls[0][0].sets as Array<Record<string, unknown>>;
    expect(sets.length).toBe(3);
    expect(sets[0]).toEqual(first);
    expect(sets[1]).toEqual(second);
    expect(sets[2].skipped).toBe(true);
  });

  it("spotlight null gives sets with just the one record", async () => {
    const abortSignal = vi.fn<(signal: AbortSignal) => Promise<{ error: { message: string } | null }>>(async () => ({ error: null }));
    const update = vi.fn<(payload: Record<string, unknown>) => { eq: () => { abortSignal: typeof abortSignal } }>(() => ({ eq: () => ({ abortSignal }) }));
    const client = fakeClientCapturingUpdate(abortSignal, update);
    const lineup = [{ name: "A", set_length: "3 min", start_time: "7:00 PM" }];
    await skipComic(client, null, "2026-12-11", lineup, 0);
    const sets = update.mock.calls[0][0].sets as Array<Record<string, unknown>>;
    expect(sets.length).toBe(1);
    expect(sets[0].skipped).toBe(true);
    expect(sets[0].name).toBe("A");
    expect(sets[0].position).toBe(0);
  });

  it("an index outside the lineup returns 'Nobody to skip.' and makes no update", async () => {
    const abortSignal = vi.fn<(signal: AbortSignal) => Promise<{ error: { message: string } | null }>>(async () => ({ error: null }));
    const update = vi.fn<(payload: Record<string, unknown>) => { eq: () => { abortSignal: typeof abortSignal } }>(() => ({ eq: () => ({ abortSignal }) }));
    const client = fakeClientCapturingUpdate(abortSignal, update);
    const lineup = [{ name: "A", set_length: "3 min", start_time: "7:00 PM" }];
    const result = await skipComic(client, null, "2026-12-11", lineup, 5);
    expect(result).toBe("Nobody to skip.");
    expect(update).not.toHaveBeenCalled();
  });

  it("a client error message is returned as is", async () => {
    const abortSignal = vi.fn<(signal: AbortSignal) => Promise<{ error: { message: string } | null }>>(async () => ({ error: { message: "boom" } }));
    const update = vi.fn<(payload: Record<string, unknown>) => { eq: () => { abortSignal: typeof abortSignal } }>(() => ({ eq: () => ({ abortSignal }) }));
    const client = fakeClientCapturingUpdate(abortSignal, update);
    const lineup = [{ name: "A", set_length: "3 min", start_time: "7:00 PM" }];
    const result = await skipComic(client, null, "2026-12-11", lineup, 0);
    expect(result).toBe("boom");
  });
});

describe("unskipComic", () => {
  it("returns null and makes no update when nothing was skipped under that name", async () => {
    const abortSignal = vi.fn<(signal: AbortSignal) => Promise<{ error: { message: string } | null }>>(async () => ({ error: null }));
    const update = vi.fn<(payload: Record<string, unknown>) => { eq: () => { abortSignal: typeof abortSignal } }>(() => ({ eq: () => ({ abortSignal }) }));
    const client = fakeClientCapturingUpdate(abortSignal, update);
    const spotlight = { show_date: "2026-12-11", position: 0, name: "A", set_at: "2026-12-12T03:00:00Z", set_by: "T", stopped_at: null, sets: [] };
    const lineup = [{ name: "A", set_length: "3 min", start_time: "7:00 PM" }];
    const result = await unskipComic(client, spotlight, "2026-12-11", lineup, "B");
    expect(result).toBeNull();
    expect(update).not.toHaveBeenCalled();
  });

  it("when the skipped comic is the anchor and an earlier comic was done, updates sets without the skip, position to that comic's index, name to that comic's name, and stopped_at to a string", async () => {
    const abortSignal = vi.fn<(signal: AbortSignal) => Promise<{ error: { message: string } | null }>>(async () => ({ error: null }));
    const update = vi.fn<(payload: Record<string, unknown>) => { eq: () => { abortSignal: typeof abortSignal } }>(() => ({ eq: () => ({ abortSignal }) }));
    const client = fakeClientCapturingUpdate(abortSignal, update);
    const done = { position: 0, name: "A", started_at: "2026-12-12T03:00:00Z", stopped_at: "2026-12-12T03:03:00Z" };
    const skipped = { position: 1, name: "B", started_at: "2026-12-12T03:03:00Z", stopped_at: "2026-12-12T03:03:00Z", skipped: true };
    const spotlight = { show_date: "2026-12-11", position: 1, name: "B", set_at: "2026-12-12T03:03:00Z", set_by: "T", stopped_at: "2026-12-12T03:03:00Z", sets: [done, skipped] };
    const lineup = [
      { name: "A", set_length: "3 min", start_time: "7:00 PM" },
      { name: "B", set_length: "3 min", start_time: "7:03 PM" },
    ];
    const result = await unskipComic(client, spotlight, "2026-12-11", lineup, "B");
    expect(result).toBeNull();
    expect(update).toHaveBeenCalledTimes(1);
    const payload = update.mock.calls[0][0];
    expect(payload.sets).toEqual([done]);
    expect(payload.position).toBe(0);
    expect(payload.name).toBe("A");
    expect(typeof payload.stopped_at).toBe("string");
  });

  it("when the skipped comic is the anchor and nobody else is done, sets position null, name empty, stopped_at null, and sets empty", async () => {
    const abortSignal = vi.fn<(signal: AbortSignal) => Promise<{ error: { message: string } | null }>>(async () => ({ error: null }));
    const update = vi.fn<(payload: Record<string, unknown>) => { eq: () => { abortSignal: typeof abortSignal } }>(() => ({ eq: () => ({ abortSignal }) }));
    const client = fakeClientCapturingUpdate(abortSignal, update);
    const skipped = { position: 0, name: "A", started_at: "2026-12-12T03:00:00Z", stopped_at: "2026-12-12T03:00:00Z", skipped: true };
    const spotlight = { show_date: "2026-12-11", position: 0, name: "A", set_at: "2026-12-12T03:00:00Z", set_by: "T", stopped_at: "2026-12-12T03:00:00Z", sets: [skipped] };
    const lineup = [{ name: "A", set_length: "3 min", start_time: "7:00 PM" }];
    const result = await unskipComic(client, spotlight, "2026-12-11", lineup, "A");
    expect(result).toBeNull();
    expect(update).toHaveBeenCalledTimes(1);
    const payload = update.mock.calls[0][0];
    expect(payload.sets).toEqual([]);
    expect(payload.position).toBeNull();
    expect(payload.name).toBe("");
    expect(payload.stopped_at).toBeNull();
  });

  it("when the skipped comic is not the anchor, updates only show_date and sets", async () => {
    const abortSignal = vi.fn<(signal: AbortSignal) => Promise<{ error: { message: string } | null }>>(async () => ({ error: null }));
    const update = vi.fn<(payload: Record<string, unknown>) => { eq: () => { abortSignal: typeof abortSignal } }>(() => ({ eq: () => ({ abortSignal }) }));
    const client = fakeClientCapturingUpdate(abortSignal, update);
    const done = { position: 0, name: "A", started_at: "2026-12-12T03:00:00Z", stopped_at: "2026-12-12T03:03:00Z" };
    const skipped = { position: 1, name: "B", started_at: "2026-12-12T03:03:00Z", stopped_at: "2026-12-12T03:03:00Z", skipped: true };
    const spotlight = { show_date: "2026-12-11", position: 2, name: "C", set_at: "2026-12-12T03:06:00Z", set_by: "T", stopped_at: null, sets: [done, skipped] };
    const lineup = [
      { name: "A", set_length: "3 min", start_time: "7:00 PM" },
      { name: "B", set_length: "3 min", start_time: "7:03 PM" },
      { name: "C", set_length: "3 min", start_time: "7:06 PM" },
    ];
    const result = await unskipComic(client, spotlight, "2026-12-11", lineup, "B");
    expect(result).toBeNull();
    expect(update).toHaveBeenCalledTimes(1);
    const payload = update.mock.calls[0][0];
    expect(payload.show_date).toBe("2026-12-11");
    expect(payload.sets).toEqual([done]);
    expect(payload).not.toHaveProperty("position");
    expect(payload).not.toHaveProperty("name");
    expect(payload).not.toHaveProperty("stopped_at");
  });

  it("a client error message is returned as is", async () => {
    const abortSignal = vi.fn<(signal: AbortSignal) => Promise<{ error: { message: string } | null }>>(async () => ({ error: { message: "boom" } }));
    const update = vi.fn<(payload: Record<string, unknown>) => { eq: () => { abortSignal: typeof abortSignal } }>(() => ({ eq: () => ({ abortSignal }) }));
    const client = fakeClientCapturingUpdate(abortSignal, update);
    const skipped = { position: 0, name: "A", started_at: "2026-12-12T03:00:00Z", stopped_at: "2026-12-12T03:00:00Z", skipped: true };
    const spotlight = { show_date: "2026-12-11", position: 0, name: "A", set_at: "2026-12-12T03:00:00Z", set_by: "T", stopped_at: "2026-12-12T03:00:00Z", sets: [skipped] };
    const lineup = [{ name: "A", set_length: "3 min", start_time: "7:00 PM" }];
    const result = await unskipComic(client, spotlight, "2026-12-11", lineup, "A");
    expect(result).toBe("boom");
  });
});
