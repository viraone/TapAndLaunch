import { describe, expect, it } from "vitest";
import { aiLogKind, toAiLogEntries, formatLogTime, isLogViewer } from "./ai-log-view";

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
