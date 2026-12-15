"use client";

import { useMemo, useState } from "react";
import { ArrowLeftRight, Braces, CheckCircle2, Download, GitCompare, Minus, Plus, XCircle } from "lucide-react";

import { CodeEditor } from "@/components/code-editor";
import { CopyButton } from "@/components/copy-button";
import { JsonView } from "@/components/json-view";
import { EmptyState, Panel, StatusLine, ToggleRow } from "@/components/panel";
import { Segmented } from "@/components/segmented";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDebounced } from "@/lib/hooks";
import {
  describeType,
  diffJson,
  diffJsonTree,
  jsonStats,
  parseJson,
  sortKeysDeep,
  type JsonValue,
} from "@/lib/json";
import { cn, downloadBlob, formatBytes } from "@/lib/utils";

const SAMPLE = `{
  "name": "devknife",
  "version": "1.4.0",
  "private": true,
  "keywords": ["tools", "json", "developer"],
  "author": { "name": "Ada Lovelace", "url": null },
  "stats": { "tools": 13, "rating": 4.9, "tracking": false }
}`;

const BROKEN_SAMPLE = `{
  "name": "devknife",
  "version": "1.4.0",
  'private': true,
  "keywords": ["tools", "json",],
}`;

type Indent = "2" | "4" | "tab";

function Formatter() {
  const [input, setInput] = useState(SAMPLE);
  const [mode, setMode] = useState<"format" | "minify">("format");
  const [indent, setIndent] = useState<Indent>("2");
  const [sortKeys, setSortKeys] = useState(false);
  const debounced = useDebounced(input, 100);

  const parsed = useMemo(() => (debounced.trim() === "" ? null : parseJson(debounced)), [debounced]);

  const output = useMemo(() => {
    if (!parsed?.ok) return "";
    const value = sortKeys ? sortKeysDeep(parsed.value) : parsed.value;
    if (mode === "minify") return JSON.stringify(value);
    return JSON.stringify(value, null, indent === "tab" ? "\t" : Number(indent));
  }, [parsed, mode, indent, sortKeys]);

  const stats = useMemo(() => (parsed?.ok ? jsonStats(parsed.value) : null), [parsed]);
  const errorLine = parsed && !parsed.ok && debounced === input ? parsed.error.line : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          aria-label="Output mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: "format", label: "Format" },
            { value: "minify", label: "Minify" },
          ]}
        />
        {mode === "format" && (
          <Segmented
            aria-label="Indentation"
            size="sm"
            value={indent}
            onChange={setIndent}
            options={[
              { value: "2", label: "2 spaces" },
              { value: "4", label: "4 spaces" },
              { value: "tab", label: "Tabs" },
            ]}
          />
        )}
        <ToggleRow label="Sort keys" htmlFor="json-sort">
          <Switch id="json-sort" checked={sortKeys} onCheckedChange={setSortKeys} />
        </ToggleRow>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel
          title="Input"
          actions={
            <>
              <Button variant="ghost" size="sm" onClick={() => setInput(SAMPLE)}>
                Sample
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setInput(BROKEN_SAMPLE)}>
                Broken sample
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setInput("")} disabled={!input}>
                Clear
              </Button>
            </>
          }
        >
          <CodeEditor
            value={input}
            onValueChange={setInput}
            errorLine={errorLine}
            placeholder="Paste JSON here…"
            className="h-[420px]"
            aria-label="JSON input"
          />
        </Panel>
        <Panel
          title="Output"
          actions={
            <>
              <Button
                variant="ghost"
                size="sm"
                disabled={!output}
                onClick={() => downloadBlob(output, mode === "minify" ? "data.min.json" : "data.json", "application/json")}
              >
                <Download /> Download
              </Button>
              <Button variant="ghost" size="sm" disabled={!output} onClick={() => setInput(output)}>
                Use as input
              </Button>
              <CopyButton value={output} label="Copy" variant="secondary" disabled={!output} />
            </>
          }
        >
          <Card className="h-[420px] overflow-hidden">
            {output ? (
              <JsonView value={output} wrap={mode === "minify"} className="h-full p-3" />
            ) : (
              <div className="flex h-full items-center justify-center p-6">
                <EmptyState icon={<Braces />} title={parsed && !parsed.ok ? "Fix the error to see output" : "Waiting for JSON"} className="border-0">
                  {parsed && !parsed.ok ? `Line ${parsed.error.line}, column ${parsed.error.column}` : "Paste or type JSON on the left."}
                </EmptyState>
              </div>
            )}
          </Card>
        </Panel>
      </div>

      {parsed && !parsed.ok && (
        <StatusLine tone="error">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <strong className="font-semibold">
              Line {parsed.error.line}, column {parsed.error.column}:
            </strong>{" "}
            {parsed.error.message}
          </span>
        </StatusLine>
      )}
      {parsed?.ok && stats && (
        <StatusLine tone="ok">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Valid JSON · {describeType(parsed.value)} · {stats.keys.toLocaleString()} keys · depth {stats.depth} ·{" "}
            {formatBytes(new Blob([input]).size)} → {formatBytes(new Blob([output]).size)}
          </span>
        </StatusLine>
      )}
    </div>
  );
}

const DIFF_LEFT = `{
  "id": 42,
  "name": "Ada",
  "roles": ["admin", "editor"],
  "settings": { "theme": "dark", "beta": false },
  "lastLogin": "2026-01-10"
}`;

const DIFF_RIGHT = `{
  "name": "Ada Lovelace",
  "id": 42,
  "roles": ["admin", "viewer", "billing"],
  "settings": { "theme": "dark", "beta": true, "locale": "en-GB" }
}`;

