export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

export interface JsonErrorInfo {
  message: string;
  offset: number;
  line: number;
  column: number;
}

class ScanError extends Error {
  constructor(message: string, public offset: number) {
    super(message);
  }
}

/**
 * A strict JSON scanner used only to *locate* syntax errors.
 *
 * `JSON.parse` error messages differ between engines (and Safari gives no
 * position at all), so we walk the input ourselves to get a precise
 * line/column and a friendly message.
 */
export function findJsonError(text: string): JsonErrorInfo | null {
  let i = 0;
  const n = text.length;
  const fail = (message: string, at = i): never => {
    throw new ScanError(message, at);
  };
  const describe = (ch: string | undefined) => (ch === undefined ? "end of input" : `'${ch}'`);

  const ws = () => {
    while (i < n && (text[i] === " " || text[i] === "\t" || text[i] === "\n" || text[i] === "\r")) i++;
  };

  const str = () => {
    const start = i;
    i++; // opening quote
    while (i < n) {
      const c = text[i];
      if (c === '"') {
        i++;
        return;
      }
      if (c === "\\") {
        const next = text[i + 1];
        if (next !== undefined && '"\\/bfnrt'.includes(next)) i += 2;
        else if (next === "u") {
          if (!/^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6))) fail("Invalid \\u escape — expected 4 hex digits");
          i += 6;
        } else fail(`Invalid escape sequence '\\${next ?? ""}'`);
        continue;
      }
      if (c.charCodeAt(0) < 0x20) fail(c === "\n" ? "Unterminated string (strings cannot span lines)" : "Unescaped control character in string");
      i++;
    }
    fail("Unterminated string", start);
  };

  const num = () => {
    const re = /-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/y;
    re.lastIndex = i;
    const m = re.exec(text);
    if (!m || m[0] === "-" || m[0] === "") fail("Invalid number");
    i += (m as RegExpExecArray)[0].length;
    if (i < n && /[0-9.eE+\-]/.test(text[i])) fail(text[i - 1] === "0" ? "Numbers cannot have leading zeros" : "Invalid number");
  };

  const value = (depth: number): void => {
    if (depth > 2000) fail("Nesting is too deep");
    ws();
    const c = text[i];
    if (c === "{") return obj(depth);
    if (c === "[") return arr(depth);
    if (c === '"') return str();
    if (c === "-" || (c !== undefined && c >= "0" && c <= "9")) return num();
    for (const lit of ["true", "false", "null"]) {
      if (text.startsWith(lit, i)) {
        i += lit.length;
        return;
      }
    }
    if (c === "'") fail("Strings must use double quotes");
    if (c === undefined) fail("Unexpected end of input");
    fail(`Unexpected token ${describe(c)}`);
  };

  const obj = (depth: number) => {
    i++;
    ws();
    if (text[i] === "}") {
      i++;
      return;
    }
    for (;;) {
      ws();
      if (text[i] === "'") fail("Property names must use double quotes, not single quotes");
      if (text[i] !== '"') fail(text[i] === "}" ? "Trailing comma is not allowed" : `Expected property name in double quotes, found ${describe(text[i])}`);
      str();
      ws();
      if (text[i] !== ":") fail(`Expected ':' after property name, found ${describe(text[i])}`);
      i++;
      value(depth + 1);
      ws();
      if (text[i] === ",") {
        i++;
        continue;
      }
      if (text[i] === "}") {
        i++;
        return;
      }
      fail(`Expected ',' or '}' after property value, found ${describe(text[i])}`);
    }
  };

  const arr = (depth: number) => {
    i++;
    ws();
    if (text[i] === "]") {
      i++;
      return;
    }
    for (;;) {
      ws();
      if (text[i] === "]") fail("Trailing comma is not allowed");
      value(depth + 1);
      ws();
      if (text[i] === ",") {
        i++;
        continue;
      }
      if (text[i] === "]") {
        i++;
        return;
      }
      fail(`Expected ',' or ']' after array element, found ${describe(text[i])}`);
    }
  };

  try {
    ws();
    if (i >= n) fail("Input is empty");
    value(0);
    ws();
    if (i < n) fail(`Unexpected ${describe(text[i])} after the end of the JSON value`);
    return null;
  } catch (e) {
    if (!(e instanceof ScanError)) throw e;
    const offset = Math.min(e.offset, n);
    const before = text.slice(0, offset);
    const line = before.split("\n").length;
    const column = offset - before.lastIndexOf("\n");
    return { message: e.message, offset, line, column };
  }
}

export type ParseResult = { ok: true; value: JsonValue } | { ok: false; error: JsonErrorInfo };

export function parseJson(text: string): ParseResult {
  try {
    return { ok: true, value: JSON.parse(text) as JsonValue };
  } catch (e) {
    const located = findJsonError(text);
    if (located) return { ok: false, error: located };
    return { ok: false, error: { message: e instanceof Error ? e.message : "Invalid JSON", offset: 0, line: 1, column: 1 } };
  }
}

export function isPlainObject(v: unknown): v is { [key: string]: JsonValue } {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function sortKeysDeep(value: JsonValue): JsonValue {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.keys(value)
        .sort((a, b) => a.localeCompare(b))
        .map((k) => [k, sortKeysDeep(value[k])]),
    );
  }
  return value;
}

