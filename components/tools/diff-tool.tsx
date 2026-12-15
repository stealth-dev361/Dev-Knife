"use client";

import { useMemo, useState, type ReactNode } from "react";
import { diffChars, diffLines, diffWordsWithSpace, type Change } from "diff";
import { ArrowLeftRight, CheckCircle2, Minus, Plus } from "lucide-react";

import { CodeEditor } from "@/components/code-editor";
import { Panel, StatusLine, ToggleRow } from "@/components/panel";
import { Segmented } from "@/components/segmented";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { useDebounced } from "@/lib/hooks";
import { parseJson, sortKeysDeep } from "@/lib/json";
import { cn } from "@/lib/utils";

type Inline = "none" | "words" | "chars";
type View = "split" | "unified";

interface Side {
  num: number;
  text: string;
  kind: "same" | "added" | "removed";
  segments?: { text: string; changed: boolean }[];
}

interface Row {
  left: Side | null;
  right: Side | null;
}

const LEFT_SAMPLE = `function greet(user) {
  const name = user.name || "stranger";
  console.log("Hello, " + name + "!");
  return true;
}

export default greet;`;

const RIGHT_SAMPLE = `function greet(user, greeting = "Hello") {
  const name = user?.name ?? "stranger";
  console.log(\`\${greeting}, \${name}!\`);
  return true;
}

// Re-exported for the CLI
export default greet;`;

function splitLines(text: string): string[] {
  if (text === "") return [];
  const lines = text.split(/\r\n|\n/);
  if (lines[lines.length - 1] === "") lines.pop();
  return lines;
}

function inlineSegments(a: string, b: string, mode: Inline, ignoreCase: boolean) {
  const parts: Change[] = mode === "chars" ? diffChars(a, b, { ignoreCase }) : diffWordsWithSpace(a, b, { ignoreCase });
  const left: { text: string; changed: boolean }[] = [];
  const right: { text: string; changed: boolean }[] = [];
  for (const p of parts) {
    if (!p.added) left.push({ text: p.value, changed: !!p.removed });
    if (!p.removed) right.push({ text: p.value, changed: !!p.added });
  }
  return { left, right };
}

function buildRows(a: string, b: string, opts: { ignoreWhitespace: boolean; ignoreCase: boolean; inline: Inline }): Row[] {
  const leftLines = splitLines(a);
  const rightLines = splitLines(b);
  const changes = diffLines(a, b, { ignoreWhitespace: opts.ignoreWhitespace, ignoreCase: opts.ignoreCase });
  const rows: Row[] = [];
  let li = 0;
  let ri = 0;

  const lineCount = (c: Change) => c.count ?? splitLines(c.value).length;

  for (let i = 0; i < changes.length; i++) {
    const c = changes[i];
    const n = lineCount(c);
    if (!c.added && !c.removed) {
      for (let k = 0; k < n; k++) {
        rows.push({
          left: { num: li + 1, text: leftLines[li] ?? "", kind: "same" },
          right: { num: ri + 1, text: rightLines[ri] ?? "", kind: "same" },
        });
        li++;
        ri++;
      }
      continue;
    }
    if (c.removed && changes[i + 1]?.added) {
      // A removal followed by an addition = modified lines: pair them up.
      const m = lineCount(changes[i + 1]);
      for (let k = 0; k < Math.max(n, m); k++) {
        const left: Side | null = k < n ? { num: li + 1, text: leftLines[li] ?? "", kind: "removed" } : null;
        const right: Side | null = k < m ? { num: ri + 1, text: rightLines[ri] ?? "", kind: "added" } : null;
        if (left && right && opts.inline !== "none") {
          const seg = inlineSegments(left.text, right.text, opts.inline, opts.ignoreCase);
          left.segments = seg.left;
          right.segments = seg.right;
        }
        if (k < n) li++;
        if (k < m) ri++;
        rows.push({ left, right });
      }
      i++;
      continue;
    }
    for (let k = 0; k < n; k++) {
      if (c.removed) {
        rows.push({ left: { num: li + 1, text: leftLines[li] ?? "", kind: "removed" }, right: null });
        li++;
      } else {
        rows.push({ left: null, right: { num: ri + 1, text: rightLines[ri] ?? "", kind: "added" } });
        ri++;
      }
    }
  }
  return rows;
}

