"use client";

import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Which picture the venue TV shows: the lineup board (true) or the flyer and timer (false). Null = could not read. */
export async function readTvBoard(client: SupabaseClient): Promise<boolean | null> {
  const { data, error } = await client.from("tv_screen").select("board").eq("id", 1).maybeSingle();
  if (error || !data) return null;
  return data.board === true;
}

/** A save that has had no answer by now is given up, so the switch cannot stay disabled. */
export const TV_SAVE_DEADLINE_MS = 8000;
export const TV_SAVE_FAILED = "The TV didn't answer. Check your connection and tap again.";

/** Switch the TV (hosts only). Returns an error message, or null when it worked. */
export async function setTvBoard(client: SupabaseClient, board: boolean): Promise<string | null> {
  const { data, error } = await client
    .from("tv_screen")
    .update({ board })
    .eq("id", 1)
    .select("board")
    .abortSignal(AbortSignal.timeout(TV_SAVE_DEADLINE_MS));
  if (error) return TV_SAVE_FAILED;
  // The database refuses a non-host by changing no row, not with an error.
  return data && data.length > 0 ? null : "Only the hosts can change the TV.";
}

/** The TV's picture, kept current over realtime and re-read every 10 seconds in case the connection drops. */
export function useTvBoard(client: SupabaseClient | null): { board: boolean | null; setBoard: (board: boolean) => void } {
  const [board, setBoard] = useState<boolean | null>(null);
  const apply = useCallback((next: boolean) => setBoard(next), []);
  useEffect(() => {
    if (!client) return;
    let cancelled = false;
    const load = async () => {
      const value = await readTvBoard(client);
      // A failed read keeps what is on screen.
      if (!cancelled && value !== null) setBoard(value);
    };
    void load();
    const onResume = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onResume);
    const channel = client
      .channel("tv_screen")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "tv_screen" }, () => void load())
      .subscribe();
    const timer = setInterval(load, 10_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onResume);
      void client.removeChannel(channel);
    };
  }, [client]);
  return { board, setBoard: apply };
}
