"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDownUp, Download, FileIcon, X } from "lucide-react";

import { CopyButton } from "@/components/copy-button";
import { FileDrop } from "@/components/file-drop";
import { EmptyState, Panel, StatusLine, ToggleRow } from "@/components/panel";
import { Segmented } from "@/components/segmented";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  base64ToBytes,
  bytesToBase64,
  looksLikeBase64Text,
  sniffFileType,
  toBase64Url,
  utf8DecodeStrict,
  utf8Encode,
} from "@/lib/encoding";
import { downloadBlob, errorMessage, formatBytes } from "@/lib/utils";

type Mode = "auto" | "encode" | "decode";

function TextMode() {
  const [input, setInput] = useState("Hello, world! 👋 Ünïcödé works too.");
  const [mode, setMode] = useState<Mode>("auto");
  const [urlSafe, setUrlSafe] = useState(false);

  const result = useMemo(() => {
    if (input === "") return { output: "", direction: null as "encode" | "decode" | null, error: null as string | null };
    const direction = mode === "auto" ? (looksLikeBase64Text(input) ? "decode" : "encode") : mode;
    try {
      if (direction === "encode") {
        const b64 = bytesToBase64(utf8Encode(input));
        return { output: urlSafe ? toBase64Url(b64) : b64, direction, error: null };
      }
      const bytes = base64ToBytes(input);
      try {
        return { output: utf8DecodeStrict(bytes), direction, error: null };
      } catch {
        return {
          output: "",
          direction,
          error: `Decoded ${bytes.length} bytes, but they are not valid UTF-8 text. It's probably binary — use the File tab to download it.`,
        };
      }
    } catch (e) {
      return { output: "", direction, error: errorMessage(e) };
    }
  }, [input, mode, urlSafe]);

  const swap = () => {
    if (!result.output) return;
    setInput(result.output);
    if (mode !== "auto") setMode(mode === "encode" ? "decode" : "encode");
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          aria-label="Direction"
          value={mode}
          onChange={setMode}
          options={[
            { value: "auto", label: "Auto-detect" },
            { value: "encode", label: "Encode" },
            { value: "decode", label: "Decode" },
          ]}
        />
        <ToggleRow label="URL-safe (Base64URL)" htmlFor="b64-urlsafe">
          <Switch id="b64-urlsafe" checked={urlSafe} onCheckedChange={setUrlSafe} />
        </ToggleRow>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_auto_1fr]">
        <Panel
          title="Input"
          htmlFor="b64-input"
          description={mode === "auto" && result.direction ? `detected: ${result.direction === "decode" ? "Base64" : "plain text"}` : undefined}
          actions={
            <Button variant="ghost" size="sm" onClick={() => setInput("")} disabled={!input}>
              Clear
            </Button>
          }
        >
          <Textarea
            id="b64-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Text to encode, or Base64 to decode"
            className="min-h-[260px] font-mono text-[13px] leading-6"
          />
        </Panel>
        <div className="flex items-center justify-center lg:pt-10">
          <Button variant="outline" size="icon" onClick={swap} disabled={!result.output} aria-label="Use output as input">
            <ArrowDownUp className="lg:-rotate-90" />
          </Button>
        </div>
        <Panel
          title={result.direction === "decode" ? "Decoded text" : "Base64"}
          actions={
            <>
              {result.direction && (
                <Badge variant="secondary" className="mr-1">
                  {result.direction === "encode" ? "Encoded" : "Decoded"}
                </Badge>
              )}
              <CopyButton value={result.output} disabled={!result.output} />
            </>
          }
        >
          <Textarea
            readOnly
            value={result.output}
            aria-label="Output"
            placeholder="Output appears here"
            className="min-h-[260px] break-all font-mono text-[13px] leading-6"
          />
        </Panel>
      </div>

      {result.error && <StatusLine tone="error">{result.error}</StatusLine>}
      {result.output && (
        <p className="text-xs text-muted-foreground">
          {formatBytes(utf8Encode(input).length)} in → {formatBytes(utf8Encode(result.output).length)} out
        </p>
      )}
    </div>
  );
}

