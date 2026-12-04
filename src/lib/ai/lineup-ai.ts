import { askDeepSeek, type DeepSeekTurn } from "./deepseek";
import { askGemini } from "./gemini";
import { askStudio } from "./studio";

/**
 * The lineup helper's answer: the Studio's Qwen comes first when STUDIO_AI_URL and STUDIO_AI_KEY are set, DeepSeek
 * next when its key is set, Gemini's free tier as the backup when the earlier ones fail or have no key. Gemini is
 * last because on 2026-11-23 it did not answer within 15 s from production, while DeepSeek takes 1 to 2 s. Throws
 * when no key is set, or when the last one tried fails.
 */
export async function askLineupAi(input: {
  system: string;
  turns: DeepSeekTurn[];
  geminiKey?: string;
  deepseekKey?: string;
  studioUrl?: string;
  studioKey?: string;
}): Promise<string> {
  const { system, turns, geminiKey, deepseekKey, studioUrl, studioKey } = input;
  if (studioUrl && studioKey) {
    try {
      return await askStudio({ system, turns, url: studioUrl, apiKey: studioKey });
    } catch (error) {
      if (!deepseekKey && !geminiKey) throw error;
      console.error(`lineup-ai: Studio failed, using the backup: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (deepseekKey) {
    try {
      return await askDeepSeek({ system, turns, apiKey: deepseekKey });
    } catch (error) {
      if (!geminiKey) throw error;
      console.error(`lineup-ai: DeepSeek failed, using Gemini: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (!geminiKey) throw new Error("No AI key is set.");
  return askGemini({ system, turns, apiKey: geminiKey });
}
