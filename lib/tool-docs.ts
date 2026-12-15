/**
 * "How it works" content for each tool. Rendered on the server so it is
 * indexable. Inline `backticks` are rendered as code.
 */

export interface DocSection {
  heading: string;
  body: string[];
}

export const TOOL_DOCS: Record<string, DocSection[]> = {
  "hash-identifier": [
    {
      heading: "Identifying by format, not by reversing",
      body: [
        "A hash leaks nothing about its input, but it does advertise *how* it was made. bcrypt begins with `$2b$`, Argon2 with `$argon2id$`, Unix sha512crypt with `$6$`; bare digests are recognisable by length and alphabet (MD5 is 32 hex characters, SHA-256 is 64). This tool matches those shapes and names the algorithm, its parameters, and whether it carries a salt.",
        "Some lengths are ambiguous — a 32-character hex string could be MD5, NTLM or MD4 — so the tool lists the likely candidates in order rather than guessing one.",
      ],
    },
    {
      heading: "Why a hash can't become text again",
      body: [
        "Hash functions are deliberately one-way: they map inputs of any size onto a fixed-size digest, throwing information away in the process. No inverse function exists. The only way anyone ever \"gets the password\" is to guess candidates, hash each one, and look for a match.",
        "Password hashes make even that infeasible. They add a random *salt* (so precomputed tables are useless) and are intentionally *slow* — bcrypt's cost factor and Argon2's memory cost mean each guess takes real time and memory. No offline AI model changes this; there is simply nothing to decode.",
      ],
    },
    {
      heading: "What you can do instead",
      body: [
        "If the hash is from your own application and you have a password to test, *verify* it: hash the candidate with the same algorithm, salt and parameters and compare — `bcrypt.compare(candidate, hash)` does exactly this. That confirms a password you already hold without ever revealing one you don't.",
        "If you've forgotten a password a hash protects, the real fix is to reset it, not to recover it.",
      ],
    },
  ],
  jwt: [
    {
      heading: "Anatomy of a JWT",
      body: [
        "A JSON Web Token (RFC 7519) is three Base64URL-encoded segments joined by dots: `header.payload.signature`. The header names the signing algorithm (`alg`), the payload carries the claims, and the signature proves that the first two segments were not tampered with.",
        "Decoding is just Base64URL → UTF-8 → `JSON.parse`. That is why you should never put secrets in a JWT payload: anyone holding the token can read it. The signature provides integrity, not confidentiality.",
      ],
    },
    {
      heading: "Signing and verifying",
      body: [
        "For HS256/384/512 the signature is `HMAC-SHA(secret, base64url(header) + \".\" + base64url(payload))`. This tool computes it with the browser's native Web Crypto API (`crypto.subtle.importKey` + `sign` / `verify`) — your secret never leaves the page.",
        "Asymmetric algorithms (RS256, ES256, EdDSA) are decoded and displayed, but verifying them requires the issuer's public key, which is normally fetched from a JWKS endpoint.",
      ],
    },
    {
      heading: "Time-based claims",
      body: [
        "`exp` (expiry), `nbf` (not before) and `iat` (issued at) are NumericDate values: seconds since the Unix epoch — not milliseconds. The decoder converts them to your local time and flags tokens that are expired or not yet valid.",
      ],
    },
  ],
  "hash-generator": [
    {
      heading: "What a hash function does",
      body: [
        "A cryptographic hash maps input of any size to a fixed-size digest. The same input always gives the same output, a one-bit change produces a completely different digest (the avalanche effect), and it is infeasible to find the input from the digest.",
        "Text is first converted to bytes with `TextEncoder` (UTF-8), so `é` hashes as the two bytes `C3 A9` — the same result you get from `sha256sum` on a UTF-8 file.",
      ],
    },
    {
      heading: "Implementation",
      body: [
        "SHA-1, SHA-256 and SHA-512 are computed with `crypto.subtle.digest`, the browser's native, constant-time implementation. Web Crypto intentionally does not offer MD5, so MD5 is implemented here directly from RFC 1321 (64 rounds of add-rotate-xor over 512-bit blocks).",
        "Files are read into an `ArrayBuffer` locally with the File API. Nothing is uploaded anywhere.",
      ],
    },
    {
      heading: "Which one should I use?",
      body: [
        "MD5 and SHA-1 have practical collision attacks: use them only as non-security checksums. SHA-256 is the default choice for integrity checks and signatures. For storing passwords, don't use any of these directly — use a slow, salted KDF such as Argon2id, scrypt or bcrypt.",
      ],
    },
  ],
  password: [
    {
      heading: "Entropy, honestly estimated",
      body: [
        "Naive entropy is `length × log2(pool size)`, where the pool is the set of character classes you used (26 lowercase, 26 uppercase, 10 digits, 33 symbols). But attackers don't brute-force blindly: they try leaked password lists, dictionary words with leetspeak substitutions, keyboard walks, repeats and dates first.",
        "This checker detects those patterns and counts each character that belongs to one as ~1.5 bits instead of the full per-character value — so `P@ssw0rd2024!` scores far lower than its length suggests.",
      ],
    },
    {
      heading: "Crack-time estimates",
      body: [
        "On average an attacker finds a password after searching half the keyspace: `2^(entropy − 1)` guesses. That count is divided by guesses-per-second for three scenarios: a rate-limited online login, an offline attack on a slow hash like bcrypt, and an offline attack on a fast unsalted hash with a GPU rig.",
      ],
    },
    {
      heading: "Secure generation",
      body: [
        "Passwords are generated with `crypto.getRandomValues`, never `Math.random`. Each index uses rejection sampling to avoid modulo bias, at least one character from every selected set is guaranteed, and the result is Fisher–Yates shuffled so those guaranteed characters don't sit at predictable positions.",
      ],
    },
  ],
  base64: [
    {
      heading: "How Base64 works",
      body: [
        "Base64 takes 3 bytes (24 bits) at a time and splits them into four 6-bit groups, each mapped to one of 64 printable characters. Output is ~33% larger than the input; `=` padding fills the last group when the input length isn't a multiple of 3.",
        "URL-safe Base64 (Base64URL, used by JWTs) swaps `+` and `/` for `-` and `_` and usually drops the padding.",
      ],
    },
    {
      heading: "Why UTF-8 handling matters",
      body: [
        "The browser's `btoa()` only accepts characters in the Latin-1 range — `btoa(\"✓\")` throws. This tool first encodes text to UTF-8 bytes with `TextEncoder`, then Base64-encodes the bytes. Decoding reverses this with a strict `TextDecoder` that reports invalid UTF-8 instead of silently inserting replacement characters.",
      ],
    },
    {
      heading: "Auto-detection and files",
      body: [
        "In Auto mode the input is treated as Base64 if it only uses the Base64 alphabet, has a valid length, and decodes to valid, mostly printable UTF-8. Otherwise it is encoded.",
        "The File tab reads files locally with the File API. When decoding, the file type is sniffed from its magic bytes (PNG, JPEG, PDF, ZIP…) so the download gets the right extension.",
      ],
    },
  ],
  "url-encoder": [
    {
      heading: "Percent-encoding",
      body: [
        "URLs may only contain a limited set of ASCII characters. Everything else is converted to UTF-8 bytes and each byte is written as `%XX`. A space becomes `%20`, `é` becomes `%C3%A9`.",
      ],
    },
    {
      heading: "Component vs. full URL",
      body: [
        "Component mode uses `encodeURIComponent`, which also escapes reserved characters like `/ ? & = #`. Use it for a single query value or path segment.",
        "Full URL mode uses `encodeURI`, which leaves those structural characters intact so the URL still works. Encoding a whole URL with the component function would break it — a classic bug.",
      ],
    },
    {
      heading: "Form encoding and parsing",
      body: [
        "HTML forms (`application/x-www-form-urlencoded`) encode spaces as `+`, which `decodeURIComponent` does not understand — enable “Treat + as space” for those. The breakdown panel uses the WHATWG `URL` and `URLSearchParams` APIs, the same parser the browser uses for navigation.",
      ],
    },
  ],
  "json-formatter": [
    {
      heading: "Validation with precise errors",
      body: [
        "Valid input is parsed with the native `JSON.parse`. When parsing fails, error messages differ wildly between browsers, so a small strict scanner walks the input to find the exact line and column, and explains the problem — trailing commas, single quotes, unescaped newlines, leading zeros and so on.",
      ],
    },
    {
      heading: "Formatting",
      body: [
        "Formatting re-serializes the parsed value with `JSON.stringify(value, null, indent)`; minifying uses no indent. Sorting keys produces canonical output, which makes two documents easier to compare by eye or with a text diff.",
      ],
    },
    {
      heading: "Structural diff",
      body: [
        "A text diff of two JSON files reports noise: reordered keys, different indentation. The structural diff compares parsed values instead. Objects are compared key-by-key (so key order is ignored), arrays index-by-index, and every difference is reported with its path, e.g. `$.user.roles[1]`.",
      ],
    },
  ],
  "diff-checker": [
    {
      heading: "The diff algorithm",
      body: [
        "Diffs are computed with the jsdiff library's implementation of Myers' O(ND) algorithm — the same family used by `git diff`. It finds the shortest edit script: the fewest line insertions and deletions that turn the left text into the right one.",
      ],
    },
    {
      heading: "Side-by-side alignment",
      body: [
        "The edit script is a sequence of unchanged, removed and added blocks. When a removed block is immediately followed by an added block, the lines are paired up as modifications and shown on the same row; leftover lines get an empty cell on the other side.",
        "For paired lines, an optional second pass diffs the two lines by word or character to highlight exactly what changed inside the line.",
      ],
    },
    {
      heading: "Options",
      body: [
        "Ignore whitespace treats lines that differ only in spacing as equal. Ignore case compares lines case-insensitively. Normalize JSON parses both sides, sorts keys and pretty-prints them before diffing, removing formatting noise.",
      ],
    },
  ],
  "regex-tester": [
    {
      heading: "JavaScript regex semantics",
      body: [
        "Patterns use the browser's own `RegExp` engine, so results match exactly what your JavaScript code will do. Flags: `g` global, `i` case-insensitive, `m` multiline anchors, `s` dot matches newlines, `u` Unicode, `y` sticky.",
        "Matches are found with repeated `exec()` calls. Zero-length matches (like `^` or `\\b`) would loop forever, so the tester advances `lastIndex` by one after each empty match — the same thing `String.prototype.matchAll` does.",
      ],
    },
    {
      heading: "Safe from catastrophic backtracking",
      body: [
        "Patterns like `(a+)+$` can take exponential time on certain inputs (ReDoS). To keep the page responsive, matching runs in a Web Worker with a time limit. If the worker doesn't answer in time it is terminated and you get a warning instead of a frozen tab.",
      ],
    },
    {
      heading: "Groups and replacement",
      body: [
        "Numbered groups `( )` and named groups `(?<name> )` are listed per match. The replacement preview uses `String.prototype.replace`, so `$1`, `$<name>`, `$&` and `$$` work as they do in code.",
      ],
    },
  ],
  "markdown-preview": [
    {
      heading: "Rendering pipeline",
      body: [
        "Markdown is parsed by `react-markdown` (built on the unified/remark ecosystem) into a syntax tree, extended with `remark-gfm` for GitHub-flavored features: tables, task lists, strikethrough and autolinks. Code blocks are highlighted by `rehype-highlight`.",
      ],
    },
    {
      heading: "Safe by default",
      body: [
        "The tree is rendered to React elements rather than injected as an HTML string, and raw HTML in the source is not executed. Pasting untrusted Markdown can't run scripts on the page.",
      ],
    },
    {
      heading: "Exporting",
      body: [
        "Copy HTML grabs the rendered markup from the preview pane, ready to paste into a CMS or email. Your draft is saved in this browser's localStorage only.",
      ],
    },
  ],
  "uuid-generator": [
    {
      heading: "Version 4: random",
      body: [
        "A v4 UUID is 122 random bits plus 6 fixed bits marking the version and variant. Generated with `crypto.randomUUID()`, the chance of a collision is negligible: you'd need to generate about 2.7 quintillion UUIDs for a 50% chance of a single duplicate.",
      ],
    },
    {
      heading: "Version 7: time-ordered",
      body: [
        "v7 (RFC 9562) puts a 48-bit Unix millisecond timestamp in the first bits, followed by random data. IDs sort by creation time, which keeps B-tree database indexes compact compared to random v4 keys.",
        "When many v7 UUIDs are generated within the same millisecond, this generator uses the RFC's monotonic counter method: the 12-bit `rand_a` field is incremented, so bulk output remains strictly sortable.",
      ],
    },
    {
      heading: "Inspector",
      body: [
        "The version is the first hex digit of the third group, and the variant is encoded in the top bits of the fourth group. For v7 (and v1) the inspector decodes the embedded timestamp.",
      ],
    },
  ],
  "api-mocker": [
    {
      heading: "Describing a shape",
      body: [
        "Write a JSON template where each string value is a generator token: a shorthand like `email` or `uuid`, any faker method path like `person.jobTitle` or `number.int({\"min\":1,\"max\":10})`, or a template string mixing text and tokens such as `\"{{person.firstName}} from {{location.city}}\"`.",
        "Arrays repeat their first element: `[\"word\", 3]` gives 3 items, `[\"word\", 1, 5]` gives 1–5 items. `{\"$pick\": [\"a\", \"b\"]}` chooses one value. Numbers, booleans and `null` are kept as-is; prefix a string with `=` to keep it literal.",
      ],
    },
    {
      heading: "Realistic, reproducible data",
      body: [
        "Values come from faker.js, which ships locale-aware datasets for names, addresses, products and more. Typed methods keep their types — `number.int` returns a number, dates become ISO-8601 strings. Set a seed to get the same dataset every time, which is ideal for snapshot tests.",
      ],
    },
    {
      heading: "Exports",
      body: [
        "Download the result as a `.json` fixture, copy a `curl` command that POSTs it to your endpoint, or copy a `fetch` mock snippet you can drop into a prototype to stub the API until the backend exists.",
      ],
    },
  ],
  "cron-parser": [
    {
      heading: "The five fields",
      body: [
        "Standard cron has five space-separated fields: minute, hour, day of month, month and day of week. Each accepts `*` (any), single values, ranges `1-5`, lists `1,15,30` and steps `*/15` or `0-30/10`. Months and weekdays also accept names like `JAN` or `MON`; both `0` and `7` mean Sunday.",
        "Macros like `@daily`, `@hourly` and `@weekly` are expanded to their five-field equivalents.",
      ],
    },
    {
      heading: "The day-of-month / day-of-week quirk",
      body: [
        "When both day fields are restricted, cron runs when either matches — `0 0 13 * FRI` fires on every 13th and on every Friday, not only on Friday the 13th. This parser follows that classic Vixie-cron behaviour.",
      ],
    },
    {
      heading: "Computing the next runs",
      body: [
        "The expression is parsed into sets of allowed values, then a cursor walks forward from now. Instead of checking every minute, it skips whole months, days and hours that cannot match, so even sparse schedules like `0 0 29 2 *` (leap days) resolve instantly. The English description is generated with cronstrue.",
      ],
    },
  ],
  "color-tool": [
    {
      heading: "Color models",
      body: [
        "HEX and RGB describe a color by its red, green and blue channels (0–255). HSL and HSV re-map the same RGB cube into hue (angle on the color wheel), saturation and lightness/value, which is far more intuitive for building palettes. All conversions are implemented as straightforward math — no libraries.",
      ],
    },
    {
      heading: "Contrast and accessibility",
      body: [
        "Contrast uses the WCAG 2 formula: relative luminance of each color (after gamma-decoding the sRGB channels), then `(L1 + 0.05) / (L2 + 0.05)`. 4.5:1 passes AA for body text, 3:1 for large text, and 7:1 passes AAA.",
      ],
    },
    {
      heading: "Palettes from math and from images",
      body: [
        "Harmonies rotate the hue around the wheel by fixed angles (180° complementary, 120° triadic…). The shade scale mixes the seed toward white and near-black in Tailwind-style 50–950 steps.",
        "Image extraction draws your image onto an off-screen canvas, samples up to ~6,000 pixels and clusters them with k-means (k-means++ initialization). Each swatch is a cluster center, sorted by how much of the image it covers. The image never leaves your browser.",
      ],
    },
  ],
};
