/**
 * Hash & token identification by format alone.
 *
 * This inspects the *shape* of a string — prefixes, length, alphabet — to name
 * the algorithm that produced it. It never attempts to reverse anything:
 * cryptographic hashes are one-way, and the password hashes below are salted
 * and deliberately slow precisely so they cannot be turned back into text.
 */

export type HashCategory = "password-hash" | "digest" | "token" | "encoding";

export interface HashMatch {
  name: string;
  confidence: "definite" | "likely" | "possible";
  category: HashCategory;
  /** Approximate output size in bits, where meaningful. */
  bits?: number;
  /** Does the format carry its own salt? */
  salted: boolean;
  /** One-line, plain-English note. */
  note: string;
  /** How you would legitimately check a candidate value against it. */
  verify: string;
}

const HEX = /^[0-9a-fA-F]+$/;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
const BASE64URL = /^[A-Za-z0-9_-]+$/;

const CONFIRM_PASSWORD =
  "Check a candidate by hashing it with the same algorithm, salt and parameters and comparing — never by reversing.";

/** Modular Crypt Format: `$id$...` used by Unix crypt(3) and friends. */
function identifyCrypt(input: string): HashMatch | null {
  const bcrypt = /^\$2[abxy]\$(\d{2})\$[./A-Za-z0-9]{53}$/.exec(input);
  if (bcrypt) {
    return {
      name: "bcrypt",
      confidence: "definite",
      category: "password-hash",
      salted: true,
      note: `Blowfish-based password hash with a work factor of ${bcrypt[1]} (2^${bcrypt[1]} rounds). Salt and cost are stored in the string itself.`,
      verify: "Use bcrypt.compare(candidate, hash) — it re-hashes the candidate with the embedded salt and cost. " + CONFIRM_PASSWORD,
    };
  }
  const argon = /^\$(argon2(?:id|i|d))\$/.exec(input);
  if (argon) {
    return {
      name: `Argon2${argon[1].slice(6)}`,
      confidence: "definite",
      category: "password-hash",
      salted: true,
      note: "Memory-hard password hash (winner of the Password Hashing Competition). Parameters (memory, iterations, parallelism) and salt are encoded in the string.",
      verify: "Use an Argon2 library's verify(hash, candidate). " + CONFIRM_PASSWORD,
    };
  }
  const simple: Record<string, [string, string]> = {
    "1": ["md5crypt", "Legacy Unix MD5-based crypt. Weak by modern standards."],
    "5": ["sha256crypt", "Unix SHA-256 crypt, with a configurable round count."],
    "6": ["sha512crypt", "Unix SHA-512 crypt, the common default on modern Linux /etc/shadow."],
    "7": ["scrypt", "Memory-hard password hash."],
    y: ["yescrypt", "Memory-hard password hash, the default on recent Debian/Ubuntu."],
  };
  const m = /^\$([1567y])\$/.exec(input);
  if (m) {
    const [name, note] = simple[m[1]];
    return { name, confidence: "definite", category: "password-hash", salted: true, note, verify: CONFIRM_PASSWORD };
  }
  if (/^\$pbkdf2(-sha\d+)?\$/.test(input)) {
    return {
      name: "PBKDF2",
      confidence: "definite",
      category: "password-hash",
      salted: true,
      note: "Key-stretching password hash (passlib format). Iteration count and salt are embedded.",
      verify: CONFIRM_PASSWORD,
    };
  }
  return null;
}

/** Hex digests, keyed by length. Several algorithms share a length, hence the lists. */
const HEX_LENGTHS: Record<number, { names: string[]; bits: number; category: HashCategory; note: string }> = {
  8: { names: ["CRC-32", "Adler-32"], bits: 32, category: "digest", note: "A 32-bit checksum for detecting accidental corruption — not a cryptographic hash." },
  16: { names: ["MySQL 3.23 (old)"], bits: 64, category: "password-hash", note: "The pre-4.1 MySQL password hash. Very weak." },
  32: { names: ["MD5", "NTLM", "MD4"], bits: 128, category: "digest", note: "128-bit digest. MD5 is broken for security; an all-caps 32-hex value is often an NTLM hash instead." },
  40: { names: ["SHA-1"], bits: 160, category: "digest", note: "160-bit digest. Collision attacks are practical — avoid for new designs." },
  56: { names: ["SHA-224", "SHA3-224"], bits: 224, category: "digest", note: "224-bit SHA-2/SHA-3 digest." },
  64: { names: ["SHA-256", "SHA3-256", "BLAKE2s"], bits: 256, category: "digest", note: "256-bit digest — the modern default for integrity and signatures." },
  96: { names: ["SHA-384", "SHA3-384"], bits: 384, category: "digest", note: "384-bit SHA-2/SHA-3 digest." },
  128: { names: ["SHA-512", "SHA3-512", "BLAKE2b", "Whirlpool"], bits: 512, category: "digest", note: "512-bit digest." },
};

