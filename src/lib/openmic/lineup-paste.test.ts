import { describe, expect, it } from "vitest";
import { parseLineupPaste, planLineupPaste, type PastedEntry } from "./lineup-paste";

const e = (name: string, minutes: number | null = null): PastedEntry => ({ name, minutes });

describe("parseLineupPaste", () => {
  it("reads name, tab, minutes", () => {
    expect(parseLineupPaste("Noah Rubin\t5\nRyan\t3\nAhmed Guyo\t15")).toEqual([e("Noah Rubin", 5), e("Ryan", 3), e("Ahmed Guyo", 15)]);
  });

  it("reads names with no minutes", () => {
    expect(parseLineupPaste("Ryan\nDongyan\nQuincy")).toEqual([e("Ryan"), e("Dongyan"), e("Quincy")]);
  });

  it("reads numbered lines and minutes written with words", () => {
    expect(parseLineupPaste("1. Ryan 3 min\n2) Dongyan - 5\n3. Chloe B Brown")).toEqual([e("Ryan", 3), e("Dongyan", 5), e("Chloe B Brown")]);
  });

  it("reads rows copied from the sheet and ignores the extra columns", () => {
    expect(parseLineupPaste("Ryan\t3\t7:05 PM\tr@x.com\nDongyan\t3\t7:08 PM\td@x.com\nQuincy\t4\t7:11 PM\tq@x.com")).toEqual([e("Ryan", 3), e("Dongyan", 3), e("Quincy", 4)]);
  });

  it("skips a leading number column", () => {
    expect(parseLineupPaste("1\tRyan\t3\n2\tDongyan\t3\n3\tQuincy\t4")).toEqual([e("Ryan", 3), e("Dongyan", 3), e("Quincy", 4)]);
  });

  it("handles Windows line ends and blank lines", () => {
    expect(parseLineupPaste("Ryan\t3\r\n\r\nDongyan\t3\r\nQuincy\t3\r\n")).toEqual([e("Ryan", 3), e("Dongyan", 3), e("Quincy", 3)]);
  });

  it("is not a list with fewer than three lines", () => {
    expect(parseLineupPaste("Ryan\t3\nDongyan\t3")).toBeNull();
    expect(parseLineupPaste("move Ryan to the top")).toBeNull();
  });

  it("is not a list when minutes are out of range or a line is not a name", () => {
    expect(parseLineupPaste("Ryan\t0\nDongyan\t3\nQuincy\t3")).toBeNull();
    expect(parseLineupPaste("Ryan 99\nDongyan 3\nQuincy 3")).toBeNull();
    expect(parseLineupPaste("Ryan\n@handle\nQuincy")).toBeNull();
  });
});

describe("planLineupPaste", () => {
  const lineup = [
    { name: "Noah Rubin", set_length: "5 min" },
    { name: "Ryan", set_length: "3 min" },
    { name: "Dongyan", set_length: "3 min" },
    { name: "Quincy", set_length: "3 min" },
    { name: "Ahmed Guyo", set_length: "15 min" },
  ];

  it("changes nothing when the list matches", () => {
    const plan = planLineupPaste([e("Noah Rubin", 5), e("Ryan", 3), e("Dongyan", 3), e("Quincy", 3), e("Ahmed Guyo", 15)], lineup, true);
    expect(plan.changes).toBe(0);
    expect(plan.problems).toEqual([]);
    expect(plan.notInList).toEqual([]);
    expect(plan.rows.map((row) => row.name)).toEqual(["Noah Rubin", "Ryan", "Dongyan", "Quincy", "Ahmed Guyo"]);
    expect(plan.rows[0]).toEqual({ name: "Noah Rubin", minutes: 5, isNew: false, movedFrom: null, minutesFrom: null, fixed: true });
  });

  it("marks only the comic who moved", () => {
    const plan = planLineupPaste([e("Noah Rubin"), e("Ahmed Guyo"), e("Ryan"), e("Dongyan"), e("Quincy")], lineup, true);
    expect(plan.rows.map((row) => row.name)).toEqual(["Noah Rubin", "Ahmed Guyo", "Ryan", "Dongyan", "Quincy"]);
    expect(plan.rows.map((row) => row.movedFrom)).toEqual([null, 5, null, null, null]);
    expect(plan.changes).toBe(1);
    expect(plan.entries).toEqual([e("Noah Rubin"), e("Ahmed Guyo"), e("Ryan"), e("Dongyan"), e("Quincy")]);
  });

  it("marks a new set length and keeps the hosts' row first when the list leaves it out", () => {
    const plan = planLineupPaste([e("Ryan", 5), e("Dongyan"), e("Quincy"), e("Ahmed Guyo")], lineup, true);
    expect(plan.rows.map((row) => row.name)).toEqual(["Noah Rubin", "Ryan", "Dongyan", "Quincy", "Ahmed Guyo"]);
    expect(plan.rows[1]).toEqual({ name: "Ryan", minutes: 5, isNew: false, movedFrom: null, minutesFrom: 3, fixed: false });
    expect(plan.notInList).toEqual([]);
    expect(plan.changes).toBe(1);
  });

  it("adds a new comic and keeps a comic the list leaves out, at the end", () => {
    const plan = planLineupPaste([e("Ryan"), e("Sam Lee", 4), e("Dongyan"), e("Quincy")], lineup, true);
    expect(plan.rows.map((row) => row.name)).toEqual(["Noah Rubin", "Ryan", "Sam Lee", "Dongyan", "Quincy", "Ahmed Guyo"]);
    expect(plan.rows[2]).toEqual({ name: "Sam Lee", minutes: 4, isNew: true, movedFrom: null, minutesFrom: null, fixed: false });
    expect(plan.notInList).toEqual(["Ahmed Guyo"]);
    expect(plan.changes).toBe(1);
  });

  it("uses the comic's real name for a first name", () => {
    const plan = planLineupPaste([e("ahmed"), e("Ryan"), e("Dongyan"), e("Quincy")], lineup, true);
    expect(plan.entries[0]).toEqual(e("Ahmed Guyo"));
    expect(plan.problems).toEqual([]);
  });

  it("reports a name that fits two comics and a name listed twice", () => {
    const sams = [...lineup, { name: "Sam Bass", set_length: "3 min" }, { name: "Sam Song", set_length: "3 min" }];
    expect(planLineupPaste([e("Sam"), e("Ryan"), e("Quincy")], sams, true).problems).toEqual(["Sam matches more than one comic: Sam Bass, Sam Song. Use the full name."]);
    expect(planLineupPaste([e("Ryan"), e("ryan"), e("Quincy")], lineup, true).problems).toEqual(["Ryan is in your list twice."]);
  });

  it("lets the first comic change when there is no hosts' row", () => {
    const plan = planLineupPaste([e("Ryan"), e("Noah Rubin"), e("Dongyan"), e("Quincy"), e("Ahmed Guyo")], lineup, false);
    expect(plan.rows[0]!.name).toBe("Ryan");
    expect(plan.rows[0]!.fixed).toBe(false);
    expect(plan.changes).toBe(1);
  });
});
