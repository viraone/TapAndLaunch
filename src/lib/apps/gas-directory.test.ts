import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { appsWithGasDirectory } from "./gas-directory";

type Row = Record<string, unknown>;

interface Filter {
  column: string;
  value: unknown;
}

interface InFilter {
  column: string;
  values: unknown[];
}

function matches(row: Row, equals: Filter[], ins: InFilter[]) {
  return equals.every((f) => row[f.column] === f.value) && ins.every((f) => f.values.includes(row[f.column]));
}

/** A stand-in for Supabase: `from(...).select(...).eq(...).in(...).limit(...)` answers from fixed rows. */
function fakeClient(tables: Record<string, Row[]>, tablesQueried: string[]) {
  const client = {
    from: (table: string) => {
      tablesQueried.push(table);
      const rows = tables[table] ?? [];
      const equals: Filter[] = [];
      const ins: InFilter[] = [];
      const chain: Record<string, unknown> = {};
      chain.select = () => chain;
      chain.limit = () => chain;
      chain.eq = (column: string, value: unknown) => {
        equals.push({ column, value });
        return chain;
      };
      chain.in = (column: string, values: unknown[]) => {
        ins.push({ column, values });
        return chain;
      };
      chain.then = (
        resolve: (value: { data: Row[] }) => unknown,
        reject?: (reason: unknown) => unknown,
      ) => Promise.resolve({ data: rows.filter((row) => matches(row, equals, ins)) }).then(resolve, reject);
      return chain;
    },
  };
  return client as unknown as SupabaseClient<Database>;
}

describe("appsWithGasDirectory", () => {
  it("returns the apps that have a gas_directory block", async () => {
    const queried: string[] = [];
    const supabase = fakeClient(
      {
        pages: [
          { id: "page-gaspal", app_id: "gaspal" },
          { id: "page-stagetime", app_id: "stagetime" },
          { id: "page-other", app_id: "other" },
        ],
        blocks: [
          { page_id: "page-gaspal", type: "gas_directory" },
          { page_id: "page-stagetime", type: "hero" },
          { page_id: "page-other", type: "gas_directory" },
        ],
      },
      queried,
    );

    const result = await appsWithGasDirectory(supabase, ["gaspal", "stagetime"]);

    expect([...result]).toEqual(["gaspal"]);
    expect(queried).toEqual(["pages", "blocks"]);
  });

  it("makes no queries for no app ids", async () => {
    const queried: string[] = [];
    const supabase = fakeClient({}, queried);

    const result = await appsWithGasDirectory(supabase, []);

    expect(result.size).toBe(0);
    expect(queried).toEqual([]);
  });

  it("returns an empty set when the apps have no pages", async () => {
    const queried: string[] = [];
    const supabase = fakeClient(
      {
        pages: [],
        blocks: [{ page_id: "page-gaspal", type: "gas_directory" }],
      },
      queried,
    );

    const result = await appsWithGasDirectory(supabase, ["gaspal"]);

    expect(result.size).toBe(0);
    expect(queried).toEqual(["pages"]);
  });
});
