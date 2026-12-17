// The show clock's three writes (hosts only; the database trigger refuses anyone else and stamps the times).

import type { SupabaseClient } from "@supabase/supabase-js";
import type { LineupEntry } from "@/lib/openmic/selection";
import type { SetRecord, Spotlight } from "@/lib/openmic/spotlight";
import { anchorAfterUnskip } from "@/lib/openmic/show-clock";
import { CLOCK_DEADLINE_MS } from "@/lib/openmic/with-deadline";

/** START: this comic's clock begins now (the trigger stamps set_at and clears stopped_at). Returns an error message or null. */
export async function startClock(client: SupabaseClient, showDate: string, lineup: LineupEntry[], index: number): Promise<string | null> {
  const entry = lineup[index];
  if (!entry) return "Nobody to start.";
  const { error } = await client.from("lineup_spotlight").update({ show_date: showDate, position: index, name: entry.name, stopped_at: null }).eq("id", 1).abortSignal(AbortSignal.timeout(CLOCK_DEADLINE_MS));
  return error ? error.message : null;
}

/** STOP: the running clock ends now and the set is recorded (the trigger stamps stopped_at). */
export async function stopClock(client: SupabaseClient, spotlight: Spotlight): Promise<string | null> {
  if (spotlight.position === null) return "No clock is running.";
  const now = new Date().toISOString();
  const record: SetRecord = { position: spotlight.position, name: spotlight.name, started_at: spotlight.set_at, stopped_at: now };
  const { error } = await client.from("lineup_spotlight").update({ stopped_at: now, sets: [...(spotlight.sets ?? []), record] }).eq("id", 1).abortSignal(AbortSignal.timeout(CLOCK_DEADLINE_MS));
  return error ? error.message : null;
}

/** SKIP: the on-deck comic is a no-show; their (never started) set ends at once. */
export async function skipComic(client: SupabaseClient, spotlight: Spotlight | null, showDate: string, lineup: LineupEntry[], index: number): Promise<string | null> {
  const entry = lineup[index];
  if (!entry) return "Nobody to skip.";
  const now = new Date().toISOString();
  const record: SetRecord = { position: index, name: entry.name, started_at: now, stopped_at: now, skipped: true };
  const { error } = await client.from("lineup_spotlight").update({ show_date: showDate, position: index, name: entry.name, stopped_at: now, sets: [...(spotlight?.sets ?? []), record] }).eq("id", 1).abortSignal(AbortSignal.timeout(CLOCK_DEADLINE_MS));
  return error ? error.message : null;
}

/** UNSKIP: a no-show's skipped record is removed; if they were the anchor, the clock re-anchors to the last remaining done comic. */
export async function unskipComic(client: SupabaseClient, spotlight: Spotlight | null, showDate: string, lineup: LineupEntry[], name: string): Promise<string | null> {
  const { sets: remaining, anchor } = anchorAfterUnskip(spotlight?.sets, lineup, name);
  if (remaining.length === (spotlight?.sets?.length ?? 0)) return null;
  const payload: Record<string, unknown> = { show_date: showDate, sets: remaining };
  if (spotlight?.name === name) {
    if (anchor) {
      payload.position = anchor.position;
      payload.name = anchor.name;
      payload.stopped_at = new Date().toISOString();
    } else {
      payload.position = null;
      payload.name = "";
      payload.stopped_at = null;
    }
  }
  const { error } = await client.from("lineup_spotlight").update(payload).eq("id", 1).abortSignal(AbortSignal.timeout(CLOCK_DEADLINE_MS));
  return error ? error.message : null;
}

/** RESET: the show is over (or never happened); the row goes back to nobody with no sets. */
export async function resetClock(client: SupabaseClient, showDate: string): Promise<string | null> {
  const { error } = await client.from("lineup_spotlight").update({ show_date: showDate, position: null, name: "", stopped_at: null, sets: [] }).eq("id", 1).abortSignal(AbortSignal.timeout(CLOCK_DEADLINE_MS));
  return error ? error.message : null;
}
