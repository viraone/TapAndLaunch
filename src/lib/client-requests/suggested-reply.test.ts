import { describe, expect, it } from "vitest";
import { getLatestOwnerReplyAt, shouldShowSuggestedReply } from "./suggested-reply";

describe("getLatestOwnerReplyAt", () => {
  it("returns null for an empty list", () => {
    expect(getLatestOwnerReplyAt([])).toBeNull();
  });

  it("returns null for client-only messages", () => {
    const messages = [
      { from: "client" as const, at: "2024-01-01T00:00:00Z" },
      { from: "client" as const, at: "2024-01-02T00:00:00Z" },
    ];
    expect(getLatestOwnerReplyAt(messages)).toBeNull();
  });

  it("returns the timestamp for a single owner reply", () => {
    const at = "2024-01-01T00:00:00Z";
    const messages = [{ from: "owner" as const, at }];
    expect(getLatestOwnerReplyAt(messages)).toBe(Date.parse(at));
  });

  it("returns the newest timestamp for multiple owner replies out of order", () => {
    const messages = [
      { from: "owner" as const, at: "2024-01-03T00:00:00Z" },
      { from: "owner" as const, at: "2024-01-01T00:00:00Z" },
      { from: "owner" as const, at: "2024-01-02T00:00:00Z" },
    ];
    expect(getLatestOwnerReplyAt(messages)).toBe(Date.parse("2024-01-03T00:00:00Z"));
  });

  it("ignores owner messages with invalid at strings", () => {
    const messages = [
      { from: "owner" as const, at: "invalid-date" },
      { from: "owner" as const, at: "2024-01-01T00:00:00Z" },
    ];
    expect(getLatestOwnerReplyAt(messages)).toBe(Date.parse("2024-01-01T00:00:00Z"));
  });
});

describe("shouldShowSuggestedReply", () => {
  it("returns false for an owner message with aiDraft", () => {
    const message = {
      from: "owner" as const,
      at: "2024-01-01T00:00:00Z",
      aiDraft: "some draft",
    };
    expect(shouldShowSuggestedReply(message, null)).toBe(false);
  });

  it("returns false for a client message with null aiDraft", () => {
    const message = {
      from: "client" as const,
      at: "2024-01-01T00:00:00Z",
      aiDraft: null,
    };
    expect(shouldShowSuggestedReply(message, null)).toBe(false);
  });

  it("returns false for a client message with undefined aiDraft", () => {
    const message = {
      from: "client" as const,
      at: "2024-01-01T00:00:00Z",
      aiDraft: undefined,
    };
    expect(shouldShowSuggestedReply(message, null)).toBe(false);
  });

  it("returns false for a client message with empty string aiDraft", () => {
    const message = {
      from: "client" as const,
      at: "2024-01-01T00:00:00Z",
      aiDraft: "",
    };
    expect(shouldShowSuggestedReply(message, null)).toBe(false);
  });

  it("returns false for a client message with whitespace-only aiDraft", () => {
    const message = {
      from: "client" as const,
      at: "2024-01-01T00:00:00Z",
      aiDraft: "   ",
    };
    expect(shouldShowSuggestedReply(message, null)).toBe(false);
  });

  it("returns true for a client message with aiDraft and latestOwnerReplyAt === null", () => {
    const message = {
      from: "client" as const,
      at: "2024-01-01T00:00:00Z",
      aiDraft: "some draft",
    };
    expect(shouldShowSuggestedReply(message, null)).toBe(true);
  });

  it("returns true for a client message newer than latestOwnerReplyAt", () => {
    const message = {
      from: "client" as const,
      at: "2024-01-02T00:00:00Z",
      aiDraft: "some draft",
    };
    const latestOwnerReplyAt = Date.parse("2024-01-01T00:00:00Z");
    expect(shouldShowSuggestedReply(message, latestOwnerReplyAt)).toBe(true);
  });

  it("returns false for a client message older than latestOwnerReplyAt", () => {
    const message = {
      from: "client" as const,
      at: "2024-01-01T00:00:00Z",
      aiDraft: "some draft",
    };
    const latestOwnerReplyAt = Date.parse("2024-01-02T00:00:00Z");
    expect(shouldShowSuggestedReply(message, latestOwnerReplyAt)).toBe(false);
  });

  it("returns false for a client message with equal timestamp to latestOwnerReplyAt", () => {
    const at = "2024-01-01T00:00:00Z";
    const message = {
      from: "client" as const,
      at,
      aiDraft: "some draft",
    };
    const latestOwnerReplyAt = Date.parse(at);
    expect(shouldShowSuggestedReply(message, latestOwnerReplyAt)).toBe(false);
  });

  it("returns true for a client message with invalid at string and non-blank aiDraft", () => {
    const message = {
      from: "client" as const,
      at: "invalid-date",
      aiDraft: "some draft",
    };
    const latestOwnerReplyAt = Date.parse("2024-01-01T00:00:00Z");
    expect(shouldShowSuggestedReply(message, latestOwnerReplyAt)).toBe(true);
  });
});
