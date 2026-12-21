import { z } from "zod";

export const OPEN_ITEM_TITLE_MAX = 200;
export const OPEN_ITEM_NOTE_MAX = 500;
export const OPEN_ITEM_MAX_OPS_PER_REPLY = 5;

export const CreateOpenItemSchema = z.object({
  title: z.string().trim().min(1, "Enter an item first.").max(OPEN_ITEM_TITLE_MAX),
  note: z.string().trim().max(OPEN_ITEM_NOTE_MAX).nullable().optional(),
});

export type CreateOpenItemBody = z.input<typeof CreateOpenItemSchema>;

export const UpdateOpenItemSchema = z.object({
  title: z.string().trim().min(1).max(OPEN_ITEM_TITLE_MAX).optional(),
  note: z.string().trim().max(OPEN_ITEM_NOTE_MAX).nullable().optional(),
  status: z.enum(["open", "done"]).optional(),
}).refine(
  (v) => v.title !== undefined || v.note !== undefined || v.status !== undefined,
  "Nothing to update."
);

export type UpdateOpenItemBody = z.input<typeof UpdateOpenItemSchema>;

export interface OpenItemView {
  id: string;
  title: string;
  note: string | null;
  status: "open" | "done";
  source: "owner" | "deepseek";
  createdAt: string;
  updatedAt: string;
}

export type OpenItemOp =
  | { op: "add"; title: string; note?: string | null }
  | { op: "done"; id: string }
  | { op: "reopen"; id: string };

const OpenItemOpSchema = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("add"),
    title: z.string().trim().min(1).max(OPEN_ITEM_TITLE_MAX),
    note: z.string().trim().max(OPEN_ITEM_NOTE_MAX).nullable().optional(),
  }),
  z.object({
    op: z.literal("done"),
    id: z.string().uuid(),
  }),
  z.object({
    op: z.literal("reopen"),
    id: z.string().uuid(),
  }),
]);

export function parseDeepSeekOpenItemOps(raw: string): { cleanText: string; ops: OpenItemOp[] } {
  const match = raw.match(/<<<TODOS>>>([\s\S]*?)<<<END_TODOS>>>/i);
  if (!match) {
    return { cleanText: raw.trim(), ops: [] };
  }

  const cleanText = raw.replace(match[0], "").replace(/\n{3,}/g, "\n\n").trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(match[1].trim());
  } catch {
    return { cleanText, ops: [] };
  }

  if (!Array.isArray(parsed)) {
    return { cleanText, ops: [] };
  }

  const ops: OpenItemOp[] = [];
  for (const item of parsed) {
    const result = OpenItemOpSchema.safeParse(item);
    if (result.success) {
      ops.push(result.data as OpenItemOp);
      if (ops.length >= OPEN_ITEM_MAX_OPS_PER_REPLY) {
        break;
      }
    }
  }

  return { cleanText, ops };
}
