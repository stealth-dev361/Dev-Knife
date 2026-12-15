"use client";

import { useEffect, useMemo, useState } from "react";
import { faker } from "@faker-js/faker/locale/en";
import { Database, Download, RefreshCw, Terminal, XCircle } from "lucide-react";

import { CodeEditor } from "@/components/code-editor";
import { CopyButton } from "@/components/copy-button";
import { JsonView } from "@/components/json-view";
import { EmptyState, Panel, StatusLine, ToggleRow } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect, Skeleton } from "@/components/ui/misc";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { useCopy, useDebounced } from "@/lib/hooks";
import { isPlainObject, parseJson, type JsonValue } from "@/lib/json";
import { downloadBlob, errorMessage, formatBytes } from "@/lib/utils";

/* ------------------------------ template engine ------------------------------ */

class TemplateError extends Error {}

/** Shorthand tokens → [faker method path, default arguments]. */
const ALIASES: Record<string, [string, unknown[]?]> = {
  uuid: ["string.uuid"],
  nanoid: ["string.nanoid"],
  name: ["person.fullName"],
  firstName: ["person.firstName"],
  lastName: ["person.lastName"],
  jobTitle: ["person.jobTitle"],
  bio: ["person.bio"],
  email: ["internet.email"],
  username: ["internet.username"],
  avatar: ["image.avatar"],
  image: ["image.url"],
  url: ["internet.url"],
  domain: ["internet.domainName"],
  ip: ["internet.ipv4"],
  phone: ["phone.number"],
  company: ["company.name"],
  street: ["location.streetAddress"],
  city: ["location.city"],
  country: ["location.country"],
  countryCode: ["location.countryCode"],
  zip: ["location.zipCode"],
  latitude: ["location.latitude"],
  longitude: ["location.longitude"],
  int: ["number.int", [{ min: 0, max: 1000 }]],
  float: ["number.float", [{ min: 0, max: 1000, fractionDigits: 2 }]],
  boolean: ["datatype.boolean"],
  bool: ["datatype.boolean"],
  price: ["commerce.price"],
  product: ["commerce.productName"],
  department: ["commerce.department"],
  currency: ["finance.currencyCode"],
  amount: ["finance.amount"],
  date: ["date.recent"],
  recent: ["date.recent"],
  past: ["date.past"],
  future: ["date.future"],
  birthdate: ["date.birthdate"],
  word: ["lorem.word"],
  words: ["lorem.words"],
  sentence: ["lorem.sentence"],
  paragraph: ["lorem.paragraph"],
  slug: ["lorem.slug"],
  color: ["color.rgb"],
  emoji: ["internet.emoji"],
};

const CALL_RE = /^([a-zA-Z]+)\.([a-zA-Z]+)(?:\(([\s\S]*)\))?$/;
const ALIAS_RE = /^([a-zA-Z]+)(?:\(([\s\S]*)\))?$/;

/** Accept relaxed JSON for arguments: {min: 1, max: 'x'} → {"min": 1, "max": "x"}. */
function parseArgs(src: string, at: string): unknown[] {
  if (src.trim() === "") return [];
  const relaxed = src.replace(/'([^'\\]*)'/g, '"$1"').replace(/([{,]\s*)([A-Za-z_$][\w$]*)\s*:/g, '$1"$2":');
  try {
    return JSON.parse(`[${relaxed}]`) as unknown[];
  } catch {
    throw new TemplateError(`Couldn't parse arguments "${src}" at ${at} — use e.g. {min: 1, max: 10}`);
  }
}

function toJson(value: unknown): JsonValue {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "bigint") return value.toString();
  if (value === undefined || typeof value === "function" || typeof value === "symbol") return null;
  if (Array.isArray(value)) return value.map(toJson);
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toJson(v)]));
  }
  return value as JsonValue;
}

