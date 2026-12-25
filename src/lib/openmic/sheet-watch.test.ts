import { describe, expect, it } from "vitest";
import { parseSheetSnapshot, describeSheetChanges } from "./sheet-watch";

describe("parseSheetSnapshot", () => {
  it("parses header, start, row numbers, and skips blank-name lines", () => {
    const csv = [
      "NAME,SET,TIME,EMAIL,INSTAGRAM,SLOT TYPE,TIME SUBMITTED,START,7:00 PM",
      "Alice,My Set,2024-01-01,alice@test.com,alice_ig,Open,2024-01-01T10:00:00Z",
      ",,2024-01-02,,,",
      "Bob,His Set,2024-01-03,bob@test.com,bob_ig,Closed,2024-01-02T11:00:00Z",
    ].join("\n");

    const snap = parseSheetSnapshot(csv);
    expect(snap).not.toBeNull();
    expect(snap!.start).toBe("7:00 PM");
    expect(snap!.rows).toHaveLength(2);
    expect(snap!.rows[0]!.row).toBe(2);
    expect(snap!.rows[0]!.name).toBe("Alice");
    expect(snap!.rows[1]!.row).toBe(4);
    expect(snap!.rows[1]!.name).toBe("Bob");
  });

  it("returns null for HTML content", () => {
    expect(parseSheetSnapshot("<!DOCTYPE html><html></html>")).toBeNull();
  });
});

describe("describeSheetChanges", () => {
  it("returns empty array for identical snapshots", () => {
    const snap = { start: "7 PM", rows: [{ row: 2, name: "A", set: "S", email: "e", instagram: "i", slotType: "t", submitted: "s" }] };
    expect(describeSheetChanges(snap, snap)).toEqual([]);
  });

  it("reports only Added when a new row is inserted at the top", () => {
    const before = {
      start: "7 PM",
      rows: [
        { row: 2, name: "Alice", set: "S1", email: "a@x.com", instagram: "ai", slotType: "Open", submitted: "t1" },
        { row: 3, name: "Bob", set: "S2", email: "b@x.com", instagram: "bi", slotType: "Closed", submitted: "t2" },
      ],
    };
    const after = {
      start: "7 PM",
      rows: [
        { row: 2, name: "New", set: "S0", email: "n@x.com", instagram: "ni", slotType: "Open", submitted: "t0" },
        { row: 3, name: "Alice", set: "S1", email: "a@x.com", instagram: "ai", slotType: "Open", submitted: "t1" },
        { row: 4, name: "Bob", set: "S2", email: "b@x.com", instagram: "bi", slotType: "Closed", submitted: "t2" },
      ],
    };
    const result = describeSheetChanges(before, after);
    expect(result).toEqual(["Added New (row 2)"]);
  });

  it("reports only Removed when the middle of three rows is removed", () => {
    const before = {
      start: "7 PM",
      rows: [
        { row: 2, name: "Alice", set: "S1", email: "a@x.com", instagram: "ai", slotType: "Open", submitted: "t1" },
        { row: 3, name: "Bob", set: "S2", email: "b@x.com", instagram: "bi", slotType: "Closed", submitted: "t2" },
        { row: 4, name: "Carol", set: "S3", email: "c@x.com", instagram: "ci", slotType: "Open", submitted: "t3" },
      ],
    };
    const after = {
      start: "7 PM",
      rows: [
        { row: 2, name: "Alice", set: "S1", email: "a@x.com", instagram: "ai", slotType: "Open", submitted: "t1" },
        { row: 3, name: "Carol", set: "S3", email: "c@x.com", instagram: "ci", slotType: "Open", submitted: "t3" },
      ],
    };
    const result = describeSheetChanges(before, after);
    expect(result).toEqual(["Removed Bob (was row 3)"]);
  });

  it("reports one move when the last of four rows moves to the top", () => {
    const before = {
      start: "7 PM",
      rows: [
        { row: 2, name: "A", set: "S", email: "e", instagram: "i", slotType: "Open", submitted: "t" },
        { row: 3, name: "B", set: "S", email: "e", instagram: "i", slotType: "Open", submitted: "t" },
        { row: 4, name: "C", set: "S", email: "e", instagram: "i", slotType: "Open", submitted: "t" },
        { row: 5, name: "D", set: "S", email: "e", instagram: "i", slotType: "Open", submitted: "t" },
      ],
    };
    const after = {
      start: "7 PM",
      rows: [
        { row: 2, name: "D", set: "S", email: "e", instagram: "i", slotType: "Open", submitted: "t" },
        { row: 3, name: "A", set: "S", email: "e", instagram: "i", slotType: "Open", submitted: "t" },
        { row: 4, name: "B", set: "S", email: "e", instagram: "i", slotType: "Open", submitted: "t" },
        { row: 5, name: "C", set: "S", email: "e", instagram: "i", slotType: "Open", submitted: "t" },
      ],
    };
    const result = describeSheetChanges(before, after);
    expect(result).toEqual(["D moved from row 5 to row 2"]);
  });

  it("reports email and Instagram field changes in that order", () => {
    const before = {
      start: "7 PM",
      rows: [
        { row: 2, name: "Alice", set: "S", email: "old@x.com", instagram: "oldig", slotType: "Open", submitted: "t" },
      ],
    };
    const after = {
      start: "7 PM",
      rows: [
        { row: 2, name: "Alice", set: "S", email: "new@x.com", instagram: "newig", slotType: "Open", submitted: "t" },
      ],
    };
    const result = describeSheetChanges(before, after);
    expect(result).toEqual([
      "Alice (row 2): email changed from old@x.com to new@x.com",
      "Alice (row 2): Instagram changed from oldig to newig",
    ]);
  });

  it("reports only the rename line when a row is renamed in place", () => {
    const before = {
      start: "7 PM",
      rows: [
        { row: 2, name: "OldName", set: "S", email: "e", instagram: "i", slotType: "Open", submitted: "t" },
      ],
    };
    const after = {
      start: "7 PM",
      rows: [
        { row: 2, name: "NewName", set: "S", email: "e", instagram: "i", slotType: "Open", submitted: "t" },
      ],
    };
    const result = describeSheetChanges(before, after);
    expect(result).toEqual(["Row 2: name changed from OldName to NewName"]);
  });

  it("reports only the second row when two rows share a name and only the second changes", () => {
    const before = {
      start: "7 PM",
      rows: [
        { row: 2, name: "Cody", set: "Set A", email: "e", instagram: "i", slotType: "Open", submitted: "t" },
        { row: 3, name: "Cody", set: "Set B", email: "e", instagram: "i", slotType: "Open", submitted: "t" },
      ],
    };
    const after = {
      start: "7 PM",
      rows: [
        { row: 2, name: "Cody", set: "Set A", email: "e", instagram: "i", slotType: "Open", submitted: "t" },
        { row: 3, name: "Cody", set: "Set C", email: "e", instagram: "i", slotType: "Open", submitted: "t" },
      ],
    };
    const result = describeSheetChanges(before, after);
    expect(result).toEqual(["Cody (row 3): set changed from Set B to Set C"]);
  });

  it("truncates to 40 lines plus summary when there are 45 additions", () => {
    const before = { start: "7 PM", rows: [] };
    const after = {
      start: "7 PM",
      rows: Array.from({ length: 45 }, (_, i) => ({
        row: i + 2,
        name: `Person${i}`,
        set: "S",
        email: "e",
        instagram: "i",
        slotType: "Open",
        submitted: "t",
      })),
    };
    const result = describeSheetChanges(before, after);
    expect(result).toHaveLength(41);
    expect(result[40]).toBe("and 5 more changes");
  });
});
