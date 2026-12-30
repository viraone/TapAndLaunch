import { askDeepSeek, type DeepSeekTurn } from "./deepseek";
import { askGemini } from "./gemini";
import { askOpenRouter } from "./openrouter";
import { askStudio } from "./studio";

/**
 * The lineup helper's answer: OpenRouter first when its key is set, DeepSeek's cloud next when its key is set, the
 * Studio's Qwen after that when STUDIO_AI_URL and STUDIO_AI_KEY are both set, and Gemini's free tier last. Gemini is
 * last because on 2026-11-23 it did not answer within 15 s from production. Throws when no key is set, or when the
 * last one tried fails.
 */
export async function askLineupAi(input: {
  system: string;
  turns: DeepSeekTurn[];
  geminiKey?: string;
  openrouterKey?: string;
  deepseekKey?: string;
  studioUrl?: string;
  studioKey?: string;
}): Promise<string> {
  const { system, turns, geminiKey, openrouterKey, deepseekKey, studioUrl, studioKey } = input;
  if (openrouterKey) {
    try {
      return await askOpenRouter({ system, turns, apiKey: openrouterKey });
    } catch (error) {
      if (!deepseekKey && !geminiKey && !(studioUrl && studioKey)) throw error;
      console.error(`lineup-ai: OpenRouter failed, using the backup: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (deepseekKey) {
    try {
      return await askDeepSeek({ system, turns, apiKey: deepseekKey });
    } catch (error) {
      if (!geminiKey && !(studioUrl && studioKey)) throw error;
      console.error(`lineup-ai: DeepSeek failed, using the backup: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (studioUrl && studioKey) {
    try {
      return await askStudio({ system, turns, url: studioUrl, apiKey: studioKey });
    } catch (error) {
      if (!geminiKey) throw error;
      console.error(`lineup-ai: Studio failed, using the backup: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (!geminiKey) throw new Error("No AI key is set.");
  return askGemini({ system, turns, apiKey: geminiKey });
}