function callFaker(path: string, args: unknown[], at: string): JsonValue {
  const [mod, fn] = path.split(".");
  const fakerModule = (faker as unknown as Record<string, unknown>)[mod];
  const method = fakerModule && typeof fakerModule === "object" ? (fakerModule as Record<string, unknown>)[fn] : undefined;
  if (typeof method !== "function") throw new TemplateError(`Unknown faker method "${path}" at ${at}`);
  try {
    return toJson((method as (...a: unknown[]) => unknown).apply(fakerModule, args));
  } catch (e) {
    throw new TemplateError(`${path} failed at ${at}: ${errorMessage(e)}`);
  }
}

function generateString(token: string, at: string): JsonValue {
  if (token.startsWith("=")) return token.slice(1);
  if (token.includes("{{")) {
    try {
      return faker.helpers.fake(token);
    } catch (e) {
      throw new TemplateError(`Template error at ${at}: ${errorMessage(e)}`);
    }
  }
  const call = CALL_RE.exec(token);
  if (call) {
    // Only treat it as a faker call if the module exists — "example.com" stays a literal.
    const fakerModule = (faker as unknown as Record<string, unknown>)[call[1]];
    if (fakerModule && typeof fakerModule === "object") return callFaker(`${call[1]}.${call[2]}`, parseArgs(call[3] ?? "", at), at);
    return token;
  }
  const alias = ALIAS_RE.exec(token);
  if (alias && alias[1] in ALIASES) {
    const [path, defaults = []] = ALIASES[alias[1]];
    return callFaker(path, alias[2] !== undefined ? parseArgs(alias[2], at) : defaults, at);
  }
  return token;
}

function generate(template: JsonValue, at = "$"): JsonValue {
  if (typeof template === "string") return generateString(template, at);
  if (Array.isArray(template)) {
    if (template.length === 0) return [];
    const [item, a, b] = template;
    if (template.length === 1 || typeof a === "number") {
      let n = 3;
      if (typeof a === "number") n = typeof b === "number" ? faker.number.int({ min: Math.min(a, b), max: Math.max(a, b) }) : a;
      n = Math.max(0, Math.min(1000, Math.floor(n)));
      return Array.from({ length: n }, (_, i) => generate(item, `${at}[${i}]`));
    }
    return template.map((t, i) => generate(t, `${at}[${i}]`));
  }
  if (isPlainObject(template)) {
    const keys = Object.keys(template);
    if (keys.length === 1 && keys[0] === "$pick") {
      const options = template.$pick;
      if (!Array.isArray(options) || options.length === 0) throw new TemplateError(`$pick at ${at} needs a non-empty array`);
      return faker.helpers.arrayElement(options);
    }
    return Object.fromEntries(keys.map((k) => [k, generate(template[k], `${at}.${k}`)]));
  }
  return template;
}

/* ---------------------------------- presets ---------------------------------- */

const PRESETS: Record<string, { label: string; endpoint: string; template: string }> = {
  users: {
    label: "Users",
    endpoint: "/api/users",
    template: `{
  "id": "uuid",
  "name": "name",
  "email": "email",
  "avatar": "avatar",
  "role": { "$pick": ["admin", "editor", "viewer"] },
  "isActive": "boolean",
  "address": {
    "street": "street",
    "city": "city",
    "country": "country"
  },
  "createdAt": "past"
}`,
  },
  products: {
    label: "Products",
    endpoint: "/api/products",
    template: `{
  "sku": "string.alphanumeric({length: 8, casing: 'upper'})",
  "name": "product",
  "price": "number.float({min: 5, max: 500, fractionDigits: 2})",
  "currency": "=USD",
  "department": "department",
  "inStock": "boolean",
  "tags": ["word", 1, 4],
  "rating": "number.float({min: 1, max: 5, fractionDigits: 1})"
}`,
  },
  orders: {
    label: "Orders",
    endpoint: "/api/orders",
    template: `{
  "orderId": "string.nanoid(10)",
  "customer": { "name": "name", "email": "email" },
  "items": [
    {
      "product": "product",
      "quantity": "int({min: 1, max: 5})",
      "unitPrice": "price"
    },
    1,
    4
  ],
  "status": { "$pick": ["pending", "paid", "shipped", "delivered"] },
  "placedAt": "recent"
}`,
  },
  posts: {
    label: "Blog posts",
    endpoint: "/api/posts",
    template: `{
  "id": "int({min: 1, max: 9999})",
  "title": "lorem.sentence({min: 4, max: 8})",
  "slug": "slug",
  "author": "{{person.firstName}} {{person.lastName}}",
  "excerpt": "paragraph",
  "tags": ["word", 2],
  "published": "boolean",
  "publishedAt": "past"
}`,
  },
};

