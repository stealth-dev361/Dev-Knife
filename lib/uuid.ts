import { bytesToHex } from "@/lib/utils";

function formatUuid(bytes: Uint8Array): string {
  const hex = bytesToHex(bytes);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** RFC 9562 version 4: 122 random bits. */
export function uuidv4(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return formatUuid(bytes);
}

let lastTimestamp = -1;
let counter = 0;

/**
 * RFC 9562 version 7: 48-bit Unix ms timestamp + 74 random bits.
 *
 * Uses "method 1" from the RFC for monotonicity: the 12-bit `rand_a` field is
 * a counter seeded randomly each millisecond and incremented for every UUID
 * generated within the same millisecond, so bulk output stays sortable.
 */
export function uuidv7(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let timestamp = Date.now();

  if (timestamp > lastTimestamp) {
    lastTimestamp = timestamp;
    counter = ((bytes[6] & 0x0f) << 8) | bytes[7];
    counter &= 0x7ff; // leave headroom so the counter rarely overflows
  } else {
    counter++;
    if (counter > 0xfff) {
      lastTimestamp++;
      counter = 0;
    }
    timestamp = lastTimestamp;
  }

  // 48-bit big-endian timestamp
  bytes[0] = Math.floor(timestamp / 2 ** 40) & 0xff;
  bytes[1] = Math.floor(timestamp / 2 ** 32) & 0xff;
  bytes[2] = (timestamp >>> 24) & 0xff;
  bytes[3] = (timestamp >>> 16) & 0xff;
  bytes[4] = (timestamp >>> 8) & 0xff;
  bytes[5] = timestamp & 0xff;
  // version (0111) + 12-bit counter
  bytes[6] = 0x70 | ((counter >>> 8) & 0x0f);
  bytes[7] = counter & 0xff;
  // variant (10xx)
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return formatUuid(bytes);
}

export interface UuidInfo {
  valid: boolean;
  version?: number;
  variant?: string;
  timestamp?: Date;
  isNil?: boolean;
  isMax?: boolean;
}

const UUID_RE = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;

export function inspectUuid(input: string): UuidInfo {
  const trimmed = input.trim().replace(/^[{(]|[})]$/g, "").replace(/^urn:uuid:/i, "");
  if (!UUID_RE.test(trimmed)) return { valid: false };
  const hex = trimmed.replace(/-/g, "").toLowerCase();
  if (/^0+$/.test(hex)) return { valid: true, isNil: true, version: 0, variant: "Nil UUID" };
  if (/^f+$/.test(hex)) return { valid: true, isMax: true, version: 15, variant: "Max UUID" };

  const version = parseInt(hex[12], 16);
  const variantNibble = parseInt(hex[16], 16);
  let variant = "RFC 9562";
  if ((variantNibble & 0x8) === 0) variant = "NCS (reserved)";
  else if ((variantNibble & 0xc) === 0xc) variant = (variantNibble & 0xe) === 0xe ? "Reserved" : "Microsoft (reserved)";

  let timestamp: Date | undefined;
  if (version === 7) {
    timestamp = new Date(parseInt(hex.slice(0, 12), 16));
  } else if (version === 1) {
    // 60-bit count of 100ns intervals since 1582-10-15
    const timeHex = hex.slice(13, 16) + hex.slice(8, 12) + hex.slice(0, 8);
    const intervals = BigInt(`0x${timeHex}`);
    const gregorianOffset = BigInt("122192928000000000");
    timestamp = new Date(Number((intervals - gregorianOffset) / BigInt(10000)));
  }
  return { valid: true, version, variant, timestamp };
}
