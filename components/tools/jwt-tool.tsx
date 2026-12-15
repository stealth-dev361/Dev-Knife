"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, KeyRound, RefreshCw, ShieldAlert, ShieldCheck, XCircle } from "lucide-react";

import { CodeEditor } from "@/components/code-editor";
import { CopyButton } from "@/components/copy-button";
import { JsonView } from "@/components/json-view";
import { EmptyState, Panel, StatusLine, ToggleRow } from "@/components/panel";
import { Segmented } from "@/components/segmented";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { base64ToBytes, base64UrlDecodeText, base64UrlEncodeBytes, base64UrlEncodeText, utf8Encode, type Bytes } from "@/lib/encoding";
import { isPlainObject, parseJson, type JsonValue } from "@/lib/json";
import { cn, errorMessage, relativeTime } from "@/lib/utils";

const SAMPLE_SECRET = "devknife-demo-secret";
const SAMPLE_TOKEN =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyXzhmM2EyYyIsIm5hbWUiOiJBZGEgTG92ZWxhY2UiLCJlbWFpbCI6ImFkYUBleGFtcGxlLmNvbSIsInJvbGUiOiJhZG1pbiIsImlhdCI6MTc2NzIyNTYwMCwiZXhwIjo0MTAyNDQ0ODAwfQ.4w6-E7Nl3cdJcgWQy_lfkkRJExbyXirhOhP_-Z2wvjc";

type HmacAlg = "HS256" | "HS384" | "HS512";
const HMAC_HASH: Record<HmacAlg, string> = { HS256: "SHA-256", HS384: "SHA-384", HS512: "SHA-512" };
const isHmac = (alg: unknown): alg is HmacAlg => alg === "HS256" || alg === "HS384" || alg === "HS512";

const CLAIM_LABELS: Record<string, string> = {
  iss: "Issuer",
  sub: "Subject",
  aud: "Audience",
  exp: "Expires",
  nbf: "Not before",
  iat: "Issued at",
  jti: "JWT ID",
};
const TIME_CLAIMS = new Set(["exp", "nbf", "iat"]);

async function hmac(alg: HmacAlg, secret: Bytes, data: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: HMAC_HASH[alg] }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, utf8Encode(data)));
}

function secretBytes(secret: string, isBase64: boolean): Bytes {
  return isBase64 ? base64ToBytes(secret) : utf8Encode(secret);
}

type Decoded =
  | { ok: false; error: string }
  | {
      ok: true;
      parts: [string, string, string];
      header: JsonValue | null;
      payload: JsonValue | null;
      headerError?: string;
      payloadError?: string;
    };

function decodeJwt(token: string): Decoded {
  const trimmed = token.trim().replace(/^Bearer\s+/i, "");
  const parts = trimmed.split(".");
  if (parts.length === 5) return { ok: false, error: "This looks like an encrypted JWE (5 segments) — its payload can't be read without the key." };
  if (parts.length !== 3) return { ok: false, error: `A JWT has 3 dot-separated segments; found ${parts.length}.` };

  const decodePart = (part: string): { value: JsonValue | null; error?: string } => {
    try {
      const json = base64UrlDecodeText(part);
      const parsed = parseJson(json);
      return parsed.ok ? { value: parsed.value } : { value: null, error: `Not valid JSON: ${parsed.error.message}` };
    } catch (e) {
      return { value: null, error: `Not valid Base64URL: ${errorMessage(e)}` };
    }
  };
  const h = decodePart(parts[0]);
  const p = decodePart(parts[1]);
  return {
    ok: true,
    parts: parts as [string, string, string],
    header: h.value,
    payload: p.value,
    headerError: h.error,
    payloadError: p.error,
  };
}

function ColoredToken({ token }: { token: string }) {
  const parts = token.split(".");
  const colors = ["text-[hsl(var(--tok-null))]", "text-[hsl(var(--tok-key))]", "text-[hsl(var(--tok-bool))]"];
  return (
    <p className="break-all font-mono text-[13px] leading-6">
      {parts.map((p, i) => (
        <span key={i}>
          <span className={colors[i] ?? "text-muted-foreground"}>{p}</span>
          {i < parts.length - 1 && <span className="text-muted-foreground">.</span>}
        </span>
      ))}
    </p>
  );
}

/* --------------------------------- decoder --------------------------------- */

