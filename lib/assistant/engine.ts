/**
 * Cloud AI layer — the optional fallback for requests the deterministic
 * router (`intent.ts`) can't parse.
 *
 * Free-form requests go to Gemini through the local `/api/assistant`
 * route, which keeps the API key server-side. If no key is configured
 * (or the request fails) the panel falls back to tool suggestions, so
 * the assistant always stays usable.
 */
import * as gemini from "@/lib/assistant/gemini";

export { MODEL_LABEL, checkGemini } from "@/lib/assistant/gemini";
export type { EngineStatus } from "@/lib/assistant/gemini";
export type { ClassifyResult } from "@/lib/assistant/gemini";

export function isWebGpuAvailable(): boolean {
  return typeof window !== "undefined";
}

export async function getEngine(_onProgress?: (r: { progress: number; text: string }) => void): Promise<void> {
  await gemini.checkGemini();
}

export function classifyWithLlm(text: string): Promise<gemini.ClassifyResult | null> {
  return gemini.classifyWithLlm(text);
}

export function answerWithLlm(text: string, onToken?: (full: string) => void): Promise<string> {
  return gemini.answerWithLlm(text, onToken);
}
