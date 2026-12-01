import { describe, it, expect } from "vitest";
import { contactsUrlFor, valuesFor, expectFor, submittedLabel, stepSet, callContacts, moveFor } from "./contacts-sheet";

describe("contactsUrlFor", () => {
  it("swaps the last segment", () => {
    expect(contactsUrlFor("https://example.com/functions/v1/lineup-feed")).toBe("https://example.com/functions/v1/contacts-sheet");
  });
  it("returns null for the wrong last segment", () => {
    expect(contactsUrlFor("https://example.com/functions/v1/other-feed")).toBeNull();
  });
  it("returns null for an invalid URL", () => {
    expect(contactsUrlFor("not a url")).toBeNull();
  });
});

describe("valuesFor", () => {
  it("returns the five fields of a row", () => {
    const row = { row: 1, time: "8:00", submitted: "", name: "A", set: "5", email: "a@example.com", instagram: "@a", slotType: "open" };
    expect(valuesFor(row)).toEqual({ name: "A", set: "5", email: "a@example.com", instagram: "@a", slotType: "open" });
  });
  it("returns five empty strings when no row", () => {
    expect(valuesFor()).toEqual({ name: "", set: "", email: "", instagram: "", slotType: "" });
  });
});

describe("expectFor", () => {
  it("has exactly name, set, email, instagram, slotType, submitted", () => {
    const row = { row: 1, time: "8:00", submitted: "2026-01-01T00:00:00Z", name: "A", set: "5", email: "a@example.com", instagram: "@a", slotType: "open" };
    const e = expectFor(row);
    expect(Object.keys(e).sort()).toEqual(["email", "instagram", "name", "set", "slotType", "submitted"]);
    expect(e.submitted).toBe("2026-01-01T00:00:00Z");
  });
});

describe("submittedLabel", () => {
  it("returns empty for empty", () => {
    expect(submittedLabel("")).toBe("");
  });
  it("returns the value unchanged when the date is invalid", () => {
    expect(submittedLabel("abc")).toBe("abc");
  });
});

describe("stepSet", () => {
  it("increments", () => {
    expect(stepSet("3", 1)).toBe("4");
  });
  it("decrements", () => {
    expect(stepSet("3", -1)).toBe("2");
  });
  it("returns null when decrementing below 1", () => {
    expect(stepSet("1", -1)).toBeNull();
  });
  it("returns null when incrementing above 60", () => {
    expect(stepSet("60", 1)).toBeNull();
  });
  it("empty string increments to 1", () => {
    expect(stepSet("", 1)).toBe("1");
  });
  it("empty string decrements to null", () => {
    expect(stepSet("", -1)).toBeNull();
  });
  it("non-numeric returns null", () => {
    expect(stepSet("abc", 1)).toBeNull();
  });
});

describe("callContacts", () => {
  it("sends the Bearer header and body, and returns rows on success", async () => {
    let captured: { url: string; init: { headers: Record<string, string>; body: string } } | null = null;
    const fetchImpl = (async (url: string | URL, init: RequestInit) => {
      captured = { url: String(url), init: init as { headers: Record<string, string>; body: string } };
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true, start: "8:00", rows: [{ row: 1, time: "8:00", submitted: "", name: "A", set: "5", email: "a@example.com", instagram: "@a", slotType: "open" }] }),
      };
    }) as unknown as typeof fetch;
    const result = await callContacts({ url: "https://example.com/functions/v1/contacts-sheet", token: "tok", body: { action: "list" }, fetchImpl });
    expect(captured!.init.headers.authorization).toBe("Bearer tok");
    expect(JSON.parse(captured!.init.body)).toEqual({ action: "list" });
    expect(result).toEqual({ ok: true, start: "8:00", rows: [{ row: 1, time: "8:00", submitted: "", name: "A", set: "5", email: "a@example.com", instagram: "@a", slotType: "open" }] });
  });

  it("returns status 409 with the server's error", async () => {
    const fetchImpl = (async () => ({
      ok: false,
      status: 409,
      json: async () => ({ ok: false, error: "Row changed" }),
    })) as unknown as typeof fetch;
    const result = await callContacts({ url: "https://example.com/functions/v1/contacts-sheet", token: "tok", body: { action: "list" }, fetchImpl });
    expect(result).toEqual({ ok: false, status: 409, error: "Row changed" });
  });

  it("returns Could not reach the sheet for a non-JSON 502", async () => {
    const fetchImpl = (async () => ({
      ok: false,
      status: 502,
      json: async () => {
        throw new Error("not json");
      },
    })) as unknown as typeof fetch;
    const result = await callContacts({ url: "https://example.com/functions/v1/contacts-sheet", token: "tok", body: { action: "list" }, fetchImpl });
    expect(result).toEqual({ ok: false, status: 502, error: "Could not reach the sheet" });
  });

  it("returns Could not reach the sheet for a thrown fetch", async () => {
    const fetchImpl = (async () => {
      throw new Error("boom");
    }) as unknown as typeof fetch;
    const result = await callContacts({ url: "https://example.com/functions/v1/contacts-sheet", token: "tok", body: { action: "list" }, fetchImpl });
    expect(result).toEqual({ ok: false, status: 0, error: "Could not reach the sheet" });
  });
});

describe("moveFor", () => {
  const mk = (row: number, name: string) => ({ row, time: "", submitted: "", name, set: "3", email: "", instagram: "", slotType: "" });
  const rows = [mk(2, "A"), mk(3, "B"), mk(5, "C")];
  it("builds a move request to the other row's number", () => {
    expect(moveFor(rows, 3, 5, 0)).toEqual({ action: "move", row: 3, expect: expectFor(rows[1]), to: 5 });
  });
  it("returns null for the same row or an unknown row", () => {
    expect(moveFor(rows, 3, 3, 0)).toBeNull();
    expect(moveFor(rows, 9, 3, 0)).toBeNull();
  });
  it("keeps pinned first rows in place", () => {
    expect(moveFor(rows, 3, 2, 1)).toBeNull();
    expect(moveFor(rows, 2, 5, 1)).toBeNull();
    expect(moveFor(rows, 5, 3, 1)).toEqual({ action: "move", row: 5, expect: expectFor(rows[2]), to: 3 });
  });
});
