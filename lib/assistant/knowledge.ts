/**
 * Conversational / meta knowledge actions.
 *
 * These answer the things people naturally ask an assistant — greetings, "what
 * can you do", "how many tools", "who made this", "how do I switch theme",
 * "how do I search" — without needing the LLM. They're checked after the tool
 * actions (so "generate a password" still runs the tool), and before the
 * "couldn't map that" fallback.
 */
import { siteConfig } from "@/lib/config";
import { TOOLS, toolsByCategory } from "@/lib/tools";
import type { AssistantAction } from "@/lib/assistant/actions";

const EXAMPLES = [
  "Generate a strong 20-character password",
  "How do I undo my last git commit?",
  "base64 encode hello world",
  "What's the difference between 401 and 403?",
  "Explain cron 0 9 * * MON-FRI",
];

/** Matches when the whole message is essentially a greeting. */
function isGreeting(t: string): boolean {
  if (t.length > 24) return false;
  return /\b(hi|hey+|hello|heya|hiya|howdy|yo|sup|wassup|good (morning|afternoon|evening)|salut|bonjour|bonsoir|coucou|hola|wesh)\b/.test(t);
}

export const KNOWLEDGE_ACTIONS: AssistantAction[] = [
  {
    id: "info-thanks",
    label: "Thanks",
    toolSlug: "",
    description: "Reply to thanks.",
    params: [],
    match(text) {
      return /^(thanks|thank you|thank u|thx|ty|cheers|merci|much appreciated|nice|great|awesome|cool|parfait|super)\b/i.test(text.trim()) ? {} : null;
    },
    run() {
      return { title: "You're welcome!", blocks: [{ type: "text", text: "Happy to help. Ask me anything else, or type “help” to see what I can do." }] };
    },
  },
  {
    id: "info-greeting",
    label: "Hello",
    toolSlug: "",
    description: "Greet the user.",
    params: [],
    match(text) {
      return isGreeting(text.trim().toLowerCase()) ? {} : null;
    },
    run() {
      return {
        title: "Hi! 👋",
        blocks: [{ type: "text", text: "I'm the DevKnife assistant. Tell me what you need in plain language and I'll run the right tool — all in your browser. A few things you can ask:" }],
        examples: EXAMPLES,
      };
    },
  },
  {
    id: "info-help",
    label: "Help",
    toolSlug: "",
    description: "Explain what the assistant can do.",
    params: [],
    match(text) {
      const t = text.toLowerCase();
      return /(what can (you|u) do|what do you do|how (do|can) (i|you) (use|help)|^help\b|\bhelp me\b|\baide\b|capabilit|commandes?|que (peux|sais)[\s-]?tu|comment (ça|ca|cela) (marche|fonctionne)|how does (this|it) work|t'es capable)/.test(t)
        ? {}
        : null;
    },
    run() {
      return {
        title: "What I can do",
        blocks: [
          { type: "text", text: "I turn plain-language requests into DevKnife tools, locally. I can:" },
          { type: "list", items: [
            "Generate a secure password, or analyse one's strength",
            "Encode / decode Base64 and URLs",
            "Identify a hash (bcrypt, MD5, SHA…) or compute MD5/SHA digests",
            "Generate or inspect UUIDs (v4 / v7)",
            "Format and validate JSON",
            "Convert a color, or extract a palette from an image you attach",
            "Explain a cron expression and show its next runs",
            "Answer coding questions — git, HTTP, regex, shell, CSS, JS/TS",
          ] },
          { type: "text", text: "If GEMINI_API_KEY is set on the server, I can also answer free-form coding questions in prose." },
        ],
        examples: EXAMPLES,
      };
    },
  },
  {
    id: "info-about",
    label: "About",
    toolSlug: "",
    description: "Describe what DevKnife is.",
    params: [],
    match(text) {
      const t = text.toLowerCase();
      return /(what is (this|devknife|it|the site)|c'est quoi (ce site|devknife|[çc]a|cette)|about (this|devknife|the site)|[àa] propos|tell me about (this|devknife)|what.?s this (site|app|website)|pr[eé]sente)/.test(t) ? {} : null;
    },
    run() {
      return {
        title: `About ${siteConfig.name}`,
        blocks: [
          { type: "text", text: siteConfig.description },
          { type: "text", text: "No signup, no tracking, no servers — every tool runs entirely in your browser." },
        ],
      };
    },
  },
  {
    id: "info-tools",
    label: "Tools",
    toolSlug: "",
    description: "List how many tools exist and what they are.",
    params: [],
    match(text) {
      const t = text.toLowerCase();
      // Tolerant to typos like "how many tols" (matches tool/tols/outil within a short window).
      return /((how many|combien|number of).{0,15}(tool|tol|outil)|list (the|all)? ?tools?|what tools?|which tools?|quels? (sont (les|tes))? ?outils?|tous les outils?|all (the )?tools?|show (me )?(the )?tools?|liste des outils?)/.test(t)
        ? {}
        : null;
    },
    run() {
      const groups = toolsByCategory();
      return {
        title: `${TOOLS.length} tools across ${groups.length} categories`,
        blocks: [
          {
            type: "list",
            items: groups.map((g) => `${g.category.label}: ${g.tools.map((tool) => tool.name).join(", ")}`),
          },
          { type: "text", text: "Press ⌘K / Ctrl-K to jump to any of them." },
        ],
        actions: [{ label: "Open search (⌘K)", command: "search" }],
      };
    },
  },
  {
    id: "info-author",
    label: "Author",
    toolSlug: "",
    description: "Say who created the site.",
    params: [],
    match(text) {
      const t = text.toLowerCase();
      return /(who (created|made|built|develop|owns?|is behind|did (this|it))|qui a (cr[eé]+|fait|d[eé]velopp|con[cç]u|b[aâ]ti)|cr[eé]ateur|who.?s behind|author|auteur|owner|propri[eé]taire|made by|built by|developer of)/.test(t)
        ? {}
        : null;
    },
    run() {
      const url: string = siteConfig.authors[0]?.url ?? "";
      const names = siteConfig.authors.map((a) => a.name).join(" & ");
      return {
        title: `Built by ${names}`,
        blocks: [{ type: "text", text: `${siteConfig.name} was created by ${names}.` }],
        actions: url && url !== "#" ? [{ label: "View profile", href: url }] : undefined,
      };
    },
  },
  {
    id: "info-ai",
    label: "AI",
    toolSlug: "",
    description: "Explain which AI the assistant uses.",
    params: [],
    match(text) {
      const t = text.toLowerCase();
      // Identity / AI questions: "what ai are you", "are you a bot", "which model", "who made you"…
      return /(which|what|whose|whats|qu[eé]l)\s+(?:ai|a\.?i\.?|assistant|model|mod[eè]le|llm|gemini|bot|intelligence)|(are|is|est|youre?|you\s+are)\s+(you|this|it|devknife|the site|the assistant)\s+(an?|a|un)?\s*(ai|bot|robot|assistant|model)|(ai|model|mod[eè]le|llm|gemini|bot)\s+(you|that|powers|drives|runs|behind|are you|is this|do you use|you (use|run))|(which|what|which one)\s+(ai|model|llm|gemini|bot)\s+(powers|drives|runs|are you|do you|you (use|run))|powered by (what|which|whose)|who (are|made|built|created) you|do you (have a name|know who you are)|your (name|identity)|what are you/i.test(t)
        ? {}
        : null;
    },
    run() {
      return {
        title: "I'm the DevKnife assistant",
        blocks: [
          {
            type: "text",
            text: "I'm DevKnife's built-in assistant — a friendly router first: most of what I do is running your tools locally, right in your browser. For the free-form coding questions, I lean on Google's Gemini (via a server-side proxy, so your key never leaves the server).",
          },
          { type: "text", text: "Every tool's input stays on your machine. Only free-form questions sent to Gemini leave it, and only when a key is configured." },
        ],
      };
    },
  },
  {
    id: "info-theme",
    label: "Theme",
    toolSlug: "",
    description: "Explain and offer to switch light/dark theme.",
    params: [],
    match(text) {
      const t = text.toLowerCase();
      return /(light mode|dark mode|night mode|day mode|mode (clair|sombre|nuit|jour)|(change|switch|toggle|basculer|passer|mettre|turn).{0,20}(theme|th[eè]me|mode|dark|light|clair|sombre|night|day)|dark theme|light theme|th[eè]me (clair|sombre))/.test(t)
        ? { wants: /light|clair|day|jour/.test(t) ? "light" : /dark|sombre|night|nuit/.test(t) ? "dark" : "" }
        : null;
    },
    run(p) {
      const wants = typeof p.wants === "string" ? p.wants : "";
      return {
        title: "Theme",
        blocks: [{ type: "text", text: "You can switch theme from the sun/moon button in the top bar — or right here:" }],
        actions:
          wants === "light"
            ? [{ label: "Switch to light", command: "light" }]
            : wants === "dark"
              ? [{ label: "Switch to dark", command: "dark" }]
              : [
                  { label: "Light", command: "light" },
                  { label: "Dark", command: "dark" },
                ],
      };
    },
  },
  {
    id: "info-search",
    label: "Search",
    toolSlug: "",
    description: "Explain how to search for tools.",
    params: [],
    match(text) {
      const t = text.toLowerCase();
      return /((how|where|who).{0,20}(search|find|cherch|trouv)|search (for )?(a )?tools?|find a tool|command palette|cmd ?\+? ?k|ctrl ?\+? ?k|raccourci|shortcut|comment (chercher|rechercher|trouver))/.test(t)
        ? {}
        : null;
    },
    run() {
      return {
        title: "Searching tools",
        blocks: [{ type: "text", text: "Press ⌘K (Mac) or Ctrl-K (Windows/Linux) anywhere to open the command palette and fuzzy-search every tool. There's also a search box in the header and sidebar." }],
        actions: [{ label: "Open search (⌘K)", command: "search" }],
      };
    },
  },
  {
    id: "info-privacy",
    label: "Privacy",
    toolSlug: "",
    description: "Explain the privacy / offline model.",
    params: [],
    match(text) {
      const t = text.toLowerCase();
      return /(privacy|private|tracking|tracker|analytics|offline|hors[\s-]?ligne|is (my|the) data (safe|stored|sent)|where.{0,10}data go|mes donn[eé]es|my data|cookies?|serveur|do you (store|track|send)|s[eé]curis)/.test(t)
        ? {}
        : null;
    },
    run() {
      return {
        title: "Your data stays with you",
        blocks: [{ type: "text", text: "Every tool runs locally in your browser: no analytics, no cookies, no accounts. Tool input never leaves your machine. The only exception is optional free-form AI answers — when a GEMINI_API_KEY is configured, those messages go to Google's Gemini API." }],
      };
    },
  },
];

export const KNOWLEDGE_IDS = KNOWLEDGE_ACTIONS.map((a) => a.id);
