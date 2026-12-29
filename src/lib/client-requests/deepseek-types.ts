import { z } from "zod";
import { AiFileRefSchema, AI_FILES_MAX } from "./ai-files";

export const DEEPSEEK_MAX_BODY = 8000;

export const SendDeepSeekMessageSchema = z.object({
  body: z
    .string()
    .trim()
    .max(DEEPSEEK_MAX_BODY)
    .optional(),
  files: z.array(AiFileRefSchema).max(AI_FILES_MAX).optional(),
}).refine((data) => (data.body && data.body.length > 0) || (data.files && data.files.length > 0), {
  message: "Type a message first.",
});

export type SendDeepSeekMessageBody = z.input<typeof SendDeepSeekMessageSchema>;

export interface OwnerAiFileView {
  name: string;
  type: string;
  size: number;
  url: string | null;
}

export interface OwnerAiMessageView {
  id: string;
  role: "user" | "assistant";
  body: string;
  createdAt: string;
  files?: OwnerAiFileView[];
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

export interface OwnerAiDesktopJobProgress {
  message: string;
  at: string;
}

export interface OwnerAiDesktopJobView {
  id: string;
  op: string;
  status: "queued" | "running";
  path: string;
  createdAt: string;
  updatedAt: string;
  progress: OwnerAiDesktopJobProgress[];
}