function LineText({ side }: { side: Side }): ReactNode {
  if (!side.segments) return side.text || " ";
  return side.segments.map((s, i) =>
    s.changed ? (
      <mark
        key={i}
        className={cn(
          "rounded-[2px] text-inherit",
          side.kind === "added" ? "bg-[hsl(var(--diff-add-strong))]" : "bg-[hsl(var(--diff-del-strong))]",
        )}
      >
        {s.text}
      </mark>
    ) : (
      <span key={i}>{s.text}</span>
    ),
  );
}

const rowBg = (kind?: Side["kind"]) =>
  kind === "added" ? "bg-[hsl(var(--diff-add-bg))]" : kind === "removed" ? "bg-[hsl(var(--diff-del-bg))]" : "";

function Gutter({ num, kind }: { num?: number; kind?: Side["kind"] }) {
  return (
    <>
      <span className="w-11 shrink-0 select-none pr-2 text-right text-muted-foreground/50">{num ?? ""}</span>
      <span
        className={cn(
          "w-5 shrink-0 select-none text-center",
          kind === "added" ? "text-primary" : kind === "removed" ? "text-destructive" : "text-transparent",
        )}
      >
        {kind === "added" ? "+" : kind === "removed" ? "−" : " "}
      </span>
    </>
  );
}

