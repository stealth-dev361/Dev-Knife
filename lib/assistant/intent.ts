/**
 * Deterministic intent router — the primary, always-available path.
 *
 * It needs no model, works in every browser (including Safari/Firefox and
 * mobile), and handles the common requests. The optional Gemini layer
 * (`engine.ts`) is only consulted when this returns `null`.
 */
import { ACTION_MAP, type ActionParams } from "@/lib/assistant/actions";
import { KNOWLEDGE_ACTIONS } from "@/lib/assistant/knowledge";
import { DEV_KNOWLEDGE } from "@/lib/assistant/dev-knowledge";
import { rankTools, type Tool } from "@/lib/tools";

export interface Route {
  actionId: string;
  params: ActionParams;
}

/**
 * Priority order: the most specific / least ambiguous detectors first, so that
 * e.g. a bare UUID is inspected rather than mistaken for a hash, and a cron
 * string is explained rather than swallowed by another matcher.
 */
const PRIORITY = [
  "explain-cron",
  "inspect-uuid",
  "convert-color",
  "identify-hash",
  "format-json",
  "base64-decode",
  "base64-encode",
  "url-decode",
  "url-encode",
  "hash-text",
  "generate-uuid",
  "check-password",
  "generate-password",
];

export function routeDeterministic(text: string, hasImage: boolean): Route | null {
  const trimmed = text.trim();
  // An attached image almost always means "pull a palette from this".
  if (hasImage) return { actionId: "color-palette-image", params: {} };
  if (!trimmed) return null;

  // 1 — tool actions (a real request like "generate a password" wins).
  for (const id of PRIORITY) {
    const action = ACTION_MAP[id];
    const params = action?.match(trimmed);
    if (params) return { actionId: id, params };
  }
  // 2 — conversational / meta questions (greetings, "who made this", "how many tools"…).
  for (const action of KNOWLEDGE_ACTIONS) {
    const params = action.match(trimmed);
    if (params) return { actionId: action.id, params };
  }
  // 3 — offline coding knowledge (git, http, regex, shell, css, js/ts…).
  for (const action of DEV_KNOWLEDGE) {
    const params = action.match(trimmed);
    if (params) return { actionId: action.id, params };
  }
  return null;
}

/** When nothing matched, suggest the closest tools so the user is never stuck. */
export function suggestTools(text: string, limit = 3): Tool[] {
  return rankTools(text).slice(0, limit);
}
