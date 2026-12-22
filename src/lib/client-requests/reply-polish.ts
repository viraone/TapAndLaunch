import { z } from "zod";
import { CLIENT_REPLY_MAX_BODY } from "./config";

export const PolishModeSchema = z.enum(["shorter", "casual", "grammar"]);
export type PolishMode = z.infer<typeof PolishModeSchema>;

export const PolishReplySchema = z.object({
  text: z.string().trim().min(1, "Write a message first.").max(CLIENT_REPLY_MAX_BODY),
  mode: PolishModeSchema,
  clientName: z.string().trim().max(80).optional(),
});

export type PolishReplyBody = z.input<typeof PolishReplySchema>;

export function buildPolishSystemPrompt(mode: PolishMode, clientFirstName = "the client"): string {
  const base = `Rewrite ONLY the draft reply provided by the user. Output plain text only. Do not wrap the answer in quotes. Do not use markdown. Do not add commentary. Preserve exact URLs, emails, phone numbers, dates, and any [bracket] placeholders.`;

  let modeInstruction = "";
  if (mode === "shorter") {
    modeInstruction = "Trim fluff and make it noticeably shorter while keeping every key fact and warm tone.";
  } else if (mode === "casual") {
    modeInstruction = `Make it warmer, relaxed, and conversational like a friendly text to ${clientFirstName}.`;
  } else if (mode === "grammar") {
    modeInstruction = "Fix spelling, grammar, punctuation, and awkward phrasing while keeping the exact meaning and tone.";
  }

  return `${base}\n\n${modeInstruction}`;
}

export interface ScheduleOption {
  id: "1h" | "3h" | "tomorrow_9am";
  label: string;
  iso: string;
}

export function computeScheduleOptions(now: Date = new Date()): ScheduleOption[] {
  const in1h = new Date(now.getTime() + 60 * 60 * 1000);
  const in3h = new Date(now.getTime() + 3 * 60 * 60 * 1000);
  const tomorrow9 = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9, 0, 0, 0);

  return [
    { id: "1h", label: "In 1 hour", iso: in1h.toISOString() },
    { id: "3h", label: "In 3 hours", iso: in3h.toISOString() },
    { id: "tomorrow_9am", label: "Tomorrow 9 AM", iso: tomorrow9.toISOString() },
  ];
}

/** What the schedule menu holds: send now, or one of the schedule options. */
export type ScheduleChoice = "now" | ScheduleOption["id"];

/** The ISO time for one schedule choice, worked out at the moment of sending; null means send now. */
export function resolveScheduleChoice(choice: ScheduleChoice, now: Date = new Date()): string | null {
  if (choice === "now") return null;
  return computeScheduleOptions(now).find((option) => option.id === choice)?.iso ?? null;
}

/** A scheduled send time the way the dashboard shows it, e.g. "Tue, Dec 22, 9:00 AM". Empty for a bad time. */
export function formatScheduledTime(iso: string, timeZone?: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  return at
    .toLocaleString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone,
    })
    .replace(/\u202f/g, " ");
}
