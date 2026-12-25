import { describe, expect, it } from "vitest";
import { aiLogKind, toAiLogEntries, toSheetLogEntries, mergeLogEntries, formatLogTime, isLogViewer } from "./ai-log-view";
import type { SheetLogRecord, AiLogEntry } from "./ai-log-view";

describe("aiLogKind", () => {
  it("returns change for command with non-undo type", () => {
    expect(aiLogKind("command", { type: "move" })).toBe("change");
  });

  it("returns change for command with null command", () => {
    expect(aiLogKind("command", null)).toBe("change");
  });

  it("returns not-changed for command with undo type", () => {
    expect(aiLogKind("command", { type: "undo" })).toBe("not-changed");
  });

  it("returns not-changed for refused outcome", () => {
    expect(aiLogKind("refused", null)).toBe("not-changed");
  });

  it("returns failed for error outcome", () => {
    expect(aiLogKind("error", null)).toBe("failed");
  });

  it("returns question for other outcomes", () => {
    expect(aiLogKind("answered", null)).toBe("question");
  });
});

describe("toAiLogEntries", () => {
  it("maps rows to entries with name lookup and preserves order", () => {
    const rows = [
      {
        id: 1,
        created_at: "2026-01-01T00:00:00Z",
        host_email: "Ann@Example.com",
        message: "hello",
        reply: "hi",
        command: { type: "move" },
        outcome: "command",
      },
      {
        id: 2,
        created_at: "2026-01-02T00:00:00Z",
        host_email: "bo@example.com",
        message: "question",
        reply: "answer",
        command: null,
        outcome: "answered",
      },
    ];
    const names = { "ann@example.com": "Ann" };

    const entries = toAiLogEntries(rows, names);

    expect(entries).toHaveLength(2);
    expect(entries[0].id).toBe(1);
    expect(entries[0].at).toBe("2026-01-01T00:00:00Z");
    expect(entries[0].who).toBe("Ann");
    expect(entries[0].asked).toBe("hello");
    expect(entries[0].answer).toBe("hi");
    expect(entries[0].kind).toBe("change");

    expect(entries[1].id).toBe(2);
    expect(entries[1].at).toBe("2026-01-02T00:00:00Z");
    expect(entries[1].who).toBe("bo@example.com");
    expect(entries[1].asked).toBe("question");
    expect(entries[1].answer).toBe("answer");
    expect(entries[1].kind).toBe("question");
  });
});

describe("toSheetLogEntries", () => {
  it("joins string items with newline and uses negative id", () => {
    const rows: SheetLogRecord[] = [
      { id: 10, created_at: "2026-01-01T00:00:00Z", changes: ["Changed title", "Updated date"] },
    ];
    const entries = toSheetLogEntries(rows);
    expect(entries).toHaveLength(1);
    expect(entries[0].id).toBe(-10);
    expect(entries[0].at).toBe("2026-01-01T00:00:00Z");
    expect(entries[0].who).toBe("Google Sheet");
    expect(entries[0].asked).toBe("Changed title\nUpdated date");
    expect(entries[0].answer).toBe("");
    expect(entries[0].kind).toBe("sheet");
  });

  it("leaves out rows whose changes is not an array", () => {
    const rows: SheetLogRecord[] = [
      { id: 1, created_at: "2026-01-01T00:00:00Z", changes: "not an array" },
      { id: 2, created_at: "2026-01-02T00:00:00Z", changes: null },
    ];
    expect(toSheetLogEntries(rows)).toHaveLength(0);
  });

  it("leaves out rows whose changes array has no string items", () => {
    const rows: SheetLogRecord[] = [
      { id: 1, created_at: "2026-01-01T00:00:00Z", changes: [1, null, true] },
      { id: 2, created_at: "2026-01-02T00:00:00Z", changes: [] },
    ];
    expect(toSheetLogEntries(rows)).toHaveLength(0);
  });
});

describe("mergeLogEntries", () => {
  it("interleaves by time newest first and applies limit", () => {
    const a: AiLogEntry[] = [
      { id: 1, at: "2026-01-01T00:00:00Z", who: "A", asked: "a1", answer: "", kind: "question" },
      { id: 3, at: "2026-01-03T00:00:00Z", who: "A", asked: "a3", answer: "", kind: "question" },
    ];
    const b: AiLogEntry[] = [
      { id: -2, at: "2026-01-02T00:00:00Z", who: "Sheet", asked: "b2", answer: "", kind: "sheet" },
      { id: 4, at: "2026-01-04T00:00:00Z", who: "B", asked: "b4", answer: "", kind: "change" },
    ];
    const merged = mergeLogEntries(a, b, 3);
    expect(merged).toHaveLength(3);
    expect(merged[0].id).toBe(4);
    expect(merged[1].id).toBe(3);
    expect(merged[2].id).toBe(-2);
  });

  it("does not mutate input arrays", () => {
    const a: AiLogEntry[] = [
      { id: 1, at: "2026-01-01T00:00:00Z", who: "A", asked: "x", answer: "", kind: "question" },
    ];
    const b: AiLogEntry[] = [
      { id: 2, at: "2026-01-02T00:00:00Z", who: "B", asked: "y", answer: "", kind: "change" },
    ];
    mergeLogEntries(a, b, 10);
    expect(a).toHaveLength(1);
    expect(b).toHaveLength(1);
    expect(a[0].id).toBe(1);
    expect(b[0].id).toBe(2);
  });
});

describe("isLogViewer", () => {
  it("returns true for case-insensitive match with whitespace", () => {
    expect(isLogViewer("A@x.com", "a@x.com ")).toBe(true);
  });

  it("returns false for different emails", () => {
    expect(isLogViewer("b@x.com", "a@x.com")).toBe(false);
  });

  it("returns false for empty strings", () => {
    expect(isLogViewer("", "")).toBe(false);
  });

  it("returns false for undefined values", () => {
    expect(isLogViewer(undefined, undefined)).toBe(false);
  });

  it("returns false when owner is null", () => {
    expect(isLogViewer("a@x.com", null)).toBe(false);
  });
});

describe("formatLogTime", () => {
  it("formats a valid ISO string", () => {
    expect(formatLogTime("2026-12-25T07:52:00Z")).toMatch(/Thu, Dec 24(,| at) 11:52\sPM/);
  });

  it("returns empty string for invalid date", () => {
    expect(formatLogTime("nonsense")).toBe("");
  });
});