function FileEncode() {
  const [file, setFile] = useState<File | null>(null);
  const [b64, setB64] = useState("");
  const [asDataUri, setAsDataUri] = useState(false);

  const load = async (f: File) => {
    setFile(f);
    setB64(bytesToBase64(new Uint8Array(await f.arrayBuffer())));
  };

  const mime = file?.type || "application/octet-stream";
  const output = asDataUri ? `data:${mime};base64,${b64}` : b64;
  const isImage = file?.type.startsWith("image/");
  const preview = output.length > 20_000 ? `${output.slice(0, 20_000)}…` : output;

  if (!file) return <FileDrop onFile={load} title="Drop a file to convert to Base64" />;

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex items-center gap-3 p-4">
        {isImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`data:${mime};base64,${b64}`} alt="" className="h-12 w-12 rounded-md border object-cover" />
        ) : (
          <div className="flex h-12 w-12 items-center justify-center rounded-md border bg-muted/40 text-primary">
            <FileIcon className="h-5 w-5" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{file.name}</p>
          <p className="text-xs text-muted-foreground">
            {formatBytes(file.size)} → {formatBytes(output.length)} Base64
          </p>
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="Remove file" onClick={() => { setFile(null); setB64(""); }}>
          <X />
        </Button>
      </Card>
      <Panel
        title="Output"
        actions={
          <>
            <ToggleRow label="Data URI" htmlFor="b64-datauri">
              <Switch id="b64-datauri" checked={asDataUri} onCheckedChange={setAsDataUri} />
            </ToggleRow>
            <CopyButton value={() => output} label="Copy" variant="secondary" className="ml-2" />
          </>
        }
      >
        <Textarea readOnly value={preview} aria-label="Base64 output" className="min-h-[200px] break-all font-mono text-xs leading-5" />
        {output.length > 20_000 && (
          <p className="text-xs text-muted-foreground">Preview truncated for performance — Copy includes the full value.</p>
        )}
      </Panel>
    </div>
  );
}

function FileDecode() {
  const [input, setInput] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);

  const decoded = useMemo(() => {
    const trimmed = input.trim();
    if (!trimmed) return null;
    try {
      const dataUri = /^data:([^;,]+)?(?:;[^,]*)?;base64,/i.exec(trimmed);
      const bytes = base64ToBytes(dataUri ? trimmed.slice(dataUri[0].length) : trimmed);
      const sniffed = sniffFileType(bytes);
      const mime = dataUri?.[1] ?? sniffed?.mime ?? "application/octet-stream";
      const ext = sniffed?.ext ?? (mime.split("/")[1]?.replace(/\W.*/, "") || "bin");
      return { ok: true as const, bytes, mime, ext };
    } catch (e) {
      return { ok: false as const, error: errorMessage(e) };
    }
  }, [input]);

  useEffect(() => {
    if (!decoded?.ok || !decoded.mime.startsWith("image/")) {
      setImageUrl(null);
      return;
    }
    const url = URL.createObjectURL(new Blob([decoded.bytes], { type: decoded.mime }));
    setImageUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [decoded]);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Base64 or data URI" htmlFor="b64-file-in">
        <Textarea
          id="b64-file-in"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Paste Base64 or data:image/png;base64,…"
          className="min-h-[240px] break-all font-mono text-xs leading-5"
        />
      </Panel>
      <Panel title="Result">
        {!decoded ? (
          <EmptyState icon={<FileIcon />} title="Paste Base64 to decode a file" className="min-h-[240px]">
            The file type is detected from its magic bytes.
          </EmptyState>
        ) : !decoded.ok ? (
          <StatusLine tone="error">{decoded.error}</StatusLine>
        ) : (
          <Card className="flex min-h-[240px] flex-col items-center justify-center gap-4 p-6 text-center">
            {imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imageUrl} alt="Decoded preview" className="max-h-40 max-w-full rounded-lg border object-contain" />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-xl border bg-muted/40 text-primary">
                <FileIcon className="h-6 w-6" />
              </div>
            )}
            <div>
              <p className="font-mono text-sm">{decoded.mime}</p>
              <p className="text-xs text-muted-foreground">{formatBytes(decoded.bytes.length)}</p>
            </div>
            <Button onClick={() => downloadBlob(decoded.bytes, `decoded.${decoded.ext}`, decoded.mime)}>
              <Download /> Download .{decoded.ext}
            </Button>
          </Card>
        )}
      </Panel>
    </div>
  );
}

export default function Base64Tool() {
  return (
    <Tabs defaultValue="text">
      <TabsList>
        <TabsTrigger value="text">Text</TabsTrigger>
        <TabsTrigger value="file-encode">File → Base64</TabsTrigger>
        <TabsTrigger value="file-decode">Base64 → File</TabsTrigger>
      </TabsList>
      <TabsContent value="text">
        <TextMode />
      </TabsContent>
      <TabsContent value="file-encode">
        <FileEncode />
      </TabsContent>
      <TabsContent value="file-decode">
        <FileDecode />
      </TabsContent>
    </Tabs>
  );
}