const shellQuote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

function ReferenceChip({ token }: { token: string }) {
  const { copy } = useCopy();
  return (
    <button
      type="button"
      onClick={() => void copy(`"${token}"`, `"${token}" copied`)}
      className="rounded-md border bg-background/50 px-2 py-0.5 font-mono text-xs text-muted-foreground transition-all hover:border-primary/40 hover:text-primary active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {token}
    </button>
  );
}

export default function ApiMockerTool() {
  const [presetKey, setPresetKey] = useState("users");
  const [template, setTemplate] = useState(PRESETS.users.template);
  const [count, setCount] = useState(5);
  const [asArray, setAsArray] = useState(true);
  const [seed, setSeed] = useState("");
  const [endpoint, setEndpoint] = useState(`https://api.example.com${PRESETS.users.endpoint}`);
  const [nonce, setNonce] = useState(0);
  const [result, setResult] = useState<{ output: string; error: string | null } | null>(null);

  const debouncedTemplate = useDebounced(template, 200);
  const parsed = useMemo(() => parseJson(debouncedTemplate), [debouncedTemplate]);

  useEffect(() => {
    if (!parsed.ok) {
      setResult({ output: "", error: null });
      return;
    }
    try {
      const seedNumber = seed.trim() === "" ? undefined : Number(seed);
      if (seedNumber !== undefined && !Number.isFinite(seedNumber)) throw new TemplateError("Seed must be a number");
      faker.seed(seedNumber ?? Math.floor(Math.random() * 2 ** 31));
      const n = asArray ? count : 1;
      const records = Array.from({ length: n }, (_, i) => generate(parsed.value, asArray ? `$[${i}]` : "$"));
      setResult({ output: JSON.stringify(asArray ? records : records[0], null, 2), error: null });
    } catch (e) {
      setResult({ output: "", error: errorMessage(e) });
    }
  }, [parsed, count, asArray, seed, nonce]);

  const output = result?.output ?? "";
  const curl = () =>
    `curl -X POST ${shellQuote(endpoint)} \\\n  -H 'Content-Type: application/json' \\\n  -d ${shellQuote(JSON.stringify(JSON.parse(output || "null")))}`;
  const fetchMock = () => {
    let path = endpoint;
    try {
      path = new URL(endpoint).pathname;
    } catch {
      /* keep as typed */
    }
    return `// Paste into your app (dev only) to stub ${path} until the real API exists.
const MOCK_RESPONSE = ${output};

const realFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (new URL(url, location.origin).pathname === ${JSON.stringify(path)}) {
    await new Promise((r) => setTimeout(r, 300)); // simulate latency
    return new Response(JSON.stringify(MOCK_RESPONSE), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }
  return realFetch(input, init);
};`;
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          <Panel
            title="Schema template"
            actions={
              <NativeSelect
                aria-label="Load a preset schema"
                value={presetKey}
                onChange={(e) => {
                  const p = PRESETS[e.target.value];
                  if (!p) return;
                  setPresetKey(e.target.value);
                  setTemplate(p.template);
                  setEndpoint(`https://api.example.com${p.endpoint}`);
                }}
                className="w-40"
              >
                {Object.entries(PRESETS).map(([k, p]) => (
                  <option key={k} value={k}>
                    {p.label}
                  </option>
                ))}
              </NativeSelect>
            }
          >
            <CodeEditor
              value={template}
              onValueChange={setTemplate}
              errorLine={!parsed.ok && debouncedTemplate === template ? parsed.error.line : null}
              className="h-[400px]"
              aria-label="Schema template JSON"
            />
          </Panel>
          {!parsed.ok && (
            <StatusLine tone="error">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" /> Template line {parsed.error.line}: {parsed.error.message}
            </StatusLine>
          )}
          {result?.error && (
            <StatusLine tone="error">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" /> {result.error}
            </StatusLine>
          )}

          <Card className="flex flex-col gap-4 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <ToggleRow label="Return an array of records" htmlFor="mock-array">
                <Switch id="mock-array" checked={asArray} onCheckedChange={setAsArray} />
              </ToggleRow>
              <div className="flex items-center gap-2">
                <label htmlFor="mock-seed" className="text-sm text-muted-foreground">
                  Seed
                </label>
                <Input
                  id="mock-seed"
                  value={seed}
                  onChange={(e) => setSeed(e.target.value.replace(/[^\d]/g, ""))}
                  placeholder="random"
                  inputMode="numeric"
                  className="h-8 w-28 font-mono"
                />
              </div>
            </div>
            {asArray && (
              <Panel title={`Records · ${count}`}>
                <Slider aria-label="Number of records" min={1} max={100} step={1} value={[count]} onValueChange={([v]) => setCount(v)} />
              </Panel>
            )}
          </Card>

          <Panel title="Token reference" description="click to copy">
            <div className="flex flex-wrap gap-1.5">
              {Object.keys(ALIASES).map((t) => (
                <ReferenceChip key={t} token={t} />
              ))}
            </div>
            <p className="text-xs leading-5 text-muted-foreground">
              Any faker path works too (<code className="font-mono">person.jobTitle</code>,{" "}
              <code className="font-mono">{"number.int({min: 1, max: 9})"}</code>), as do templates like{" "}
              <code className="font-mono">{"\"{{person.firstName}} from {{location.city}}\""}</code>. Arrays:{" "}
              <code className="font-mono">{'["word", 3]'}</code> or <code className="font-mono">{'["word", 1, 5]'}</code>. Prefix with{" "}
              <code className="font-mono">=</code> for a literal string.
            </p>
          </Panel>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Panel
            title="Generated response"
            description={output ? formatBytes(new Blob([output]).size) : undefined}
            actions={
              <>
                <Button variant="ghost" size="sm" onClick={() => setNonce((n) => n + 1)} disabled={!parsed.ok || seed !== ""}>
                  <RefreshCw /> Regenerate
                </Button>
                <CopyButton value={output} label="Copy" variant="secondary" disabled={!output} />
              </>
            }
          >
            <Card className="h-[520px] overflow-hidden">
              {result === null ? (
                <div className="space-y-3 p-4">
                  {Array.from({ length: 10 }, (_, i) => (
                    <Skeleton key={i} className="h-4" style={{ width: `${40 + ((i * 37) % 55)}%` }} />
                  ))}
                </div>
              ) : output ? (
                <JsonView value={output} className="h-full p-3" />
              ) : (
                <div className="flex h-full items-center justify-center p-6">
                  <EmptyState icon={<Database />} title="Nothing generated" className="border-0">
                    Fix the template errors to generate data.
                  </EmptyState>
                </div>
              )}
            </Card>
          </Panel>

          <Card className="flex flex-col gap-3 p-4">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              <Terminal className="h-3.5 w-3.5" /> Export
            </div>
            <label htmlFor="mock-endpoint" className="sr-only">
              Endpoint URL
            </label>
            <Input id="mock-endpoint" value={endpoint} onChange={(e) => setEndpoint(e.target.value)} className="font-mono text-xs" spellCheck={false} />
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={!output}
                onClick={() => downloadBlob(output, `${presetKey}-mock.json`, "application/json")}
              >
                <Download /> Download .json
              </Button>
              <CopyButton value={curl} label="Copy as curl" variant="secondary" disabled={!output} toastLabel="curl command copied" />
              <CopyButton value={fetchMock} label="Copy fetch mock" variant="secondary" disabled={!output} toastLabel="fetch mock copied" />
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
