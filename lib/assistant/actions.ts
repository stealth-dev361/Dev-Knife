/**
 * Assistant action registry.
 *
 * Each action is a thin wrapper around logic that already lives in `lib/` — the
 * assistant never re-implements a tool, it just routes a natural-language
 * request to the right function with validated parameters and renders the
 * result. Both the deterministic router (`intent.ts`) and the optional
 * Gemini layer (`engine.ts`) produce the same `{ actionId, params }` shape consumed here.
 */
import cronstrue from "cronstrue";

import { bytesToBase64, base64ToBytes, utf8DecodeStrict, utf8Encode } from "@/lib/encoding";
import { md5 } from "@/lib/md5";
import { bytesToHex } from "@/lib/utils";
import { identifyHash } from "@/lib/hash-identify";
import { inspectUuid, uuidv4, uuidv7 } from "@/lib/uuid";
import { isPlainObject, jsonStats, parseJson, sortKeysDeep } from "@/lib/json";
import { parseCron, nextRuns } from "@/lib/cron";
import {
  contrastRatio,
  extractPalette,
  harmony,
  parseColor,
  rgbToHex,
  rgbToHsl,
  rgbToHsv,
  type RGB,
} from "@/lib/color";
import {
  analyzePassword,
  generatePassword,
  generatorEntropy,
  type CharsetKey,
  type GeneratorOptions,
} from "@/lib/password";
import { KNOWLEDGE_ACTIONS } from "@/lib/assistant/knowledge";
import { DEV_KNOWLEDGE } from "@/lib/assistant/dev-knowledge";

/* ------------------------------- result model ------------------------------- */

export type ResultBlock =
  | { type: "text"; text: string; /** Render through the Markdown renderer (used for LLM prose). */ markdown?: boolean }
  | { type: "code"; code: string; label?: string }
  | { type: "list"; items: string[] }
  | { type: "keyvalue"; rows: { key: string; value: string }[] }
  | { type: "swatches"; colors: { hex: string; label?: string }[] };

/** A button rendered under a result. `command` runs a UI effect; `href` opens a link. */
export interface ResultAction {
  label: string;
  command?: "light" | "dark" | "search";
  href?: string;
}

export interface ActionResult {
  title: string;
  blocks: ResultBlock[];
  /** Slug of the full tool this relates to (adds an "open tool" button). */
  toolSlug?: string;
  /** Extra buttons (theme switch, open search, external link). */
  actions?: ResultAction[];
  /** Clickable example prompts (used by conversational answers). */
  examples?: string[];
  note?: string;
  error?: boolean;
}

export interface ActionContext {
  /** Decoded pixels of an attached image, when present. */
  image?: ImageData | null;
}

export type ActionParams = Record<string, unknown>;

export interface AssistantAction {
  id: string;
  /** Short human label shown as a chip. */
  label: string;
  /** Slug of the matching full tool. */
  toolSlug: string;
  /** Natural-language description, used in the LLM system prompt. */
  description: string;
  /** Parameter hints for the LLM prompt. */
  params: { name: string; type: string; description: string }[];
  /** Does this action require an attached image? */
  needsImage?: boolean;
  /** Deterministic extraction: returns params if it confidently matches, else null. */
  match(text: string): ActionParams | null;
  /** Execute with (already validated) params. */
  run(params: ActionParams, ctx: ActionContext): Promise<ActionResult> | ActionResult;
}

/* -------------------------------- coercion -------------------------------- */

