import { describe, it, expect } from "vitest";
import {
  CreateOpenItemSchema,
  UpdateOpenItemSchema,
  parseDeepSeekOpenItemOps,
  OPEN_ITEM_TITLE_MAX,
  OPEN_ITEM_MAX_OPS_PER_REPLY,
} from "./open-items";

describe("CreateOpenItemSchema", () => {
  it("accepts trimmed title + optional note", () => {
    const result = CreateOpenItemSchema.safeParse({ title: "  Buy milk  ", note: "  2%  " });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.title).toBe("Buy milk");
      expect(result.data.note).toBe("2%");
    }
  });

  it("rejects empty title", () => {
    const result = CreateOpenItemSchema.safeParse({ title: "" });
    expect(result.success).toBe(false);
  });

  it("rejects whitespace-only title", () => {
    const result = CreateOpenItemSchema.safeParse({ title: "   " });
    expect(result.success).toBe(false);
  });

  it("rejects title > OPEN_ITEM_TITLE_MAX", () => {
    const result = CreateOpenItemSchema.safeParse({ title: "a".repeat(OPEN_ITEM_TITLE_MAX + 1) });
    expect(result.success).toBe(false);
  });
});

describe("UpdateOpenItemSchema", () => {
  it("accepts status-only { status: 'done' }", () => {
    const result = UpdateOpenItemSchema.safeParse({ status: "done" });
    expect(result.success).toBe(true);
  });

  it("accepts title/note update", () => {
    const result = UpdateOpenItemSchema.safeParse({ title: "New title", note: "New note" });
    expect(result.success).toBe(true);
  });

  it("rejects empty {} object", () => {
    const result = UpdateOpenItemSchema.safeParse({});
    expect(result.success).toBe(false);
  });
});

describe("parseDeepSeekOpenItemOps", () => {
  it("returns { cleanText: raw.trim(), ops: [] } when no block exists", () => {
    const raw = "  Hello world  ";
    const result = parseDeepSeekOpenItemOps(raw);
    expect(result.cleanText).toBe("Hello world");
    expect(result.ops).toEqual([]);
  });

  it("extracts valid add, done, and reopen ops (case-insensitive tags) and removes the block cleanly while preserving <<<REPLY>>>...<<<END>>>", () => {
    const id1 = "11111111-1111-4111-8111-111111111111";
    const id2 = "22222222-2222-4222-8222-222222222222";
    const raw = `Some text\n<<<todos>>>\n[{"op":"add","title":"Task A","note":"Note A"},{"op":"done","id":"${id1}"},{"op":"reopen","id":"${id2}"}]\n<<<END_TODOS>>>\n<<<REPLY>>>\nHi there\n<<<END>>>`;
    const result = parseDeepSeekOpenItemOps(raw);
    expect(result.ops.length).toBe(3);
    expect(result.ops[0]).toEqual({ op: "add", title: "Task A", note: "Note A" });
    expect(result.ops[1]).toEqual({ op: "done", id: id1 });
    expect(result.ops[2]).toEqual({ op: "reopen", id: id2 });
    expect(result.cleanText).toContain("Some text");
    expect(result.cleanText).toContain("<<<REPLY>>>");
    expect(result.cleanText).toContain("<<<END>>>");
    expect(result.cleanText).not.toContain("<<<todos>>>");
    expect(result.cleanText).not.toContain("<<<END_TODOS>>>");
  });

  it("skips invalid JSON (still strips the block and returns ops: [])", () => {
    const raw = `Text\n<<<TODOS>>>\nnot json\n<<<END_TODOS>>>\nMore text`;
    const result = parseDeepSeekOpenItemOps(raw);
    expect(result.ops).toEqual([]);
    expect(result.cleanText).not.toContain("<<<TODOS>>>");
    expect(result.cleanText).not.toContain("<<<END_TODOS>>>");
    expect(result.cleanText).toContain("Text");
    expect(result.cleanText).toContain("More text");
  });

  it("skips invalid individual items (e.g., bad uuid on done, empty title on add) while keeping valid siblings", () => {
    const validId = "33333333-3333-4333-8333-333333333333";
    const raw = `<<<TODOS>>>\n[{"op":"add","title":""},{"op":"done","id":"bad-uuid"},{"op":"add","title":"Valid task"},{"op":"done","id":"${validId}"}]\n<<<END_TODOS>>>`;
    const result = parseDeepSeekOpenItemOps(raw);
    expect(result.ops.length).toBe(2);
    expect(result.ops[0]).toEqual({ op: "add", title: "Valid task" });
    expect(result.ops[1]).toEqual({ op: "done", id: validId });
  });

  it("caps returned ops at OPEN_ITEM_MAX_OPS_PER_REPLY", () => {
    const items = Array.from({ length: OPEN_ITEM_MAX_OPS_PER_REPLY + 2 }, (_, i) => ({
      op: "add",
      title: `Task ${i}`,
    }));
    const raw = `<<<TODOS>>>\n${JSON.stringify(items)}\n<<<END_TODOS>>>`;
    const result = parseDeepSeekOpenItemOps(raw);
    expect(result.ops.length).toBe(OPEN_ITEM_MAX_OPS_PER_REPLY);
  });
});
