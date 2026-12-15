/**
 * Password strength estimation + secure generation.
 *
 * The estimator starts from the naive "pool size ^ length" entropy, then
 * discounts characters that are part of predictable structure: common
 * passwords, dictionary words (incl. leetspeak), keyboard/alphabet sequences,
 * repeats and years. It is a heuristic: it can't recognise every word or
 * passphrase scheme, so treat the score as an estimate, not a guarantee.
 */

const COMMON_PASSWORDS = [
  "123456", "password", "123456789", "12345678", "12345", "qwerty", "abc123", "football", "1234567",
  "monkey", "111111", "letmein", "1234", "1234567890", "dragon", "baseball", "sunshine", "iloveyou",
  "trustno1", "princess", "adobe123", "123123", "welcome", "login", "admin", "qwerty123", "solo",
  "1q2w3e4r", "master", "666666", "photoshop", "1qaz2wsx", "qwertyuiop", "ashley", "mustang", "121212",
  "starwars", "654321", "bailey", "access", "flower", "555555", "passw0rd", "shadow", "lovely", "7777777",
  "michael", "superman", "696969", "hello", "charlie", "888888", "hottie", "freedom", "aa123456",
  "qazwsx", "ninja", "azerty", "loveme", "whatever", "donald", "batman", "zaq1zaq1", "000000", "password1",
  "password123", "admin123", "root", "toor", "changeme", "secret", "test", "guest", "default",
];

const COMMON_WORDS = [
  "password", "admin", "love", "dragon", "monkey", "letmein", "welcome", "qwerty", "master", "hello",
  "secret", "summer", "winter", "spring", "autumn", "football", "baseball", "soccer", "hockey", "shadow",
  "sunshine", "princess", "flower", "iloveyou", "superman", "batman", "freedom", "angel", "money", "login",
  "user", "test", "guest", "root", "god", "pass", "abc", "computer", "internet", "server", "google",
  "apple", "orange", "banana", "cheese", "pepper", "tiger", "lion", "jordan", "michael", "jessica",
  "thomas", "london", "paris", "berlin", "matrix", "starwars", "pokemon", "minecraft", "killer", "hunter",
];

const SEQUENCES = [
  "abcdefghijklmnopqrstuvwxyz",
  "01234567890",
  "qwertyuiop",
  "asdfghjkl",
  "zxcvbnm",
  "1qaz2wsx3edc",
];

const LEET: Record<string, string> = { "@": "a", "4": "a", "0": "o", "1": "i", "!": "i", "3": "e", "$": "s", "5": "s", "7": "t", "+": "t" };

export interface CharClasses {
  lower: boolean;
  upper: boolean;
  digits: boolean;
  symbols: boolean;
  other: boolean;
}

export interface StrengthResult {
  entropy: number;
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  poolSize: number;
  classes: CharClasses;
  warnings: string[];
  suggestions: string[];
  crackTimes: { label: string; guessesPerSecond: number; seconds: number }[];
}

export const ATTACK_SCENARIOS = [
  { label: "Online, rate-limited", guessesPerSecond: 10 },
  { label: "Offline, slow hash (bcrypt)", guessesPerSecond: 1e4 },
  { label: "Offline, fast hash (GPU rig)", guessesPerSecond: 1e10 },
];

