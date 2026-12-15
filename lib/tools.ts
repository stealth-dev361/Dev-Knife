import {
  Binary,
  Braces,
  CalendarClock,
  Database,
  FileText,
  Fingerprint,
  GitCompare,
  Hash,
  KeyRound,
  Link2,
  Palette,
  Regex,
  ScanSearch,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";

/**
 * The tool registry — the single source of truth for navigation, the
 * command palette, the landing page grid, routing and the sitemap.
 *
 * To add a tool: add an entry here, a component in /components/tools,
 * register it in /lib/tool-components.tsx and write its docs in /lib/tool-docs.ts.
 */

export type ToolCategory = "security" | "encoding" | "generators" | "data" | "utilities";

export const CATEGORIES: { id: ToolCategory; label: string }[] = [
  { id: "security", label: "Crypto & Security" },
  { id: "encoding", label: "Encoding" },
  { id: "data", label: "Data & Text" },
  { id: "generators", label: "Generators" },
  { id: "utilities", label: "Utilities" },
];

export interface Tool {
  slug: string;
  name: string;
  /** One-line summary for cards, sidebar tooltips and the command palette. */
  summary: string;
  /** Page subtitle + meta description. */
  description: string;
  category: ToolCategory;
  icon: LucideIcon;
  keywords: string[];
}

export const TOOLS: Tool[] = [
  {
    slug: "jwt",
    name: "JWT Encoder / Decoder",
    summary: "Decode, inspect, verify and sign JSON Web Tokens.",
    description: "Paste a JSON Web Token to inspect its header, payload and claims, check expiry and verify HMAC signatures — or sign a new token with HS256/384/512.",
    category: "security",
    icon: KeyRound,
    keywords: ["jwt", "token", "jws", "auth", "bearer", "hs256", "claims"],
  },
  {
    slug: "hash-generator",
    name: "Hash Generator",
    summary: "MD5, SHA-1, SHA-256 and SHA-512 for text or files.",
    description: "Generate MD5, SHA-1, SHA-256 and SHA-512 digests of text or files simultaneously, live as you type, and compare against an expected checksum.",
    category: "security",
    icon: Hash,
    keywords: ["hash", "md5", "sha", "sha256", "sha512", "checksum", "digest"],
  },
  {
    slug: "password",
    name: "Password Strength & Generator",
    summary: "Entropy, crack-time estimates and secure passwords.",
    description: "Measure password strength with entropy and crack-time estimates, and generate cryptographically secure passwords with fine-grained character controls.",
    category: "security",
    icon: ShieldCheck,
    keywords: ["password", "entropy", "strength", "generator", "random", "secure"],
  },
  {
    slug: "hash-identifier",
    name: "Hash Identifier",
    summary: "Detect what a hash is — bcrypt, MD5, SHA, Argon2…",
    description: "Paste a hash and identify its algorithm, parameters and whether it is salted, from bcrypt and Argon2 to MD5, SHA and NTLM. Identifies formats only — hashes are one-way and cannot be reversed to text.",
    category: "security",
    icon: ScanSearch,
    keywords: ["hash", "identify", "detect", "bcrypt", "argon2", "ntlm", "which hash", "type"],
  },
  {
    slug: "base64",
    name: "Base64 Encode / Decode",
    summary: "UTF-8 safe Base64 for text and files, auto-detected.",
    description: "Encode and decode Base64 (standard and URL-safe) with proper UTF-8 handling, automatic direction detection, and file ↔ Base64 / data URI conversion.",
    category: "encoding",
    icon: Binary,
    keywords: ["base64", "encode", "decode", "data uri", "base64url", "btoa", "atob"],
  },
  {
    slug: "url-encoder",
    name: "URL Encoder / Decoder",
    summary: "Percent-encode URLs and components, inspect query strings.",
    description: "Percent-encode or decode full URLs and individual components, and break any URL down into protocol, host, path and query parameters.",
    category: "encoding",
    icon: Link2,
    keywords: ["url", "uri", "encode", "decode", "percent", "query string", "encodeURIComponent"],
  },
  {
    slug: "json-formatter",
    name: "JSON Formatter & Diff",
    summary: "Format, minify, validate and structurally diff JSON.",
    description: "Format, minify and validate JSON with precise error locations, then compare two JSON documents with a structural (key-aware) diff.",
    category: "data",
    icon: Braces,
    keywords: ["json", "format", "prettify", "minify", "validate", "lint", "diff", "compare"],
  },
  {
    slug: "diff-checker",
    name: "Text Diff Checker",
    summary: "Side-by-side line diff with inline character highlights.",
    description: "Compare two texts side by side or unified, with line-level additions and removals plus optional word- or character-level inline highlighting.",
    category: "data",
    icon: GitCompare,
    keywords: ["diff", "compare", "text", "changes", "patch", "merge"],
  },
  {
    slug: "regex-tester",
    name: "Regex Tester",
    summary: "Live match highlighting, groups and presets.",
    description: "Test JavaScript regular expressions with live match highlighting, capture and named-group tables, flag toggles, replacement preview and common presets.",
    category: "data",
    icon: Regex,
    keywords: ["regex", "regexp", "regular expression", "match", "pattern", "test"],
  },
  {
    slug: "markdown-preview",
    name: "Markdown Live Preview",
    summary: "GitHub-flavored Markdown editor with live preview.",
    description: "Write GitHub-flavored Markdown — tables, task lists, fenced code with syntax highlighting — and see it rendered live side by side.",
    category: "data",
    icon: FileText,
    keywords: ["markdown", "md", "gfm", "preview", "readme", "editor"],
  },
  {
    slug: "uuid-generator",
    name: "UUID Generator",
    summary: "Bulk v4 and time-ordered v7 UUIDs, plus an inspector.",
    description: "Generate random v4 or time-ordered v7 UUIDs in bulk, export them as a list, JSON array or CSV, and inspect any UUID's version and timestamp.",
    category: "generators",
    icon: Fingerprint,
    keywords: ["uuid", "guid", "v4", "v7", "unique id", "random"],
  },
  {
    slug: "api-mocker",
    name: "API Response Mocker",
    summary: "Turn a JSON shape into realistic fake API data.",
    description: "Describe a JSON shape with faker tokens and generate realistic mock API responses — export as a JSON file, a curl command or a fetch mock.",
    category: "generators",
    icon: Database,
    keywords: ["mock", "faker", "fake data", "api", "json", "fixtures", "seed"],
  },
  {
    slug: "cron-parser",
    name: "Cron Expression Parser",
    summary: "Explain cron schedules and preview the next runs.",
    description: "Translate cron expressions into plain English, see each field broken down, and preview the next five run times in local time or UTC.",
    category: "utilities",
    icon: CalendarClock,
    keywords: ["cron", "crontab", "schedule", "job", "timer", "expression"],
  },
  {
    slug: "color-tool",
    name: "Color Toolkit",
    summary: "Convert colors, build palettes, extract from images.",
    description: "Convert between HEX, RGB, HSL and HSV, check WCAG contrast, generate harmonies and shade scales, and extract a palette from any image.",
    category: "utilities",
    icon: Palette,
    keywords: ["color", "colour", "hex", "rgb", "hsl", "palette", "contrast", "shades"],
  },
];

export function getTool(slug: string): Tool | undefined {
  return TOOLS.find((t) => t.slug === slug);
}

export function toolsByCategory(): { category: (typeof CATEGORIES)[number]; tools: Tool[] }[] {
  return CATEGORIES.map((category) => ({
    category,
    tools: TOOLS.filter((t) => t.category === category.id),
  })).filter((g) => g.tools.length > 0);
}

export function categoryLabel(id: ToolCategory): string {
  return CATEGORIES.find((c) => c.id === id)?.label ?? id;
}

function isSubsequence(needle: string, haystack: string): boolean {
  let i = 0;
  for (const ch of haystack) if (ch === needle[i]) i++;
  return i === needle.length;
}

/**
 * Rank tools for the command palette. Every query word must match something;
 * name prefixes beat word prefixes, which beat keywords, then the summary,
 * then a loose fuzzy (subsequence) match on the name.
 */
export function rankTools(query: string): Tool[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return TOOLS;

  const scored = TOOLS.map((tool) => {
    const name = tool.name.toLowerCase();
    const words = name.split(/[^a-z0-9]+/);
    const summary = tool.summary.toLowerCase();
    let total = 0;
    for (const term of terms) {
      let best = 0;
      if (name.startsWith(term)) best = 100;
      else if (words.some((w) => w.startsWith(term))) best = 80;
      else if (tool.keywords.some((k) => k.startsWith(term))) best = 60;
      else if (name.includes(term)) best = 50;
      else if (tool.keywords.some((k) => k.includes(term)) || summary.includes(term)) best = 30;
      else if (term.length > 1 && isSubsequence(term, name)) best = 10;
      if (best === 0) return { tool, score: 0 };
      total += best;
    }
    return { tool, score: total };
  });

  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((s) => s.tool);
}
