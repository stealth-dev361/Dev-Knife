/**
 * Encoding helpers built on native browser APIs only.
 *
 * `btoa`/`atob` operate on "binary strings" (one char per byte), so they break
 * on anything outside Latin-1. We always go through TextEncoder/TextDecoder to
 * convert between real Unicode strings and UTF-8 bytes first.
 */

const encoder = new TextEncoder();

/** A Uint8Array backed by a regular ArrayBuffer (what Web Crypto and Blob expect). */
export type Bytes = Uint8Array<ArrayBuffer>;

export function utf8Encode(text: string): Bytes {
  return encoder.encode(text);
}

/** Decode UTF-8, throwing if the bytes are not valid UTF-8. */
export function utf8DecodeStrict(bytes: Uint8Array): string {
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/** Accepts standard or URL-safe Base64, with or without padding/whitespace. */
export function base64ToBytes(input: string): Bytes {
  let normalized = input.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(normalized)) {
    throw new Error("Input contains characters that are not valid Base64");
  }
  normalized = normalized.replace(/=+$/, "");
  if (normalized.length % 4 === 1) {
    throw new Error("Invalid Base64 length");
  }
  normalized += "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function toBase64Url(base64: string): string {
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function base64UrlEncodeBytes(bytes: Uint8Array): string {
  return toBase64Url(bytesToBase64(bytes));
}

export function base64UrlEncodeText(text: string): string {
  return base64UrlEncodeBytes(utf8Encode(text));
}

export function base64UrlDecodeText(input: string): string {
  return utf8DecodeStrict(base64ToBytes(input));
}

/** Heuristic: does this string look like Base64 that decodes to UTF-8 text? */
export function looksLikeBase64Text(input: string): boolean {
  const compact = input.replace(/\s+/g, "");
  if (compact.length < 4) return false;
  if (!/^[A-Za-z0-9+/_-]+={0,2}$/.test(compact)) return false;
  // Plain words like "hello" use only Base64 characters but are rarely meant as Base64.
  if (/^[A-Za-z]+$/.test(compact) && compact.length % 4 !== 0) return false;
  try {
    const text = utf8DecodeStrict(base64ToBytes(compact));
    // Reject decodes that are mostly control characters.
    // eslint-disable-next-line no-control-regex
    const control = text.match(/[\u0000-\u0008\u000E-\u001F\u007F]/g)?.length ?? 0;
    return control / Math.max(text.length, 1) < 0.05;
  } catch {
    return false;
  }
}

export interface DetectedFileType {
  mime: string;
  ext: string;
}

/** Sniff a handful of common file signatures ("magic numbers"). */
export function sniffFileType(bytes: Uint8Array): DetectedFileType | null {
  const startsWith = (sig: number[], offset = 0) => sig.every((b, i) => bytes[offset + i] === b);
  if (startsWith([0x89, 0x50, 0x4e, 0x47])) return { mime: "image/png", ext: "png" };
  if (startsWith([0xff, 0xd8, 0xff])) return { mime: "image/jpeg", ext: "jpg" };
  if (startsWith([0x47, 0x49, 0x46, 0x38])) return { mime: "image/gif", ext: "gif" };
  if (startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8))
    return { mime: "image/webp", ext: "webp" };
  if (startsWith([0x25, 0x50, 0x44, 0x46])) return { mime: "application/pdf", ext: "pdf" };
  if (startsWith([0x50, 0x4b, 0x03, 0x04])) return { mime: "application/zip", ext: "zip" };
  if (startsWith([0x1f, 0x8b])) return { mime: "application/gzip", ext: "gz" };
  if (startsWith([0x3c, 0x73, 0x76, 0x67]) || startsWith([0x3c, 0x3f, 0x78, 0x6d, 0x6c]))
    return { mime: "image/svg+xml", ext: "svg" };
  return null;
}
