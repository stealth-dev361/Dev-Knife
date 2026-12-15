"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, FileDigit, Loader2, X, XCircle } from "lucide-react";

import { CopyButton } from "@/components/copy-button";
import { FileDrop } from "@/components/file-drop";
import { Panel, StatusLine, ToggleRow } from "@/components/panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/misc";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { utf8Encode, type Bytes } from "@/lib/encoding";
import { useDebounced } from "@/lib/hooks";
import { md5 } from "@/lib/md5";
import { bytesToHex, cn, errorMessage, formatBytes } from "@/lib/utils";

const ALGORITHMS = [
  { id: "MD5", bits: 128, note: "Checksums only — broken for security" },
  { id: "SHA-1", bits: 160, note: "Legacy — collisions are practical" },
  { id: "SHA-256", bits: 256, note: "Recommended default" },
  { id: "SHA-512", bits: 512, note: "Faster than SHA-256 on 64-bit CPUs" },
] as const;

type AlgId = (typeof ALGORITHMS)[number]["id"];
type Digests = Record<AlgId, string>;

async function digestAll(bytes: Bytes): Promise<Digests> {
  const [sha1, sha256, sha512] = await Promise.all(
    (["SHA-1", "SHA-256", "SHA-512"] as const).map(async (alg) => bytesToHex(new Uint8Array(await crypto.subtle.digest(alg, bytes)))),
  );
  return { MD5: md5(bytes), "SHA-1": sha1, "SHA-256": sha256, "SHA-512": sha512 };
}

function DigestList({ digests, loading, uppercase, expected }: { digests: Digests | null; loading: boolean; uppercase: boolean; expected: string }) {
  const normalizedExpected = expected.trim().toLowerCase().replace(/\s+/g, "");
  return (
    <Card className="divide-y overflow-hidden">
      {ALGORITHMS.map((alg) => {
        const raw = digests?.[alg.id] ?? "";
        const value = uppercase ? raw.toUpperCase() : raw;
        const match = normalizedExpected !== "" && raw === normalizedExpected;
        return (
          <div
            key={alg.id}
            className={cn("group flex flex-col gap-1.5 px-4 py-3 transition-colors sm:px-5", match && "bg-primary/[0.06]")}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium">{alg.id}</span>
                <span className="hidden text-xs text-muted-foreground sm:inline">
                  {alg.bits}-bit · {alg.note}
                </span>
                {match && (
                  <Badge>
                    <CheckCircle2 /> Match
                  </Badge>
                )}
              </div>
              <CopyButton value={value} disabled={!value} toastLabel={`${alg.id} copied`} />
            </div>
            {loading && !raw ? (
              <Skeleton className="h-5 w-full max-w-md" />
            ) : (
              <code className={cn("break-all font-mono text-[13px] leading-5", raw ? "text-foreground" : "text-muted-foreground/50")}>
                {value || "—"}
              </code>
            )}
          </div>
        );
      })}
    </Card>
  );
}

function useDigests(bytes: Bytes | null) {
  const [digests, setDigests] = useState<Digests | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useRef(0);

  useEffect(() => {
    const id = ++run.current;
    if (!bytes) {
      setDigests(null);
      return;
    }
    setLoading(true);
    digestAll(bytes)
      .then((d) => {
        if (id === run.current) {
          setDigests(d);
          setError(null);
        }
      })
      .catch((e) => id === run.current && setError(errorMessage(e)))
      .finally(() => id === run.current && setLoading(false));
  }, [bytes]);

  return { digests, loading, error };
}

function TextHasher({ uppercase, expected }: { uppercase: boolean; expected: string }) {
  const [text, setText] = useState("The quick brown fox jumps over the lazy dog");
  const debounced = useDebounced(text, 80);
  const bytes = useMemo(() => utf8Encode(debounced), [debounced]);
  const { digests, loading, error } = useDigests(bytes);

  return (
    <div className="flex flex-col gap-4">
      <Panel
        title="Input text"
        htmlFor="hash-text"
        description={`${bytes.length.toLocaleString()} bytes (UTF-8)`}
        actions={
          <Button variant="ghost" size="sm" onClick={() => setText("")} disabled={!text}>
            Clear
          </Button>
        }
      >
        <Textarea
          id="hash-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type or paste text — hashes update live"
          className="min-h-[140px] font-mono text-[13px]"
        />
      </Panel>
      {error && <StatusLine tone="error">{error}</StatusLine>}
      <DigestList digests={digests} loading={loading} uppercase={uppercase} expected={expected} />
    </div>
  );
}

function FileHasher({ uppercase, expected }: { uppercase: boolean; expected: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Bytes | null>(null);
  const [reading, setReading] = useState(false);
  const { digests, loading, error } = useDigests(bytes);

  const load = async (f: File) => {
    setFile(f);
    setBytes(null);
    setReading(true);
    try {
      setBytes(new Uint8Array(await f.arrayBuffer()));
    } finally {
      setReading(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {file ? (
        <Card className="flex items-center gap-3 p-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border bg-muted/40 text-primary">
            {reading || loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <FileDigit className="h-5 w-5" />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{file.name}</p>
            <p className="text-xs text-muted-foreground">
              {formatBytes(file.size)} · {file.type || "unknown type"}
              {(reading || loading) && " · hashing…"}
            </p>
          </div>
          <Button variant="ghost" size="icon-sm" aria-label="Remove file" onClick={() => { setFile(null); setBytes(null); }}>
            <X />
          </Button>
        </Card>
      ) : (
        <FileDrop onFile={load} title="Drop a file to hash" />
      )}
      {file && file.size > 512 * 1024 * 1024 && (
        <StatusLine tone="warn">Large file — hashing reads it fully into memory and may take a moment.</StatusLine>
      )}
      {error && <StatusLine tone="error">{error}</StatusLine>}
      {file && <DigestList digests={digests} loading={reading || loading} uppercase={uppercase} expected={expected} />}
    </div>
  );
}

export default function HashTool() {
  const [uppercase, setUppercase] = useState(false);
  const [expected, setExpected] = useState("");
  const trimmed = expected.trim();

  return (
    <div className="flex flex-col gap-6">
      <Tabs defaultValue="text">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="text">Text</TabsTrigger>
            <TabsTrigger value="file">File</TabsTrigger>
          </TabsList>
          <ToggleRow label="Uppercase hex" htmlFor="hash-upper">
            <Switch id="hash-upper" checked={uppercase} onCheckedChange={setUppercase} />
          </ToggleRow>
        </div>
        <TabsContent value="text">
          <TextHasher uppercase={uppercase} expected={expected} />
        </TabsContent>
        <TabsContent value="file">
          <FileHasher uppercase={uppercase} expected={expected} />
        </TabsContent>
      </Tabs>

      <Panel title="Compare with expected checksum" htmlFor="hash-expected" description="optional">
        <div className="relative">
          <Input
            id="hash-expected"
            value={expected}
            onChange={(e) => setExpected(e.target.value)}
            placeholder="Paste a published checksum to verify it matches"
            className="pr-9 font-mono"
            spellCheck={false}
          />
          {trimmed && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Clear expected checksum"
              className="absolute right-1 top-1/2 -translate-y-1/2 active:-translate-y-1/2"
              onClick={() => setExpected("")}
            >
              <XCircle />
            </Button>
          )}
        </div>
        {trimmed && !/^[0-9a-fA-F\s]+$/.test(trimmed) && (
          <p className="text-xs text-warning">Checksums are hexadecimal — this value contains other characters.</p>
        )}
      </Panel>
    </div>
  );
}