export function jsonStats(value: JsonValue): { keys: number; depth: number; nodes: number } {
  let keys = 0;
  let nodes = 0;
  const walk = (v: JsonValue, d: number): number => {
    nodes++;
    const children = Array.isArray(v) ? v : isPlainObject(v) ? Object.values(v) : null;
    if (!children) return d;
    if (!Array.isArray(v)) keys += children.length;
    // reduce instead of Math.max(...spread) so huge arrays can't overflow the stack
    return children.reduce<number>((max, x) => Math.max(max, walk(x, d + 1)), d);
  };
  const depth = walk(value, 0);
  return { keys, depth, nodes };
}

export function deepEqual(a: JsonValue, b: JsonValue): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => deepEqual(v, b[i]));
  if (isPlainObject(a) && isPlainObject(b)) {
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    return ka.length === kb.length && ka.every((k) => k in b && deepEqual(a[k], b[k]));
  }
  return false;
}

/* --------------------------- structural diff --------------------------- */

export type ChangeKind = "added" | "removed" | "changed";

export interface JsonChange {
  path: string;
  kind: ChangeKind;
  left?: JsonValue;
  right?: JsonValue;
}

export interface DiffLine {
  kind: "same" | "added" | "removed";
  indent: number;
  text: string;
}

const typeOf = (v: JsonValue) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v);

function childPath(path: string, key: string | number): string {
  if (typeof key === "number") return `${path}[${key}]`;
  return /^[A-Za-z_$][\w$]*$/.test(key) ? `${path}.${key}` : `${path}[${JSON.stringify(key)}]`;
}

/** Flat list of semantic changes, keyed by JSONPath-like paths. */
export function diffJson(left: JsonValue, right: JsonValue, path = "$"): JsonChange[] {
  if (deepEqual(left, right)) return [];
  if (isPlainObject(left) && isPlainObject(right)) {
    const out: JsonChange[] = [];
    const keys = [...Object.keys(left), ...Object.keys(right).filter((k) => !(k in left))];
    for (const k of keys) {
      const p = childPath(path, k);
      if (!(k in right)) out.push({ path: p, kind: "removed", left: left[k] });
      else if (!(k in left)) out.push({ path: p, kind: "added", right: right[k] });
      else out.push(...diffJson(left[k], right[k], p));
    }
    return out;
  }
  if (Array.isArray(left) && Array.isArray(right)) {
    const out: JsonChange[] = [];
    const len = Math.max(left.length, right.length);
    for (let i = 0; i < len; i++) {
      const p = childPath(path, i);
      if (i >= right.length) out.push({ path: p, kind: "removed", left: left[i] });
      else if (i >= left.length) out.push({ path: p, kind: "added", right: right[i] });
      else out.push(...diffJson(left[i], right[i], p));
    }
    return out;
  }
  return [{ path, kind: "changed", left, right }];
}

function valueLines(value: JsonValue, prefix: string, indent: number, comma: boolean, kind: DiffLine["kind"]): DiffLine[] {
  const lines = JSON.stringify(value, null, 2).split("\n");
  return lines.map((text, i) => {
    const leading = /^ */.exec(text)?.[0].length ?? 0;
    return {
      kind,
      indent: indent + leading / 2,
      text: (i === 0 ? prefix : "") + text.trimStart() + (comma && i === lines.length - 1 ? "," : ""),
    };
  });
}

/** Unified, pretty-printed tree with per-line add/remove markers. */
export function diffJsonTree(left: JsonValue, right: JsonValue): DiffLine[] {
  const out: DiffLine[] = [];
  const walk = (l: JsonValue | undefined, r: JsonValue | undefined, key: string | null, indent: number, comma: boolean) => {
    const prefix = key === null ? "" : `${JSON.stringify(key)}: `;
    if (l === undefined && r !== undefined) return void out.push(...valueLines(r, prefix, indent, comma, "added"));
    if (r === undefined && l !== undefined) return void out.push(...valueLines(l, prefix, indent, comma, "removed"));
    if (l === undefined || r === undefined) return;

    if (isPlainObject(l) && isPlainObject(r) && !deepEqual(l, r)) {
      out.push({ kind: "same", indent, text: `${prefix}{` });
      const keys = [...Object.keys(l), ...Object.keys(r).filter((k) => !(k in l))];
      keys.forEach((k, i) => walk(l[k], r[k], k, indent + 1, i < keys.length - 1));
      out.push({ kind: "same", indent, text: `}${comma ? "," : ""}` });
      return;
    }
    if (Array.isArray(l) && Array.isArray(r) && !deepEqual(l, r)) {
      out.push({ kind: "same", indent, text: `${prefix}[` });
      const len = Math.max(l.length, r.length);
      for (let i = 0; i < len; i++) walk(l[i], r[i], null, indent + 1, i < len - 1);
      out.push({ kind: "same", indent, text: `]${comma ? "," : ""}` });
      return;
    }
    if (deepEqual(l, r)) return void out.push(...valueLines(l, prefix, indent, comma, "same"));
    out.push(...valueLines(l, prefix, indent, comma, "removed"));
    out.push(...valueLines(r, prefix, indent, comma, "added"));
  };
  walk(left, right, null, 0, false);
  return out;
}

export function describeType(v: JsonValue | undefined): string {
  return v === undefined ? "undefined" : typeOf(v);
}