function classesOf(password: string): CharClasses {
  return {
    lower: /[a-z]/.test(password),
    upper: /[A-Z]/.test(password),
    digits: /[0-9]/.test(password),
    symbols: /[!-/:-@[-`{-~ ]/.test(password),
    // eslint-disable-next-line no-control-regex
    other: /[^\x00-\x7F]/.test(password),
  };
}

function poolSizeOf(c: CharClasses): number {
  return (c.lower ? 26 : 0) + (c.upper ? 26 : 0) + (c.digits ? 10 : 0) + (c.symbols ? 33 : 0) + (c.other ? 100 : 0);
}

export function analyzePassword(password: string): StrengthResult {
  const classes = classesOf(password);
  const poolSize = poolSizeOf(classes);
  const chars = Array.from(password);
  const warnings: string[] = [];
  const suggestions: string[] = [];

  if (chars.length === 0) {
    return {
      entropy: 0, score: 0, label: "—", poolSize: 0, classes, warnings, suggestions,
      crackTimes: ATTACK_SCENARIOS.map((s) => ({ ...s, seconds: 0 })),
    };
  }

  const lower = password.toLowerCase();
  const deleet = Array.from(lower).map((ch) => LEET[ch] ?? ch).join("");
  // Bits per character; weak characters (part of a pattern) are downgraded.
  const bitsPerChar = Math.log2(Math.max(poolSize, 2));
  const weak = new Array<boolean>(chars.length).fill(false);
  const markWeak = (start: number, length: number) => {
    for (let i = start; i < start + length && i < weak.length; i++) weak[i] = true;
  };

  let entropy: number;
  const commonIndex = COMMON_PASSWORDS.indexOf(lower);
  const commonLeetIndex = COMMON_PASSWORDS.indexOf(deleet);
  if (commonIndex >= 0 || commonLeetIndex >= 0) {
    warnings.push("This is one of the most commonly used passwords.");
    const rank = Math.max(commonIndex, commonLeetIndex) + 1;
    entropy = Math.log2(rank + 1) + (commonIndex < 0 ? 2 : 0);
  } else {
    // Dictionary words (also after undoing leetspeak substitutions)
    let foundWord = false;
    for (const word of COMMON_WORDS) {
      let idx = deleet.indexOf(word);
      while (idx >= 0) {
        markWeak(idx, word.length);
        foundWord = true;
        idx = deleet.indexOf(word, idx + 1);
      }
    }
    if (foundWord) warnings.push("Contains common words — attackers try dictionaries (and leetspeak) first.");

    // Sequences like "abcd", "1234", "qwer" — forwards and backwards
    let foundSeq = false;
    for (let i = 0; i < lower.length - 2; i++) {
      const tri = lower.slice(i, i + 3);
      for (const seq of SEQUENCES) {
        if (seq.includes(tri) || seq.includes(Array.from(tri).reverse().join(""))) {
          markWeak(i, 3);
          foundSeq = true;
        }
      }
    }
    if (foundSeq) warnings.push("Contains sequences like “abc”, “123” or keyboard rows.");

    // Repeated characters (aaa) and repeated chunks (abcabc)
    const repeat = /(.)\1{2,}/g;
    let m: RegExpExecArray | null;
    let foundRepeat = false;
    while ((m = repeat.exec(lower)) !== null) {
      markWeak(m.index + 1, m[0].length - 1);
      foundRepeat = true;
    }
    const chunk = /(.{2,})\1+/g;
    while ((m = chunk.exec(lower)) !== null) {
      markWeak(m.index + m[1].length, m[0].length - m[1].length);
      foundRepeat = true;
    }
    if (foundRepeat) warnings.push("Contains repeated characters or patterns.");

    // Years
    const years = /(19|20)\d{2}/g;
    let foundYear = false;
    while ((m = years.exec(lower)) !== null) {
      markWeak(m.index, 4);
      foundYear = true;
    }
    if (foundYear) warnings.push("Contains a year — dates are easy to guess.");

    entropy = 0;
    for (let i = 0; i < chars.length; i++) entropy += weak[i] ? 1.5 : bitsPerChar;
  }

  entropy = Math.max(0, Math.round(entropy * 10) / 10);

  if (chars.length < 12) suggestions.push("Use at least 12 characters — length matters more than complexity.");
  const classCount = Object.values(classes).filter(Boolean).length;
  if (classCount < 3) suggestions.push("Mix in more character types (upper, lower, digits, symbols).");
  if (warnings.length > 0) suggestions.push("Avoid words, names, dates and keyboard patterns.");
  if (entropy < 60) suggestions.push("Consider a random passphrase of 4–6 unrelated words.");

  let score: StrengthResult["score"];
  let label: string;
  if (entropy < 28) [score, label] = [0, "Very weak"];
  else if (entropy < 40) [score, label] = [1, "Weak"];
  else if (entropy < 60) [score, label] = [2, "Fair"];
  else if (entropy < 80) [score, label] = [3, "Strong"];
  else [score, label] = [4, "Very strong"];

  // Average case: attacker finds it after searching half the space.
  const guesses = Math.pow(2, Math.max(entropy - 1, 0));
  const crackTimes = ATTACK_SCENARIOS.map((s) => ({ ...s, seconds: guesses / s.guessesPerSecond }));

  return { entropy, score, label, poolSize, classes, warnings, suggestions, crackTimes };
}

/* ---------------------------------- generator --------------------------------- */

export const CHARSETS = {
  lower: "abcdefghijklmnopqrstuvwxyz",
  upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  digits: "0123456789",
  symbols: "!@#$%^&*()-_=+[]{};:,.<>/?~",
} as const;

export type CharsetKey = keyof typeof CHARSETS;

const AMBIGUOUS = new Set(Array.from("Il1O0o|`'\";:,."));

/** Unbiased random integer in [0, max) using rejection sampling. */
export function secureRandomInt(max: number): number {
  if (max <= 0) throw new Error("max must be positive");
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  let value: number;
  do {
    crypto.getRandomValues(buf);
    value = buf[0];
  } while (value >= limit);
  return value % max;
}

export interface GeneratorOptions {
  length: number;
  sets: Record<CharsetKey, boolean>;
  excludeAmbiguous: boolean;
}

export function buildPool(options: GeneratorOptions): string[][] {
  return (Object.keys(CHARSETS) as CharsetKey[])
    .filter((k) => options.sets[k])
    .map((k) => Array.from(CHARSETS[k]).filter((ch) => !options.excludeAmbiguous || !AMBIGUOUS.has(ch)));
}

export function generatePassword(options: GeneratorOptions): string {
  const groups = buildPool(options).filter((g) => g.length > 0);
  if (groups.length === 0) return "";
  const all = groups.flat();
  const out: string[] = [];
  // Guarantee at least one character from every selected set...
  for (const group of groups) {
    if (out.length < options.length) out.push(group[secureRandomInt(group.length)]);
  }
  // ...fill the rest from the full pool...
  while (out.length < options.length) out.push(all[secureRandomInt(all.length)]);
  // ...then Fisher–Yates shuffle so the guaranteed chars aren't predictably placed.
  for (let i = out.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out.join("");
}

export function generatorEntropy(options: GeneratorOptions): number {
  const size = buildPool(options).flat().length;
  return size > 0 ? Math.round(options.length * Math.log2(size) * 10) / 10 : 0;
}
