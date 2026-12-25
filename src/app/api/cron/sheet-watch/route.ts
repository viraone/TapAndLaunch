import { timingSafeEqual } from "node:crypto";
import { INSTAGRAM_SHEET_CSV_URL } from "@/lib/openmic/instagram-sheet";
import { describeSheetChanges, parseSheetSnapshot, type SheetSnapshot } from "@/lib/openmic/sheet-watch";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const APP_SLUG = "stagetimepnw";

type DbError = { message: string };

type AppsTable = {
  select: (columns: string) => {
    eq: (column: string, value: string) => {
      maybeSingle: () => Promise<{ data: { id: string } | null; error: DbError | null }>;
    };
  };
};

type SnapshotTable = {
  select: (columns: string) => {
    eq: (column: string, value: string) => {
      maybeSingle: () => Promise<{ data: { snapshot: SheetSnapshot } | null; error: DbError | null }>;
    };
  };
  upsert: (row: { app_id: string; snapshot: SheetSnapshot; updated_at: string }) => Promise<{ error: DbError | null }>;
};

type LogTable = {
  insert: (row: { app_id: string; changes: string[] }) => Promise<{ error: DbError | null }>;
};

type SheetWatchAdmin = {
  from(table: "apps"): AppsTable;
  from(table: "openmic_sheet_snapshot"): SnapshotTable;
  from(table: "openmic_sheet_log"): LogTable;
};

/** Constant-time check of the whole header, including the "Bearer " prefix. A different length never matches. */
function isAuthorized(authorization: string | null, secret: string): boolean {
  const given = Buffer.from(authorization ?? "", "utf8");
  const expected = Buffer.from(`Bearer ${secret}`, "utf8");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

function internalError(message: string): Response {
  console.error("sheet-watch: " + message);
  return Response.json({ error: "Internal error" }, { status: 500 });
}

function sheetNotReadable(): Response {
  return Response.json({ error: "Sheet not readable" }, { status: 502 });
}

/**
 * Watches the StageTime lineup Google Sheet. A change since the last saved reading is written to
 * openmic_sheet_log (shown in the DeepSeek tab's Log); responses and logs carry only counts.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return Response.json({ error: "Not configured" }, { status: 503 });
  }

  if (!isAuthorized(request.headers.get("authorization"), secret)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient() as unknown as SheetWatchAdmin;

  const appResult = await admin.from("apps").select("id").eq("slug", APP_SLUG).maybeSingle();
  if (appResult.error) {
    return internalError(appResult.error.message);
  }
  if (!appResult.data) {
    return Response.json({ ok: true, skipped: "no app" });
  }
  const appId = appResult.data.id;

  let snapshot: SheetSnapshot | null;
  try {
    const response = await fetch(INSTAGRAM_SHEET_CSV_URL, {
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      return sheetNotReadable();
    }
    snapshot = parseSheetSnapshot(await response.text());
  } catch {
    return sheetNotReadable();
  }
  if (!snapshot) {
    return sheetNotReadable();
  }

  const snapshotTable = admin.from("openmic_sheet_snapshot");
  const savedResult = await snapshotTable.select("snapshot").eq("app_id", appId).maybeSingle();
  if (savedResult.error) {
    return internalError(savedResult.error.message);
  }

  if (!savedResult.data) {
    const upsertResult = await snapshotTable.upsert({
      app_id: appId,
      snapshot,
      updated_at: new Date().toISOString(),
    });
    if (upsertResult.error) {
      return internalError(upsertResult.error.message);
    }
    return Response.json({ ok: true, first: true, changes: 0 });
  }

  const changes = describeSheetChanges(savedResult.data.snapshot, snapshot);
  if (changes.length > 0) {
    const insertResult = await admin.from("openmic_sheet_log").insert({ app_id: appId, changes });
    if (insertResult.error) {
      return internalError(insertResult.error.message);
    }
  }

  const upsertResult = await snapshotTable.upsert({
    app_id: appId,
    snapshot,
    updated_at: new Date().toISOString(),
  });
  if (upsertResult.error) {
    return internalError(upsertResult.error.message);
  }

  return Response.json({ ok: true, changes: changes.length });
}
