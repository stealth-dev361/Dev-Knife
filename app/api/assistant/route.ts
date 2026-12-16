import { NextRequest, NextResponse } from "next/server";

import { ACTION_MAP, actionsManifest } from "@/lib/assistant/actions";

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";
const MODEL = process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite";

const CLASSIFY_SYSTEM = `You route a developer's request to exactly one tool action, or to none.
Available actions:
${actionsManifest()}

Reply with ONLY a JSON object, no prose, of the form:
{"action":"<action-id-or-none>","params":{...}}
Rules:
- "action" must be one of the ids above, or "none" if nothing fits.
- Put extracted values in "params" using the parameter names from the action.
- Keep any user-provided text/data verbatim in params.
Examples:
User: give me a strong 20 character password without symbols
{"action":"generate-password","params":{"length":20,"symbols":false}}
User: base64 encode hello world
{"action":"base64-encode","params":{"text":"hello world"}}
User: what's 2 plus 2
{"action":"none","params":{}}`;

const ANSWER_SYSTEM = `You are DevKnife's built-in coding assistant.
You help with programming and web development: languages (JS/TS, Python, Go, Rust, etc.), algorithms, git, shell, CSS/HTML, HTTP, databases, debugging and tooling.
Guidelines:
- Be concise and accurate. Give a short explanation, then a minimal, correct code example.
- Write prose as plain Markdown (headings, lists, bold, inline code). Never wrap your whole answer in a code fence — use fenced blocks only around actual code, each with a language tag.
- Do not invent APIs, flags or library names. If you are not sure, say so briefly.
- Prefer modern, standard approaches. Keep answers focused.`;

/** The panel probes this on open to know whether the key is configured. */
export async function GET() {
  return NextResponse.json({ enabled: Boolean(process.env.GEMINI_API_KEY), model: MODEL });
}

export async function POST(req: NextRequest) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    return NextResponse.json({ error: "GEMINI_API_KEY is not set on the server — cloud AI is disabled." }, { status: 503 });
  }

  const body = await req.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (!text) {
    return NextResponse.json({ error: "text is required" }, { status: 400 });
  }

  if (body?.stream === true) return streamAnswer(key, text);
  return classify(key, text);
}

/** Join the visible text of a response candidate, skipping reasoning parts. */
function candidateText(candidate: { content?: { parts?: Array<{ text?: string; thought?: boolean }> } } | undefined): string {
  if (!candidate?.content?.parts) return "";
  return candidate.content.parts
    .filter((p) => p.thought !== true)
    .map((p) => p.text ?? "")
    .join("");
}

/** Small models sometimes wrap JSON in prose — grab the first object. */
function extractJson(text: string): { action?: unknown; params?: unknown } | null {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]);
  } catch {
    return null;
  }
}

function geminiError(status: number, data: unknown): string {
  const message = (data as { error?: { message?: string } } | null)?.error?.message;
  return `Gemini request failed (${status})${message ? `: ${message}` : ""}`;
}

async function classify(key: string, text: string) {
  const json = () => JSON.stringify({
    systemInstruction: { parts: [{ text: CLASSIFY_SYSTEM }] },
    contents: [{ role: "user", parts: [{ text }] }],
    generationConfig: { temperature: 0, maxOutputTokens: 512, responseMimeType: "application/json" },
  });
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${GEMINI_BASE}/models/${MODEL}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: json(),
    });
    if (res.status === 503 && attempt < 2) {
      await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
      continue;
    }
    const data = await res.json().catch(() => null);
    if (!res.ok) return NextResponse.json({ error: geminiError(res.status, data) }, { status: 502 });

    const outText = candidateText(data?.candidates?.[0]);
    const parsed = extractJson(outText) ?? { action: "none" };
    const actionId = typeof parsed.action === "string" ? parsed.action : "none";
    if (actionId !== "none" && !ACTION_MAP[actionId]) {
      return NextResponse.json({ error: "The model returned an unknown action." }, { status: 502 });
    }
    const params = parsed.params && typeof parsed.params === "object" ? parsed.params : {};
    return NextResponse.json({ action: actionId, params });
  }
}

async function streamAnswer(key: string, text: string) {
  const upstream = await fetch(`${GEMINI_BASE}/models/${MODEL}:streamGenerateContent?alt=sse`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: ANSWER_SYSTEM }] },
      contents: [{ role: "user", parts: [{ text }] }],
      generationConfig: { temperature: 0.3, maxOutputTokens: 4096 },
    }),
  });

  if (!upstream.ok || !upstream.body) {
    const data = await upstream.json().catch(() => null);
    const body = `data: ${JSON.stringify({ error: geminiError(upstream.status, data) })}\n\n`;
    return new Response(body, { status: 502, headers: { "Content-Type": "text/event-stream" } });
  }

  const reader = upstream.body.getReader();
  const dec = new TextDecoder();
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: object) => controller.enqueue(enc.encode(`data: ${JSON.stringify(obj)}\n\n`));
      let buf = "";
      try {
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
            let chunk: { candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>; error?: { message?: string } };
            try {
              chunk = JSON.parse(payload);
            } catch {
              continue;
            }
            const token = candidateText(chunk.candidates?.[0]);
            if (token) send({ token });
            if (chunk.error) throw new Error(chunk.error.message ?? "upstream error");
          }
        }
        send({ done: true });
      } catch (e) {
        send({ error: e instanceof Error ? e.message : "stream failed" });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" } });
}