function SplitView({ rows }: { rows: Row[] }) {
  // One grid row per diff row keeps both sides aligned even when long lines wrap.
  return (
    <div className="min-w-[720px] py-1 font-mono text-[13px] leading-6">
      {rows.map((row, i) => (
        <div key={i} className="grid grid-cols-2 divide-x">
          {(["left", "right"] as const).map((side) => {
            const s = row[side];
            return (
              <div key={side} className={cn("flex min-w-0", s ? rowBg(s.kind) : "bg-muted/30")}>
                <Gutter num={s?.num} kind={s?.kind} />
                <span className="min-w-0 flex-1 whitespace-pre-wrap break-all pr-3">{s ? <LineText side={s} /> : " "}</span>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function UnifiedView({ rows }: { rows: Row[] }) {
  const lines: { side: Side; leftNum?: number; rightNum?: number }[] = [];
  // Group consecutive modified rows so removals print before additions, like `git diff`.
  let buffer: Row[] = [];
  const flush = () => {
    buffer.forEach((r) => r.left && lines.push({ side: r.left, leftNum: r.left.num }));
    buffer.forEach((r) => r.right && lines.push({ side: r.right, rightNum: r.right.num }));
    buffer = [];
  };
  for (const r of rows) {
    if (r.left?.kind === "same" && r.right) {
      flush();
      lines.push({ side: r.right, leftNum: r.left.num, rightNum: r.right.num });
    } else buffer.push(r);
  }
  flush();

  return (
    <div className="py-1 font-mono text-[13px] leading-6">
      {lines.map((l, i) => (
        <div key={i} className={cn("flex", rowBg(l.side.kind))}>
          <span className="w-10 shrink-0 select-none pr-1 text-right text-muted-foreground/50">{l.leftNum ?? ""}</span>
          <Gutter num={l.rightNum} kind={l.side.kind} />
          <span className="min-w-0 flex-1 whitespace-pre-wrap break-all pr-3">
            <LineText side={l.side} />
          </span>
        </div>
      ))}
    </div>
  );
}

function normalizeJson(text: string): { text: string; error: string | null } {
  if (text.trim() === "") return { text, error: null };
  const parsed = parseJson(text);
  if (!parsed.ok) return { text, error: `line ${parsed.error.line}: ${parsed.error.message}` };
  return { text: JSON.stringify(sortKeysDeep(parsed.value), null, 2), error: null };
}

export default function DiffTool() {
  const [left, setLeft] = useState(LEFT_SAMPLE);
  const [right, setRight] = useState(RIGHT_SAMPLE);
  const [view, setView] = useState<View>("split");
  const [inline, setInline] = useState<Inline>("words");
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
  const [ignoreCase, setIgnoreCase] = useState(false);
  const [jsonMode, setJsonMode] = useState(false);

  const dl = useDebounced(left, 150);
  const dr = useDebounced(right, 150);

  const prepared = useMemo(() => {
    if (!jsonMode) return { a: dl, b: dr, errors: [] as string[] };
    const na = normalizeJson(dl);
    const nb = normalizeJson(dr);
    const errors = [na.error && `Original JSON, ${na.error}`, nb.error && `Modified JSON, ${nb.error}`].filter((e): e is string => !!e);
    return { a: na.text, b: nb.text, errors };
  }, [dl, dr, jsonMode]);

  const rows = useMemo(
    () => buildRows(prepared.a, prepared.b, { ignoreWhitespace, ignoreCase, inline }),
    [prepared, ignoreWhitespace, ignoreCase, inline],
  );

  const added = rows.filter((r) => r.right?.kind === "added").length;
  const removed = rows.filter((r) => r.left?.kind === "removed").length;
  const identical = added === 0 && removed === 0;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 lg:grid-cols-[1fr_auto_1fr]">
        <Panel
          title="Original"
          actions={
            <Button variant="ghost" size="sm" onClick={() => setLeft("")} disabled={!left}>
              Clear
            </Button>
          }
        >
          <CodeEditor value={left} onValueChange={setLeft} className="h-[260px]" placeholder="Paste the original text" aria-label="Original text" />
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
        <Panel
          title="Modified"
          actions={
            <Button variant="ghost" size="sm" onClick={() => setRight("")} disabled={!right}>
              Clear
            </Button>
          }
        >
          <CodeEditor value={right} onValueChange={setRight} className="h-[260px]" placeholder="Paste the changed text" aria-label="Modified text" />
        </Panel>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border bg-card/50 p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-3">
          <Segmented
            aria-label="View"
            size="sm"
            value={view}
            onChange={setView}
            options={[
              { value: "split", label: "Split" },
              { value: "unified", label: "Unified" },
            ]}
          />
          <Segmented
            aria-label="Inline highlighting"
            size="sm"
            value={inline}
            onChange={setInline}
            options={[
              { value: "none", label: "Lines only" },
              { value: "words", label: "Words" },
              { value: "chars", label: "Characters" },
            ]}
          />
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <ToggleRow label="Ignore whitespace" htmlFor="diff-ws">
            <Switch id="diff-ws" checked={ignoreWhitespace} onCheckedChange={setIgnoreWhitespace} />
          </ToggleRow>
          <ToggleRow label="Ignore case" htmlFor="diff-case">
            <Switch id="diff-case" checked={ignoreCase} onCheckedChange={setIgnoreCase} />
          </ToggleRow>
          <ToggleRow label="Normalize JSON (sort keys, re-indent)" htmlFor="diff-json">
            <Switch id="diff-json" checked={jsonMode} onCheckedChange={setJsonMode} />
          </ToggleRow>
        </div>
      </div>

      {prepared.errors.map((e) => (
        <StatusLine key={e} tone="warn">
          Couldn&apos;t parse {e} — diffing raw text instead.
        </StatusLine>
      ))}

      <div className="flex flex-wrap items-center gap-2">
        {identical ? (
          <Badge>
            <CheckCircle2 /> No differences
          </Badge>
        ) : (
          <>
            <Badge>
              <Plus /> {added} addition{added === 1 ? "" : "s"}
            </Badge>
            <Badge variant="destructive">
              <Minus /> {removed} removal{removed === 1 ? "" : "s"}
            </Badge>
          </>
        )}
        <span className="text-xs text-muted-foreground">{rows.length} lines compared</span>
      </div>

      <Card className="max-h-[640px] overflow-auto">
        {rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">Paste text into both panes to compare.</p>
        ) : view === "split" ? (
          <SplitView rows={rows} />
        ) : (
          <UnifiedView rows={rows} />
        )}
      </Card>
    </div>
  );
}