export function identifyHash(raw: string): HashMatch[] {
  const input = raw.trim();
  if (input === "") return [];
  const matches: HashMatch[] = [];

  const crypt = identifyCrypt(input);
  if (crypt) matches.push(crypt);

  // Django: algorithm$iterations$salt$hash
  if (/^(pbkdf2_sha\d+|argon2|bcrypt(_sha256)?|scrypt)\$/.test(input)) {
    matches.push({
      name: "Django password hash",
      confidence: "definite",
      category: "password-hash",
      salted: true,
      note: "Django's formatted password hash: algorithm, iterations, salt and digest joined by `$`.",
      verify: "Use Django's check_password(candidate, hash). " + CONFIRM_PASSWORD,
    });
  }

  // MySQL 4.1+ : '*' + 40 uppercase hex
  if (/^\*[0-9A-F]{40}$/.test(input)) {
    matches.push({
      name: "MySQL 4.1+ (SHA-1 of SHA-1)",
      confidence: "definite",
      category: "password-hash",
      salted: false,
      note: "Double-SHA-1 of the password, prefixed with `*`. Unsalted.",
      verify: "Compute '*' + SHA1(SHA1(candidate)) in uppercase and compare.",
    });
  }

  // JWT
  if (/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/.test(input) && input.startsWith("eyJ")) {
    matches.push({
      name: "JSON Web Token (JWT)",
      confidence: "definite",
      category: "token",
      salted: false,
      note: "Not a hash — a signed, Base64URL-encoded token. The header and payload are readable.",
      verify: "Open it in the JWT tool to decode and verify its signature.",
    });
  }

  // UUID
  if (/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(input)) {
    matches.push({
      name: "UUID / GUID",
      confidence: "definite",
      category: "token",
      salted: false,
      note: "A 128-bit identifier, not a hash.",
      verify: "Open it in the UUID tool to read its version and timestamp.",
    });
  }

  // Bare hex digests
  if (HEX.test(input) && HEX_LENGTHS[input.length]) {
    const info = HEX_LENGTHS[input.length];
    info.names.forEach((name, i) => {
      matches.push({
        name,
        confidence: i === 0 ? (info.names.length > 1 ? "likely" : "definite") : "possible",
        category: info.category,
        bits: info.bits,
        salted: false,
        note: info.note,
        verify:
          info.category === "digest"
            ? "Hash a candidate input with this algorithm and compare the digests."
            : CONFIRM_PASSWORD,
      });
    });
  }

  // Base64 / Base64URL as a fallback (only if nothing stronger matched and it's not plain hex)
  if (matches.length === 0 && input.length >= 16 && !HEX.test(input)) {
    if (BASE64.test(input) || BASE64URL.test(input)) {
      const bytes = Math.floor((input.replace(/=+$/, "").length * 6) / 8);
      matches.push({
        name: "Base64-encoded data",
        confidence: "possible",
        category: "encoding",
        salted: false,
        note: `Looks like Base64${BASE64URL.test(input) && !BASE64.test(input) ? "URL" : ""} — about ${bytes} bytes of encoded data (which could itself be a raw hash).`,
        verify: "Decode it in the Base64 tool to inspect the underlying bytes.",
      });
    }
  }

  return matches;
}

export const CATEGORY_LABELS: Record<HashCategory, string> = {
  "password-hash": "Password hash",
  digest: "Cryptographic digest",
  token: "Token / identifier",
  encoding: "Encoding",
};
