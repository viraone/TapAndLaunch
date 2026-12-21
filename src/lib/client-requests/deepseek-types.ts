import { z } from "zod";

export const DEEPSEEK_MAX_BODY = 8000;

export const SendDeepSeekMessageSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Type a message first.")
    .max(DEEPSEEK_MAX_BODY),
});

export type SendDeepSeekMessageBody = z.input<typeof SendDeepSeekMessageSchema>;

export interface OwnerAiMessageView {
  id: string;
  role: "user" | "assistant";
  body: string;
  createdAt: string;
}

export interface FeatureChangeContextView {
  status: string;
  editsCount: number;
  appliedAt: string | null;
  createdAt: string;
}

export interface FeatureRequestSummaryView {
  message: string;
  status: string;
  aiSummary: string | null;
  submittedAt: string;
}