function Decoder({ token, setToken }: { token: string; setToken: (t: string) => void }) {
  const decoded = useMemo(() => decodeJwt(token), [token]);
  const [secret, setSecret] = useState(SAMPLE_SECRET);
  const [secretIsB64, setSecretIsB64] = useState(false);
  const [verify, setVerify] = useState<"idle" | "valid" | "invalid" | "unsupported" | "error">("idle");
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const header = decoded.ok && isPlainObject(decoded.header) ? decoded.header : null;
  const payload = decoded.ok && isPlainObject(decoded.payload) ? decoded.payload : null;
  const alg = header?.alg;

  useEffect(() => {
    let cancelled = false;
    if (!decoded.ok || !secret) {
      setVerify("idle");
      return;
    }
    if (!isHmac(alg)) {
      setVerify("unsupported");
      return;
    }
    (async () => {
      try {
        const [h, p, s] = decoded.parts;
        const sig = await hmac(alg, secretBytes(secret, secretIsB64), `${h}.${p}`);
        if (!cancelled) setVerify(base64UrlEncodeBytes(sig) === s ? "valid" : "invalid");
      } catch {
        if (!cancelled) setVerify("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [decoded, alg, secret, secretIsB64]);

  const exp = typeof payload?.exp === "number" ? payload.exp * 1000 : null;
  const nbf = typeof payload?.nbf === "number" ? payload.nbf * 1000 : null;
  const expired = now !== null && exp !== null && exp < now;
  const notYet = now !== null && nbf !== null && nbf > now;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="flex min-w-0 flex-col gap-4">
        <Panel
          title="Encoded token"
          htmlFor="jwt-input"
          actions={
            <>
              <Button variant="ghost" size="sm" onClick={() => setToken(SAMPLE_TOKEN)}>
                Sample
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setToken("")}>
                Clear
              </Button>
              <CopyButton value={token} disabled={!token} />
            </>
          }
        >
          <Textarea
            id="jwt-input"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Paste a JWT (eyJhbGciOi…)"
            className="min-h-[180px] break-all font-mono text-[13px] leading-6"
            aria-invalid={token.trim() !== "" && !decoded.ok}
          />
        </Panel>

        {token.trim() !== "" && decoded.ok && (
          <Card className="p-4">
            <ColoredToken token={token.trim().replace(/^Bearer\s+/i, "")} />
          </Card>
        )}

        {token.trim() !== "" && !decoded.ok && (
          <StatusLine tone="error">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0" /> {decoded.error}
          </StatusLine>
        )}
        {decoded.ok && expired && exp !== null && (
          <StatusLine tone="error">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            This token expired {relativeTime(new Date(exp), new Date(now ?? Date.now()))} ({new Date(exp).toLocaleString()}).
          </StatusLine>
        )}
        {decoded.ok && notYet && nbf !== null && (
          <StatusLine tone="warn">
            <Clock className="mt-0.5 h-4 w-4 shrink-0" /> Not valid yet — becomes active {relativeTime(new Date(nbf))}.
          </StatusLine>
        )}
        {decoded.ok && !expired && !notYet && exp !== null && now !== null && (
          <StatusLine tone="ok">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> Not expired — expires {relativeTime(new Date(exp), new Date(now))}.
          </StatusLine>
        )}

        {decoded.ok && (
          <Panel title="Verify signature" htmlFor="jwt-secret" description={isHmac(alg) ? `${alg} · HMAC` : undefined}>
            <Input
              id="jwt-secret"
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              placeholder="Enter the HMAC secret"
              className="font-mono"
              autoComplete="off"
              spellCheck={false}
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <ToggleRow label="Secret is Base64-encoded" htmlFor="jwt-secret-b64">
                <Switch id="jwt-secret-b64" checked={secretIsB64} onCheckedChange={setSecretIsB64} />
              </ToggleRow>
              {verify === "valid" && (
                <Badge>
                  <ShieldCheck /> Signature verified
                </Badge>
              )}
              {verify === "invalid" && (
                <Badge variant="destructive">
                  <ShieldAlert /> Invalid signature
                </Badge>
              )}
              {verify === "error" && <Badge variant="destructive">Secret is not valid Base64</Badge>}
              {verify === "unsupported" && (
                <Badge variant="secondary">{typeof alg === "string" ? `${alg} needs a public key` : "Unknown algorithm"}</Badge>
              )}
            </div>
          </Panel>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        {!decoded.ok || token.trim() === "" ? (
          <EmptyState icon={<KeyRound />} title="Nothing decoded yet" className="h-full min-h-[300px]">
            Paste a token on the left — header, payload and claims will appear here.
          </EmptyState>
        ) : (
          <>
            <DecodedPart
              label="Header"
              colorClass="bg-[hsl(var(--tok-null))]"
              value={decoded.header}
              error={decoded.headerError}
            />
            <DecodedPart
              label="Payload"
              colorClass="bg-[hsl(var(--tok-key))]"
              value={decoded.payload}
              error={decoded.payloadError}
            />
            {payload && Object.keys(payload).some((k) => k in CLAIM_LABELS) && (
              <Card className="overflow-hidden">
                <div className="border-b px-4 py-2.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Registered claims
                </div>
                <dl className="divide-y text-sm">
                  {Object.entries(payload)
                    .filter(([k]) => k in CLAIM_LABELS)
                    .map(([k, v]) => (
                      <div key={k} className="grid grid-cols-[110px_1fr] gap-3 px-4 py-2.5 sm:grid-cols-[140px_1fr]">
                        <dt className="text-muted-foreground">
                          {CLAIM_LABELS[k]} <span className="font-mono text-xs text-muted-foreground/60">{k}</span>
                        </dt>
                        <dd className="min-w-0 break-words font-mono text-[13px]">
                          {TIME_CLAIMS.has(k) && typeof v === "number" ? (
                            <>
                              {new Date(v * 1000).toLocaleString()}
                              {now !== null && (
                                <span className="ml-2 text-xs text-muted-foreground">({relativeTime(new Date(v * 1000), new Date(now))})</span>
                              )}
                            </>
                          ) : (
                            JSON.stringify(v)
                          )}
                        </dd>
                      </div>
                    ))}
                </dl>
              </Card>
            )}
            <Card className="p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  <span className="h-2 w-2 rounded-full bg-[hsl(var(--tok-bool))]" /> Signature
                </span>
                <CopyButton value={decoded.parts[2]} />
              </div>
              <p className="break-all font-mono text-[13px] text-[hsl(var(--tok-bool))]">
                {decoded.parts[2] || <span className="text-muted-foreground">(empty — unsigned token, alg “none”)</span>}
              </p>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}

function DecodedPart({ label, colorClass, value, error }: { label: string; colorClass: string; value: JsonValue | null; error?: string }) {
  const text = value !== null ? JSON.stringify(value, null, 2) : "";
  return (
    <Card className="p-4">
      <div className="mb-2 flex items-center justify-between">
        <span className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
          <span className={cn("h-2 w-2 rounded-full", colorClass)} /> {label}
        </span>
        <CopyButton value={text} disabled={!text} />
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : <JsonView value={text} wrap />}
    </Card>
  );
}

/* --------------------------------- encoder --------------------------------- */

const DEFAULT_PAYLOAD = `{
  "sub": "user_8f3a2c",
  "name": "Ada Lovelace",
  "role": "admin"
}`;

function randomSecret(): string {
  return base64UrlEncodeBytes(crypto.getRandomValues(new Uint8Array(32)));
}

function Encoder({ onOpenInDecoder }: { onOpenInDecoder: (token: string) => void }) {
  const [alg, setAlg] = useState<HmacAlg>("HS256");
  const [payload, setPayload] = useState(DEFAULT_PAYLOAD);
  const [secret, setSecret] = useState(SAMPLE_SECRET);
  const [secretIsB64, setSecretIsB64] = useState(false);
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);

  const parsed = useMemo(() => parseJson(payload), [payload]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!parsed.ok) {
        setError(`Payload: ${parsed.error.message} (line ${parsed.error.line})`);
        setToken("");
        return;
      }
      if (!isPlainObject(parsed.value)) {
        setError("Payload must be a JSON object");
        setToken("");
        return;
      }
      if (!secret) {
        setError("Enter a secret to sign the token");
        setToken("");
        return;
      }
      try {
        const h = base64UrlEncodeText(JSON.stringify({ alg, typ: "JWT" }));
        const p = base64UrlEncodeText(JSON.stringify(parsed.value));
        const sig = await hmac(alg, secretBytes(secret, secretIsB64), `${h}.${p}`);
        if (!cancelled) {
          setToken(`${h}.${p}.${base64UrlEncodeBytes(sig)}`);
          setError(null);
        }
      } catch (e) {
        if (!cancelled) {
          setError(secretIsB64 ? "Secret is not valid Base64" : errorMessage(e));
          setToken("");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [parsed, alg, secret, secretIsB64]);

  const patchClaim = (key: string, value: number) => {
    if (!parsed.ok || !isPlainObject(parsed.value)) return;
    setPayload(JSON.stringify({ ...parsed.value, [key]: value }, null, 2));
  };
  const nowSec = () => Math.floor(Date.now() / 1000);

  const minBits = { HS256: 256, HS384: 384, HS512: 512 }[alg];
  let secretBits = 0;
  try {
    secretBits = secret ? secretBytes(secret, secretIsB64).length * 8 : 0;
  } catch {
    secretBits = 0;
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-5">
        <Panel title="Algorithm">
          <Segmented
            aria-label="Signing algorithm"
            value={alg}
            onChange={setAlg}
            options={(["HS256", "HS384", "HS512"] as const).map((a) => ({ value: a, label: a }))}
          />
        </Panel>
        <Panel
          title="Payload"
          actions={
            <>
              <Button variant="ghost" size="sm" onClick={() => patchClaim("iat", nowSec())}>
                iat = now
              </Button>
              <Button variant="ghost" size="sm" onClick={() => patchClaim("exp", nowSec() + 3600)}>
                exp = +1h
              </Button>
              <Button variant="ghost" size="sm" onClick={() => patchClaim("exp", nowSec() + 86400)}>
                +24h
              </Button>
            </>
          }
        >
          <CodeEditor
            value={payload}
            onValueChange={setPayload}
            errorLine={!parsed.ok ? parsed.error.line : null}
            className="h-[240px]"
            aria-label="JWT payload JSON"
          />
        </Panel>
        <Panel
          title="Secret"
          htmlFor="jwt-sign-secret"
          actions={
            <Button variant="ghost" size="sm" onClick={() => {
              setSecret(randomSecret());
              setSecretIsB64(false);
            }}>
              <RefreshCw /> Random
            </Button>
          }
        >
          <Input
            id="jwt-sign-secret"
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            className="font-mono"
            autoComplete="off"
            spellCheck={false}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <ToggleRow label="Secret is Base64-encoded" htmlFor="jwt-sign-b64">
              <Switch id="jwt-sign-b64" checked={secretIsB64} onCheckedChange={setSecretIsB64} />
            </ToggleRow>
            {secretBits > 0 && secretBits < minBits && (
              <span className="text-xs text-warning">
                {secretBits}-bit secret — RFC 7518 requires ≥ {minBits} bits for {alg}
              </span>
            )}
          </div>
        </Panel>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <Panel
          title="Signed token"
          actions={
            <>
              <Button variant="ghost" size="sm" disabled={!token} onClick={() => onOpenInDecoder(token)}>
                Open in decoder
              </Button>
              <CopyButton value={token} label="Copy" variant="secondary" disabled={!token} />
            </>
          }
        >
          <Card className="min-h-[160px] p-4">
            {token ? (
              <ColoredToken token={token} />
            ) : (
              <p className="text-sm text-muted-foreground">{error ?? "Your token will appear here."}</p>
            )}
          </Card>
        </Panel>
        {error && token === "" && (
          <StatusLine tone="error">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
          </StatusLine>
        )}
        <StatusLine tone="muted">
          Header is generated automatically as <code className="font-mono">{`{"alg":"${alg}","typ":"JWT"}`}</code>. Signing happens
          locally with Web Crypto — your secret never leaves the browser.
        </StatusLine>
      </div>
    </div>
  );
}

export default function JwtTool() {
  const [tab, setTab] = useState("decode");
  const [token, setToken] = useState(SAMPLE_TOKEN);

  return (
    <Tabs value={tab} onValueChange={setTab}>
      <TabsList>
        <TabsTrigger value="decode">Decode & verify</TabsTrigger>
        <TabsTrigger value="encode">Encode & sign</TabsTrigger>
      </TabsList>
      <TabsContent value="decode">
        <Decoder token={token} setToken={setToken} />
      </TabsContent>
      <TabsContent value="encode">
        <Encoder
          onOpenInDecoder={(t) => {
            setToken(t);
            setTab("decode");
          }}
        />
      </TabsContent>
    </Tabs>
  );
}
