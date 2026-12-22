import { describe, it, expect } from "vitest";
import {
  PolishReplySchema,
  buildPolishSystemPrompt,
  computeScheduleOptions,
  formatScheduledTime,
  resolveScheduleChoice,
} from "./reply-polish";
import { CLIENT_REPLY_MAX_BODY } from "./config";

describe("PolishReplySchema", () => {
  it("accepts valid input", () => {
    const result = PolishReplySchema.safeParse({
      text: "Hello",
      mode: "shorter",
    });
    expect(result.success).toBe(true);
  });

  it("rejects empty text", () => {
    const result = PolishReplySchema.safeParse({
      text: "",
      mode: "shorter",
    });
    expect(result.success).toBe(false);
  });

  it("rejects invalid mode", () => {
    const result = PolishReplySchema.safeParse({
      text: "Hello",
      mode: "invalid",
    });
    expect(result.success).toBe(false);
  });

  it("rejects text over max length", () => {
    const longText = "a".repeat(CLIENT_REPLY_MAX_BODY + 1);
    const result = PolishReplySchema.safeParse({
      text: longText,
      mode: "shorter",
    });
    expect(result.success).toBe(false);
  });
});

describe("buildPolishSystemPrompt", () => {
  it("includes shorter instruction", () => {
    const prompt = buildPolishSystemPrompt("shorter");
    expect(prompt).toContain("Trim fluff");
    expect(prompt).toContain("noticeably shorter");
    expect(prompt).toContain("Preserve exact URLs");
    expect(prompt).toContain("[bracket] placeholders");
  });

  it("includes casual instruction with client name", () => {
    const prompt = buildPolishSystemPrompt("casual", "Alice");
    expect(prompt).toContain("warmer, relaxed, and conversational");
    expect(prompt).toContain("Alice");
    expect(prompt).toContain("Preserve exact URLs");
    expect(prompt).toContain("[bracket] placeholders");
  });

  it("includes grammar instruction", () => {
    const prompt = buildPolishSystemPrompt("grammar");
    expect(prompt).toContain("Fix spelling, grammar, punctuation");
    expect(prompt).toContain("keeping the exact meaning and tone");
    expect(prompt).toContain("Preserve exact URLs");
    expect(prompt).toContain("[bracket] placeholders");
  });
});

describe("computeScheduleOptions", () => {
  it("returns correct options for fixed date", () => {
    const now = new Date(2026, 11, 21, 1, 15, 0);
    const options = computeScheduleOptions(now);

    expect(options).toHaveLength(3);

    const oneHour = options.find((o) => o.id === "1h");
    expect(oneHour).toBeDefined();
    expect(oneHour?.label).toBe("In 1 hour");
    expect(oneHour?.iso).toBe(new Date(now.getTime() + 60 * 60 * 1000).toISOString());

    const threeHours = options.find((o) => o.id === "3h");
    expect(threeHours).toBeDefined();
    expect(threeHours?.label).toBe("In 3 hours");
    expect(threeHours?.iso).toBe(new Date(now.getTime() + 3 * 60 * 60 * 1000).toISOString());

    const tomorrow9 = options.find((o) => o.id === "tomorrow_9am");
    expect(tomorrow9).toBeDefined();
    expect(tomorrow9?.label).toBe("Tomorrow 9 AM");
    
    const expectedTomorrow9 = new Date(2026, 11, 22, 9, 0, 0, 0);
    expect(tomorrow9?.iso).toBe(expectedTomorrow9.toISOString());
    expect(new Date(tomorrow9!.iso).getTime()).toBeGreaterThan(now.getTime());
  });
});

describe("schedule helpers", () => {
  it("resolves send now to null", () => {
    expect(resolveScheduleChoice("now", new Date("2026-12-21T18:00:00.000Z"))).toBeNull();
  });

  it("resolves an hour choice from the given moment", () => {
    expect(resolveScheduleChoice("1h", new Date("2026-12-21T18:00:00.000Z"))).toBe("2026-12-21T19:00:00.000Z");
    expect(resolveScheduleChoice("3h", new Date("2026-12-21T18:00:00.000Z"))).toBe("2026-12-21T21:00:00.000Z");
  });

  it("formats a send time in the given time zone", () => {
    expect(formatScheduledTime("2026-12-22T17:00:00.000Z", "America/Los_Angeles")).toBe("Tue, Dec 22, 9:00 AM");
  });

  it("returns an empty string for a bad time", () => {
    expect(formatScheduledTime("nope")).toBe("");
  });
});