const asStr = (v: unknown, d = ""): string => (typeof v === "string" ? v : v == null ? d : String(v));
const asNum = (v: unknown, d: number): number => {
  const n = typeof v === "number" ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : d;
};
const asBool = (v: unknown, d: boolean): boolean => {
  if (typeof v === "boolean") return v;
  if (typeof v === "string") return /^(true|yes|oui|1|on)$/i.test(v.trim());
  return d;
};
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** Pull the "argument" out of a command: a quoted span, text after a colon, or the text minus command words. */
function grabArg(text: string, kill: RegExp): string {
  const quoted = /["'`]([\s\S]+?)["'`]/.exec(text);
  if (quoted) return quoted[1].trim();
  const colon = text.indexOf(":");
  if (colon >= 0 && colon < text.length - 1) return text.slice(colon + 1).trim();
  return text.replace(kill, " ").replace(/\s+/g, " ").trim();
}

async function digests(text: string) {
  const bytes = utf8Encode(text);
  const [sha1, sha256, sha512] = await Promise.all(
    (["SHA-1", "SHA-256", "SHA-512"] as const).map(async (a) => bytesToHex(new Uint8Array(await crypto.subtle.digest(a, bytes)))),
  );
  return { md5: md5(bytes), sha1, sha256, sha512 };
}

function colorFormats(rgb: RGB): ResultBlock {
  const hsl = rgbToHsl(rgb);
  const hsv = rgbToHsv(rgb);
  return {
    type: "keyvalue",
    rows: [
      { key: "HEX", value: rgbToHex(rgb) },
      { key: "RGB", value: `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})` },
      { key: "HSL", value: `hsl(${Math.round(hsl.h)}, ${Math.round(hsl.s)}%, ${Math.round(hsl.l)}%)` },
      { key: "HSV", value: `hsv(${Math.round(hsv.h)}, ${Math.round(hsv.s)}%, ${Math.round(hsv.v)}%)` },
      { key: "Contrast / white", value: `${contrastRatio(rgb, { r: 255, g: 255, b: 255 }).toFixed(2)}:1` },
      { key: "Contrast / black", value: `${contrastRatio(rgb, { r: 0, g: 0, b: 0 }).toFixed(2)}:1` },
    ],
  };
}

/* -------------------------------- actions -------------------------------- */

export const ACTIONS: AssistantAction[] = [
  {
    id: "generate-password",
    label: "Password",
    toolSlug: "password",
    description: "Generate a secure random password. Params: length (number), symbols/digits/uppercase/lowercase (booleans).",
    params: [
      { name: "length", type: "number", description: "length in characters, default 16" },
      { name: "symbols", type: "boolean", description: "include symbols, default true" },
      { name: "digits", type: "boolean", description: "include digits, default true" },
      { name: "uppercase", type: "boolean", description: "include A-Z, default true" },
      { name: "lowercase", type: "boolean", description: "include a-z, default true" },
    ],
    match(text) {
      const t = text.toLowerCase();
      if (!/(mot de passe|password|passphrase|\bmdp\b)/.test(t)) return null;
      if (!/(g[eé]n[eè]re|genere|generate|cr[eé]e|create|donne|give|nouveau|new|fort|strong|random|al[eé]atoire|secure|s[uû]r)/.test(t)) return null;
      const p: ActionParams = {};
      const len = /(\d{1,3})\s*(caract|char|lettre|signe|symbol)/.exec(t) ?? /\bde\s+(\d{1,3})\b/.exec(t) ?? /\b(\d{1,3})\b/.exec(t);
      if (len) p.length = Number(len[1]);
      if (/(sans|no|without)\s+(symbol|sp[eé]ci|ponctuation|special)/.test(t)) p.symbols = false;
      if (/(sans|no|without)\s+(chiffre|digit|number)/.test(t)) p.digits = false;
      return p;
    },
    run(p) {
      const length = clamp(Math.round(asNum(p.length, 16)), 4, 128);
      const sets: Record<CharsetKey, boolean> = {
        upper: asBool(p.uppercase, true),
        lower: asBool(p.lowercase, true),
        digits: asBool(p.digits, true),
        symbols: asBool(p.symbols, true),
      };
      if (!sets.upper && !sets.lower && !sets.digits && !sets.symbols) sets.lower = true;
      const options: GeneratorOptions = { length, sets, excludeAmbiguous: asBool(p.excludeAmbiguous, false) };
      const password = generatePassword(options);
      return {
        title: "Generated password",
        blocks: [
          { type: "code", code: password },
          { type: "text", text: `${length} characters · ~${generatorEntropy(options)} bits of entropy · ${analyzePassword(password).label}.` },
        ],
        toolSlug: "password",
      };
    },
  },
  {
    id: "check-password",
    label: "Strength",
    toolSlug: "password",
    description: "Analyse the strength of a given password. Params: password (string).",
    params: [{ name: "password", type: "string", description: "the password to analyse" }],
    match(text) {
      const t = text.toLowerCase();
      if (!/(force|strength|robuste|solide|s[eé]curis|how strong|est[- ]?ce (?:un |un bon )?(?:mot de passe|password)|analyse)/.test(t)) return null;
      if (!/(mot de passe|password|\bmdp\b)/.test(t)) return null;
      const arg = grabArg(text, /\b(force|strength|du|the|mot de passe|password|mdp|analyse|est|is|ce|this)\b/gi);
      if (!arg) return null;
      return { password: arg };
    },
    run(p) {
      const password = asStr(p.password);
      if (!password) return { title: "No password", blocks: [{ type: "text", text: "Give me a password to analyse." }], toolSlug: "password" };
      const r = analyzePassword(password);
      return {
        title: `Strength: ${r.label}`,
        blocks: [
          { type: "keyvalue", rows: [
            { key: "Entropy", value: `${r.entropy} bits` },
            { key: "Character pool", value: String(r.poolSize) },
            { key: "Offline (GPU) crack", value: r.crackTimes[2]?.seconds ? `${r.crackTimes[2].label}` : "—" },
          ] },
          ...(r.warnings.length ? [{ type: "list" as const, items: r.warnings }] : []),
        ],
        toolSlug: "password",
      };
    },
  },
  {
    id: "base64-encode",
    label: "Base64 encode",
    toolSlug: "base64",
    description: "Encode text to Base64. Params: text (string).",
    params: [{ name: "text", type: "string", description: "text to encode" }],
    match(text) {
      const t = text.toLowerCase();
      if (!/(base64|b64)/.test(t)) return null;
      if (/(d[eé]code|decode|d[eé]chiffre)/.test(t)) return null;
      const arg = grabArg(text, /\b(base64|b64|encode|encoder|chiffre|en|in|to|please|stp|svp|ce|this|texte|text)\b/gi);
      return arg ? { text: arg } : null;
    },
    run(p) {
      const text = asStr(p.text);
      return { title: "Base64 encoded", blocks: [{ type: "code", code: bytesToBase64(utf8Encode(text)) }], toolSlug: "base64" };
    },
  },
  {
    id: "base64-decode",
    label: "Base64 decode",
    toolSlug: "base64",
    description: "Decode a Base64 string to text. Params: text (string).",
    params: [{ name: "text", type: "string", description: "Base64 to decode" }],
    match(text) {
      const t = text.toLowerCase();
      if (!/(base64|b64)/.test(t) || !/(d[eé]code|decode|d[eé]chiffre)/.test(t)) return null;
      const arg = grabArg(text, /\b(base64|b64|d[eé]code|decode|d[eé]chiffre|ce|this|en|to|texte|text)\b/gi);
      return arg ? { text: arg } : null;
    },
    run(p) {
      try {
        return { title: "Base64 decoded", blocks: [{ type: "code", code: utf8DecodeStrict(base64ToBytes(asStr(p.text))) }], toolSlug: "base64" };
      } catch {
        return { title: "Couldn't decode", blocks: [{ type: "text", text: "That isn't valid Base64, or it decodes to binary. Open the Base64 tool to download it as a file." }], toolSlug: "base64", error: true };
      }
    },
  },
  {
    id: "url-encode",
    label: "URL encode",
    toolSlug: "url-encoder",
    description: "Percent-encode text for a URL. Params: text (string), component (boolean, default true).",
    params: [
      { name: "text", type: "string", description: "text to encode" },
      { name: "component", type: "boolean", description: "encode as a component (escapes / ? & =), default true" },
    ],
    match(text) {
      const t = text.toLowerCase();
      if (!/\burl\b/.test(t) || !/(encode|encoder|percent|%)/.test(t) || /(d[eé]code|decode)/.test(t)) return null;
      const arg = grabArg(text, /\b(url|encode|encoder|percent|component|composant|this|ce)\b/gi);
      return arg ? { text: arg } : null;
    },
    run(p) {
      const text = asStr(p.text);
      const out = asBool(p.component, true) ? encodeURIComponent(text) : encodeURI(text);
      return { title: "URL encoded", blocks: [{ type: "code", code: out }], toolSlug: "url-encoder" };
    },
  },
  {
    id: "url-decode",
    label: "URL decode",
    toolSlug: "url-encoder",
    description: "Decode a percent-encoded URL string. Params: text (string).",
    params: [{ name: "text", type: "string", description: "percent-encoded text" }],
    match(text) {
      const t = text.toLowerCase();
      if (!/\burl\b/.test(t) || !/(d[eé]code|decode)/.test(t)) return null;
      const arg = grabArg(text, /\b(url|d[eé]code|decode|this|ce)\b/gi);
      return arg ? { text: arg } : null;
    },
    run(p) {
      try {
        return { title: "URL decoded", blocks: [{ type: "code", code: decodeURIComponent(asStr(p.text).replace(/\+/g, " ")) }], toolSlug: "url-encoder" };
      } catch {
        return { title: "Couldn't decode", blocks: [{ type: "text", text: "Malformed percent-encoding." }], toolSlug: "url-encoder", error: true };
      }
    },
  },
  {
    id: "identify-hash",
    label: "Identify hash",
    toolSlug: "hash-identifier",
    description: "Identify the algorithm of a hash (bcrypt, MD5, SHA, Argon2…). Does NOT reverse it. Params: hash (string).",
    params: [{ name: "hash", type: "string", description: "the hash string to identify" }],
    match(text) {
      const t = text.toLowerCase();
      const explicit = /(identif|quel hash|which hash|what hash|type de hash|c'est quoi ce hash|kind of hash)/.test(t);
      const token = text.match(/\$[a-z0-9]+\$[^\s]+|\*[0-9A-F]{40}\b|\b[0-9a-fA-F]{32,128}\b/)?.[0];
      if (!explicit && !token) return null;
      const hash = token ?? grabArg(text, /\b(identif\w*|hash|le|the|ce|this|est|is|quel|which|what)\b/gi);
      return hash ? { hash } : null;
    },
    run(p) {
      const matches = identifyHash(asStr(p.hash));
      if (matches.length === 0) return { title: "Unrecognised format", blocks: [{ type: "text", text: "Couldn't recognise this hash format." }], toolSlug: "hash-identifier", error: true };
      const top = matches[0];
      return {
        title: `Looks like ${top.name}`,
        blocks: [
          { type: "keyvalue", rows: [
            { key: "Algorithm", value: `${top.name} (${top.confidence})` },
            { key: "Category", value: top.category },
            { key: "Salted", value: top.salted ? "yes" : "no" },
          ] },
          { type: "text", text: top.note },
          ...(matches.length > 1 ? [{ type: "text" as const, text: `Other possibilities: ${matches.slice(1).map((m) => m.name).join(", ")}.` }] : []),
        ],
        note: "Hashes are one-way — this only identifies the format.",
        toolSlug: "hash-identifier",
      };
    },
  },
  {
    id: "hash-text",
    label: "Hash text",
    toolSlug: "hash-generator",
    description: "Compute MD5/SHA digests of text. Params: text (string), algo (md5|sha1|sha256|sha512|all).",
    params: [
      { name: "text", type: "string", description: "text to hash" },
      { name: "algo", type: "string", description: "md5, sha1, sha256, sha512 or all" },
    ],
    match(text) {
      const t = text.toLowerCase();
      if (/(identif|quel hash|which hash|type de hash)/.test(t)) return null;
      const algo = /\bmd5\b/.test(t) ? "md5" : /\bsha-?512\b/.test(t) ? "sha512" : /\bsha-?256\b/.test(t) ? "sha256" : /\bsha-?1\b/.test(t) ? "sha1" : null;
      if (!algo && !/(hash|digest|empreinte|checksum)/.test(t)) return null;
      const arg = grabArg(text, /\b(md5|sha-?\d+|hash|digest|empreinte|checksum|de|du|of|the|le|la|g[eé]n[eè]re|generate|calcule|compute)\b/gi);
      if (!arg) return null;
      return { text: arg, algo: algo ?? "all" };
    },
    async run(p) {
      const text = asStr(p.text);
      const d = await digests(text);
      const algo = asStr(p.algo, "all").toLowerCase();
      const all = [
        { key: "MD5", value: d.md5 },
        { key: "SHA-1", value: d.sha1 },
        { key: "SHA-256", value: d.sha256 },
        { key: "SHA-512", value: d.sha512 },
      ];
      const rows = algo === "all" ? all : all.filter((r) => r.key.toLowerCase().replace("-", "") === algo.replace("-", ""));
      return { title: "Hash digests", blocks: [{ type: "keyvalue", rows: rows.length ? rows : all }], toolSlug: "hash-generator" };
    },
  },
  {
    id: "generate-uuid",
    label: "UUID",
    toolSlug: "uuid-generator",
    description: "Generate UUIDs. Params: count (number, default 1), version (v4 or v7, default v4).",
    params: [
      { name: "count", type: "number", description: "how many, default 1" },
      { name: "version", type: "string", description: "v4 (random) or v7 (time-ordered), default v4" },
    ],
    match(text) {
      const t = text.toLowerCase();
      if (!/\b(uuid|guid)\b/.test(t)) return null;
      if (!/(g[eé]n[eè]re|genere|generate|cr[eé]e|create|donne|give|new|nouveau|besoin|need|\d)/.test(t)) return null;
      const count = /(\d{1,3})/.exec(t);
      return { count: count ? Number(count[1]) : 1, version: /v7|version 7/.test(t) ? "v7" : "v4" };
    },
    run(p) {
      const count = clamp(Math.round(asNum(p.count, 1)), 1, 100);
      const v7 = asStr(p.version, "v4").toLowerCase() === "v7";
      const ids = Array.from({ length: count }, v7 ? uuidv7 : uuidv4);
      return {
        title: `${count} UUID ${v7 ? "v7" : "v4"}`,
        blocks: [{ type: "code", code: ids.join("\n") }],
        toolSlug: "uuid-generator",
      };
    },
  },
  {
    id: "inspect-uuid",
    label: "Inspect UUID",
    toolSlug: "uuid-generator",
    description: "Inspect a UUID's version, variant and timestamp. Params: uuid (string).",
    params: [{ name: "uuid", type: "string", description: "the UUID to inspect" }],
    match(text) {
      const m = text.match(/\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b/);
      return m ? { uuid: m[0] } : null;
    },
    run(p) {
      const info = inspectUuid(asStr(p.uuid));
      if (!info.valid) return { title: "Invalid UUID", blocks: [{ type: "text", text: "That isn't a valid UUID." }], toolSlug: "uuid-generator", error: true };
      const rows = [
        { key: "Version", value: info.isNil ? "Nil" : info.isMax ? "Max" : `v${info.version}` },
        { key: "Variant", value: info.variant ?? "—" },
      ];
      if (info.timestamp && !Number.isNaN(info.timestamp.getTime())) rows.push({ key: "Timestamp", value: info.timestamp.toISOString() });
      return { title: "UUID details", blocks: [{ type: "keyvalue", rows }], toolSlug: "uuid-generator" };
    },
  },
  {
    id: "format-json",
    label: "Format JSON",
    toolSlug: "json-formatter",
    description: "Format, validate or minify JSON. Params: json (string), minify (boolean).",
    params: [
      { name: "json", type: "string", description: "the JSON text" },
      { name: "minify", type: "boolean", description: "minify instead of pretty-print" },
    ],
    match(text) {
      const t = text.toLowerCase();
      const hasBraces = /[{[]/.test(text) && /[}\]]/.test(text);
      if (!/\bjson\b/.test(t) && !hasBraces) return null;
      const start = Math.min(...["{", "["].map((c) => { const i = text.indexOf(c); return i < 0 ? Infinity : i; }));
      const end = Math.max(text.lastIndexOf("}"), text.lastIndexOf("]"));
      if (!Number.isFinite(start) || end <= start) return null;
      return { json: text.slice(start, end + 1), minify: /(minif|compact|une ligne|one line)/.test(t) };
    },
    run(p) {
      const parsed = parseJson(asStr(p.json));
      if (!parsed.ok) return { title: "Invalid JSON", blocks: [{ type: "text", text: `Line ${parsed.error.line}, column ${parsed.error.column}: ${parsed.error.message}` }], toolSlug: "json-formatter", error: true };
      const minify = asBool(p.minify, false);
      const out = minify ? JSON.stringify(parsed.value) : JSON.stringify(parsed.value, null, 2);
      const stats = jsonStats(parsed.value);
      return {
        title: minify ? "Minified JSON" : "Formatted JSON",
        blocks: [
          { type: "code", code: out, label: "json" },
          { type: "text", text: `Valid · ${stats.keys} keys · depth ${stats.depth}.` },
        ],
        toolSlug: "json-formatter",
      };
    },
  },
  {
    id: "convert-color",
    label: "Color",
    toolSlug: "color-tool",
    description: "Convert a color between HEX/RGB/HSL/HSV and show contrast + a complementary. Params: color (string).",
    params: [{ name: "color", type: "string", description: "a color like #2ee59d, rgb(46,229,157) or hsl(...)" }],
    match(text) {
      const m = text.match(/#(?:[0-9a-fA-F]{3,4}){1,2}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/i);
      if (!m || !parseColor(m[0])) return null;
      return { color: m[0] };
    },
    run(p) {
      const rgb = parseColor(asStr(p.color));
      if (!rgb) return { title: "Unknown color", blocks: [{ type: "text", text: "Couldn't parse that color." }], toolSlug: "color-tool", error: true };
      const comp = harmony(rgb, [0, 180]);
      return {
        title: `Color ${rgbToHex(rgb)}`,
        blocks: [
          { type: "swatches", colors: comp.map((hex, i) => ({ hex, label: i === 0 ? "base" : "complement" })) },
          colorFormats(rgb),
        ],
        toolSlug: "color-tool",
      };
    },
  },
  {
    id: "color-palette-image",
    label: "Palette",
    toolSlug: "color-tool",
    description: "Extract a color palette from an attached image. Needs an image attachment.",
    params: [],
    needsImage: true,
    match() {
      return null; // image-driven; routed when an image is attached
    },
    run(_p, ctx) {
      if (!ctx.image) return { title: "Attach an image", blocks: [{ type: "text", text: "Attach an image and I'll pull its dominant colors." }], toolSlug: "color-tool" };
      const palette = extractPalette(ctx.image.data, 6);
      if (palette.length === 0) return { title: "No colors found", blocks: [{ type: "text", text: "Couldn't read colors from that image." }], toolSlug: "color-tool", error: true };
      return {
        title: "Extracted palette",
        blocks: [{ type: "swatches", colors: palette.map((c) => ({ hex: c.hex, label: `${Math.round(c.share * 100)}%` })) }],
        toolSlug: "color-tool",
      };
    },
  },
  {
    id: "explain-cron",
    label: "Cron",
    toolSlug: "cron-parser",
    description: "Explain a cron expression in plain English and show the next runs. Params: expression (5-field cron).",
    params: [{ name: "expression", type: "string", description: "a 5-field cron expression like 0 9 * * MON-FRI" }],
    match(text) {
      const kw = /cron\s*:?\s*/i.exec(text);
      const candidate = kw ? text.slice(kw.index + kw[0].length).trim() : text.trim();
      try {
        parseCron(candidate);
        return { expression: candidate };
      } catch {
        const macro = text.match(/@(yearly|annually|monthly|weekly|daily|midnight|hourly)/i);
        return macro ? { expression: macro[0] } : null;
      }
    },
    run(p) {
      const expr = asStr(p.expression);
      try {
        const cron = parseCron(expr);
        let english = "Custom schedule";
        try { english = cronstrue.toString(cron.expression, { verbose: true }); } catch { /* keep default */ }
        const runs = nextRuns(cron, new Date(), 3);
        return {
          title: english,
          blocks: [
            { type: "code", code: cron.expression, label: "cron" },
            { type: "list", items: runs.map((d) => d.toLocaleString()) },
          ],
          toolSlug: "cron-parser",
        };
      } catch (e) {
        return { title: "Invalid cron", blocks: [{ type: "text", text: e instanceof Error ? e.message : "Couldn't parse that cron expression." }], toolSlug: "cron-parser", error: true };
      }
    },
  },
];

/**
 * All actions the assistant can run, keyed by id — tool actions plus the
 * conversational knowledge actions. (Importing knowledge here is one-directional:
 * knowledge.ts only imports *types* from this module, so there's no runtime cycle.)
 */
export const ACTION_MAP: Record<string, AssistantAction> = Object.fromEntries(
  [...ACTIONS, ...KNOWLEDGE_ACTIONS, ...DEV_KNOWLEDGE].map((a) => [a.id, a]),
);

/** Validate that a value is JSON-y enough to format (used by the LLM path guard). */
export function looksLikeJson(value: unknown): boolean {
  return Array.isArray(value) || isPlainObject(value);
}

/** Canonicalised list for the LLM system prompt. */
export function actionsManifest(): string {
  return ACTIONS.filter((a) => !a.needsImage)
    .map((a) => `- ${a.id}: ${a.description}`)
    .join("\n");
}

export { sortKeysDeep };
