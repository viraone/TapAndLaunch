// The lineup spotlight: the comic the hosts have highlighted on the show-night board from the Remote tab.
// One row in the show's database (rickshaw-open-mic `lineup_spotlight`, slotted-killer migration
// 20261021000000): the show date, a position in the lineup and the name that was there when the host picked
// it. The board, the remote and each comic's phone follow it over realtime. The pure parts are here so they
// can be tested without a browser.

import { useCallback, useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { LineupEntry } from "@/lib/openmic/selection";

/** One finished set: who, where in the lineup, and the START and STOP moments. */
export type SetRecord = { position: number; name: string; started_at: string; stopped_at: string; skipped?: boolean };

export interface Spotlight {
  /** YYYY-MM-DD of the show it was set for, or null when it has never been set. */
  show_date: string | null;
  /** 0 = first in the lineup; null = nobody is highlighted. */
  position: number | null;
  /** The name at that position when the host picked it, so the highlight follows a comic if rows move. */
  name: string;
  set_at: string;
  set_by: string;
  /** When the hosts pressed STOP for this comic; null while their clock runs. (Column added 2026-11-08.) */
  stopped_at?: string | null;
  /** Every finished set this show, appended on STOP, so a row can show how the comic did. */
  sets?: SetRecord[];
  /** Minutes every comic gets tonight when the hosts dictate one on the Timer tab; null = use the sheet's lengths. Only counts when set_minutes_for is the show date. */
  set_minutes?: number | null;
  set_minutes_for?: string | null;
  /** Single comics' lengths the hosts dictated tonight, by lower-cased name; only counts when `for` is the show date. */
  set_each?: { for: string; minutes: Record<string, number> } | null;
}

/** The hosts who may put a comic on deck by tapping the comic's row on the hosts' Home. */
export const TAP_ON_DECK_EMAILS: readonly string[] = ["vxayananh@gmail.com", "nickrcody@gmail.com", "dinodadcomedy@gmail.com"];

/** Whether a signed-in account may tap a lineup row to put that comic on deck. */
export function canTapOnDeck(email: string | null | undefined): boolean {
  if (!email) return false;
  const wanted = email.trim().toLowerCase();
  return !!wanted && TAP_ON_DECK_EMAILS.some((allowed) => allowed.trim().toLowerCase() === wanted);
}

/** The accounts that may restart the whole show (clear the clock and every finished set) at any time. */
export const SHOW_ADMIN_EMAILS: readonly string[] = ["vxayananh@gmail.com", "dinodadcomedy@gmail.com", "nickrcody@gmail.com"];

/** Whether a signed-in account is a show admin. */
export function isShowAdmin(email: string | null | undefined): boolean {
  if (!email) return false;
  const wanted = email.trim().toLowerCase();
  return !!wanted && SHOW_ADMIN_EMAILS.some((allowed) => allowed.trim().toLowerCase() === wanted);
}

/** The hosts who may see which comic is on deck highlighted on their Home lineup. */
export const ON_DECK_ROW_EMAILS: readonly string[] = ["vxayananh@gmail.com", "nickrcody@gmail.com", "dinodadcomedy@gmail.com"];

/** Whether a signed-in account may see the on-deck row highlighted on the hosts' Home. */
export function canSeeOnDeckRow(email: string | null | undefined): boolean {
  if (!email) return false;
  const wanted = email.trim().toLowerCase();
  return !!wanted && ON_DECK_ROW_EMAILS.some((allowed) => allowed.trim().toLowerCase() === wanted);
}

/** YYYY-MM-DD from a show date's parts. */
export function ymd(date: { year: number; month: number; day: number }): string {
  return `${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
}

/** Which row of the lineup the spotlight is on: the row at its position if the name still matches, else the
 * first row with that name (the host moved rows in the sheet), else -1. A spotlight for another show day, or
 * with nobody picked, is -1. */
export function spotlightIndex(spotlight: Spotlight | null, lineup: LineupEntry[], showDate: string): number {
  if (!spotlight || spotlight.position === null || spotlight.show_date !== showDate) return -1;
  const at = lineup[spotlight.position];
  if (at && at.name === spotlight.name) return spotlight.position;
  const byName = lineup.findIndex((e) => e.name === spotlight.name);
  if (byName !== -1) return byName;
  // The name is gone from the sheet but the position still exists: keep the position (a renamed row).
  return at && !spotlight.name ? spotlight.position : -1;
}

/** The spotlight, kept current over realtime (and re-read every half minute in case the connection drops). */
export function useSpotlight(client: SupabaseClient | null): { spotlight: Spotlight | null; failed: boolean; refresh: () => Promise<void> } {
  const [spotlight, setSpotlight] = useState<Spotlight | null>(null);
  const [failed, setFailed] = useState(false);
  const reload = useRef<() => Promise<void>>(async () => {});
  useEffect(() => {
    if (!client) return;
    let cancelled = false;
    let updates = 0; // realtime updates seen so far
    let started = 0; // reads begun so far
    let applied = 0; // number of the newest read that was applied
    const load = async () => {
      const mine = ++started;
      const before = updates;
      const { data, error } = await client.from("lineup_spotlight").select("show_date, position, name, set_at, set_by, stopped_at, sets, set_minutes, set_minutes_for, set_each").eq("id", 1).maybeSingle();
      if (cancelled) return;
      if (updates !== before) return; // a newer realtime update arrived while this was loading
      if (mine < applied) return; // a later read already answered
      applied = mine;
      if (error || !data) {
        setFailed(true);
        return;
      }
      setSpotlight(data as Spotlight);
      setFailed(false);
    };
    void load();
    reload.current = load;
    const onResume = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onResume);
    window.addEventListener("pageshow", onResume);
    window.addEventListener("online", onResume);
    const channel = client
      .channel("lineup_spotlight")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "lineup_spotlight" }, (payload) => {
        if (cancelled) return;
        updates += 1;
        setSpotlight(payload.new as Spotlight);
        setFailed(false);
      })
      .subscribe();
    const timer = setInterval(load, 30_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onResume);
      window.removeEventListener("pageshow", onResume);
      window.removeEventListener("online", onResume);
      void client.removeChannel(channel);
    };
  }, [client]);
  const refresh = useCallback(() => reload.current(), []);
  return { spotlight, failed, refresh };
}

/** Move the spotlight (hosts only; the database refuses anyone else). `index` -1 clears it. */
export async function setSpotlight(client: SupabaseClient, showDate: string, lineup: LineupEntry[], index: number): Promise<string | null> {
  const entry = index >= 0 ? lineup[index] : undefined;
  const moved = { show_date: showDate, position: entry ? index : null, name: entry?.name ?? "" };
  const { error } = await client
    .from("lineup_spotlight")
    .update({ ...moved, set_at: new Date().toISOString() })
    .eq("id", 1);
  if (!error) return null;
  // The anchor for the live start times rides along, but a column permission must never stop the Remote or the AI
  // tab moving the highlight: if writing set_at was the problem, move it once without, and the board falls back to
  // the sheet's times.
  const retry = await client.from("lineup_spotlight").update(moved).eq("id", 1);
  return retry.error ? retry.error.message : null;
}