function preview(v: JsonValue | undefined): string {
  if (v === undefined) return "";
  const s = JSON.stringify(v);
  return s.length > 80 ? `${s.slice(0, 77)}…` : s;
}

function Differ() {
  const [left, setLeft] = useState(DIFF_LEFT);
  const [right, setRight] = useState(DIFF_RIGHT);
  const [view, setView] = useState<"tree" | "list">("tree");
  const dl = useDebounced(left, 150);
  const dr = useDebounced(right, 150);

  const pl = useMemo(() => parseJson(dl), [dl]);
  const pr = useMemo(() => parseJson(dr), [dr]);
  const ready = pl.ok && pr.ok;

  const changes = useMemo(() => (pl.ok && pr.ok ? diffJson(pl.value, pr.value) : []), [pl, pr]);
  const tree = useMemo(() => (pl.ok && pr.ok && view === "tree" ? diffJsonTree(pl.value, pr.value) : []), [pl, pr, view]);
  const counts = {
    added: changes.filter((c) => c.kind === "added").length,
    removed: changes.filter((c) => c.kind === "removed").length,
    changed: changes.filter((c) => c.kind === "changed").length,
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-[1fr_auto_1fr]">
        <Panel title="Original">
          <CodeEditor
            value={left}
            onValueChange={setLeft}
            errorLine={!pl.ok && dl === left ? pl.error.line : null}
            className="h-[280px]"
            aria-label="Original JSON"
          />
          {!pl.ok && <p className="text-xs text-destructive">Line {pl.error.line}: {pl.error.message}</p>}
        </Panel>
        <div className="flex items-center justify-center lg:pt-10">
          <Button
            variant="outline"
            size="icon"
            aria-label="Swap sides"
            onClick={() => {
              setLeft(right);
              setRight(left);
            }}
          >
            <ArrowLeftRight className="rotate-90 lg:rotate-0" />
          </Button>
        </div>
        <Panel title="Modified">
          <CodeEditor
            value={right}
            onValueChange={setRight}
            errorLine={!pr.ok && dr === right ? pr.error.line : null}
            className="h-[280px]"
            aria-label="Modified JSON"
          />
          {!pr.ok && <p className="text-xs text-destructive">Line {pr.error.line}: {pr.error.message}</p>}
        </Panel>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {ready && changes.length === 0 ? (
            <Badge>
              <CheckCircle2 /> Structurally identical
            </Badge>
          ) : ready ? (
            <>
              <Badge>
                <Plus /> {counts.added} added
              </Badge>
              <Badge variant="destructive">
                <Minus /> {counts.removed} removed
              </Badge>
              <Badge variant="warning">{counts.changed} changed</Badge>
            </>
          ) : (
            <Badge variant="secondary">Fix JSON errors to compare</Badge>
          )}
        </div>
        <Segmented
          aria-label="Diff view"
          size="sm"
          value={view}
          onChange={setView}
          options={[
            { value: "tree", label: "Tree" },
            { value: "list", label: "Changes" },
          ]}
        />
      </div>

      {ready && (
        <Card className="max-h-[520px] overflow-auto">
          {view === "tree" ? (
            <div className="min-w-max whitespace-pre py-2 font-mono text-[13px] leading-6">
              {tree.map((line, i) => (
                <div
                  key={i}
                  className={cn(
                    "flex pr-4",
                    line.kind === "added" && "bg-[hsl(var(--diff-add-bg))]",
                    line.kind === "removed" && "bg-[hsl(var(--diff-del-bg))]",
                  )}
                >
                  <span
                    className={cn(
                      "w-8 shrink-0 select-none text-center",
                      line.kind === "added" ? "text-primary" : line.kind === "removed" ? "text-destructive" : "text-transparent",
                    )}
                  >
                    {line.kind === "added" ? "+" : line.kind === "removed" ? "−" : " "}
                  </span>
                  <span className={cn(line.kind === "same" && "text-muted-foreground")} style={{ paddingLeft: `${line.indent * 2}ch` }}>
                    {line.text}
                  </span>
                </div>
              ))}
            </div>
          ) : changes.length === 0 ? (
            <div className="p-6">
              <EmptyState icon={<GitCompare />} title="No differences" className="border-0" />
            </div>
          ) : (
            <ul className="divide-y">
              {changes.map((c, i) => (
                <li key={i} className="flex flex-col gap-1 px-4 py-2.5 text-sm sm:flex-row sm:items-baseline sm:gap-4">
                  <span className="flex shrink-0 items-center gap-2 sm:w-[40%]">
                    <Badge variant={c.kind === "added" ? "default" : c.kind === "removed" ? "destructive" : "warning"} className="w-[70px] justify-center">
                      {c.kind}
                    </Badge>
                    <code className="break-all font-mono text-[13px]">{c.path}</code>
                  </span>
                  <span className="min-w-0 break-all font-mono text-[13px]">
                    {c.kind !== "added" && <span className="text-destructive line-through decoration-destructive/40">{preview(c.left)}</span>}
                    {c.kind === "changed" && <span className="mx-2 text-muted-foreground">→</span>}
                    {c.kind !== "removed" && <span className="text-primary">{preview(c.right)}</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}

export default function JsonTool() {
  return (
    <Tabs defaultValue="format">
      <TabsList>
        <TabsTrigger value="format">
          <Braces /> Format & validate
        </TabsTrigger>
        <TabsTrigger value="diff">
          <GitCompare /> Structural diff
        </TabsTrigger>
      </TabsList>
      <TabsContent value="format">
        <Formatter />
      </TabsContent>
      <TabsContent value="diff">
        <Differ />
      </TabsContent>
    </Tabs>
  );
}
