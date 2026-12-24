export type HealthReport = { ok: boolean; database: "ok" | "down"; release: string };

const FRESH_MS = 30_000;
let last: { at: number; ok: boolean } | null = null;

/** Whether the database answered. Asked at most once every 30 seconds, so an uptime checker (or anyone else) calling
 *  the health page over and over cannot load the database. A ping that throws counts as "did not answer". */
export async function databaseAnswers(ping: () => Promise<boolean>, now: number): Promise<boolean> {
  if (last && now - last.at < FRESH_MS) return last.ok;
  let ok: boolean;
  try {
    ok = await ping();
  } catch {
    ok = false;
  }
  last = { at: now, ok };
  return ok;
}

/** Forget the last answer (tests only). */
export function resetHealthCache(): void {
  last = null;
}

export function healthReport(databaseOk: boolean, release: string): HealthReport {
  return { ok: databaseOk, database: databaseOk ? "ok" : "down", release };
}
