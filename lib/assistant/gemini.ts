/**
 * Gemini-powered assistant layer (cloud fallback for the deterministic
 * router in `intent.ts`).
 *
 * The deterministic router still handles common requests with no model at
 * all. Gemini picks up the rest: it routes a free-form request to a tool
 * action, or answers a coding question in Markdown.
 *
 * All requests go through the server-side proxy at `/api/assistant`, which
 * attaches `GEMINI_API_KEY` — the key never reaches the browser.
 */

import { ACTION_MAP, type ActionParams } from "@/lib/assistant/actions";

export const MODEL_LABEL = "Gemini";

export type EngineStatus = "off" | "loading" | "ready" | "error";

export interface ClassifyResult {
  actionId: string;
  params: ActionParams;
}

/**
 * The API route lives behind Next's `basePath` when it is configured (e.g.
 * the GitHub Pages deployment is served from /Dev-Knife). The client runtime
 * exposes it on `__NEXT_ROUTER_BASEPATH`.
 */
function apiBase(): string {
  if (typeof window !== "undefined") {
    const base = (window as { __NEXT_ROUTER_BASEPATH?: string }).__NEXT_ROUTER_BASEPATH;
    if (base) return base;
  }
  return "";
}

function apiUrl(path: string): string {
  return `${apiBase()}${path}`;
}

/**
 * Ask the server whether Gemini is configured (API key present).
 * `hasRoute` is false on static hosting (GitHub Pages), where the API route
 * doesn't exist at all.
 */
export async function checkGemini(): Promise<{ enabled: boolean; model: string; hasRoute: boolean }> {
  try {
    const res = await fetch(apiUrl("/api/assistant"), { cache: "no-store" });
    // On static hosting the URL 404s to the site's HTML page, not JSON.
    const ct = res.headers.get("content-type") ?? "";
    if (!res.ok || !ct.includes("application/json")) {
      return { enabled: false, model: MODEL_LABEL, hasRoute: false };
    }
    const data = (await res.json()) as { enabled?: unknown; model?: unknown };
    return {
      enabled: data.enabled === true,
      model: typeof data.model === "string" ? data.model : MODEL_LABEL,
      hasRoute: true,
    };
  } catch {
    // Network failure (static hosting, no API route) — the feature is simply off.
    return { enabled: false, model: MODEL_LABEL, hasRoute: false };
  }
}

export async function classifyWithLlm(text: string): Promise<ClassifyResult | null> {
  const res = await fetch(apiUrl("/api/assistant"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? "Assistant request failed");
  const actionId = typeof data?.action === "string" ? data.action : "none";
  if (actionId === "none" || !ACTION_MAP[actionId]) return null;
  const params = data?.params && typeof data.params === "object" ? (data.params as ActionParams) : {};
  return { actionId, params };
}

/**
 * Free-form coding answer (Markdown, possibly with fenced code). Streams to
 * `onToken` with the growing full text as tokens arrive.
 */
export async function answerWithLlm(text: string, onToken?: (full: string) => void): Promise<string> {
  const res = await fetch(apiUrl("/api/assistant"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, stream: true }),
  });
  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.error ?? "Assistant request failed");
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let full = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload) continue;
      let json: { token?: string; error?: string };
      try {
        json = JSON.parse(payload);
      } catch {
        continue;
      }
      if (json.error) throw new Error(json.error);
      if (json.token) {
        full += json.token;
        onToken?.(full);
      }
    }
  }
  return full.trim();
}
