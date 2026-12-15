"use client";

import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, Loader2, Regex as RegexIcon, Timer } from "lucide-react";

import { CopyButton } from "@/components/copy-button";
import { EmptyState, Panel, StatusLine } from "@/components/panel";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/misc";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useDebounced } from "@/lib/hooks";
import { cn } from "@/lib/utils";

interface MatchInfo {
  index: number;
  end: number;
  text: string;
  groups: (string | undefined)[];
  named: Record<string, string | undefined> | null;
}

interface WorkerResult {
  id: number;
  ok: boolean;
  matches?: MatchInfo[];
  truncated?: boolean;
  replaced?: string;
  error?: string;
}

const MAX_MATCHES = 1000;
const TIMEOUT_MS = 1500;

/** Runs inside a Web Worker so a catastrophic pattern can be killed without freezing the UI. */
const WORKER_SOURCE = `
self.onmessage = function (e) {
  var d = e.data;
  try {
    var global = d.flags.indexOf("g") !== -1;
    var re = new RegExp(d.pattern, global ? d.flags : d.flags + "g");
    var matches = [];
    var truncated = false;
    var m;
    while ((m = re.exec(d.text)) !== null) {
      matches.push({
        index: m.index,
        end: m.index + m[0].length,
        text: m[0],
        groups: Array.prototype.slice.call(m, 1),
        named: m.groups ? Object.assign({}, m.groups) : null
      });
      if (m[0].length === 0) re.lastIndex++;
      if (!global) break;
      if (matches.length >= ${MAX_MATCHES}) { truncated = true; break; }
    }
    var replaced = null;
    if (d.replacement !== null) {
      replaced = d.text.replace(new RegExp(d.pattern, d.flags), d.replacement);
    }
    self.postMessage({ id: d.id, ok: true, matches: matches, truncated: truncated, replaced: replaced });
  } catch (err) {
    self.postMessage({ id: d.id, ok: false, error: String(err && err.message || err) });
  }
};
`;

const FLAGS = [
  { flag: "g", name: "global", help: "Find all matches, not just the first" },
  { flag: "i", name: "ignore case", help: "Case-insensitive matching" },
  { flag: "m", name: "multiline", help: "^ and $ match at line breaks" },
  { flag: "s", name: "dotAll", help: ". also matches newlines" },
  { flag: "u", name: "unicode", help: "Full Unicode matching and \\u{…} escapes" },
  { flag: "y", name: "sticky", help: "Match only at lastIndex (consecutive matches)" },
] as const;

const PRESETS: { name: string; pattern: string; flags: string }[] = [
  { name: "ISO date (named groups)", pattern: String.raw`(?<year>\d{4})-(?<month>0[1-9]|1[0-2])-(?<day>0[1-9]|[12]\d|3[01])`, flags: "g" },
  { name: "Email address", pattern: String.raw`[\w.+-]+@[\w-]+(?:\.[\w-]+)+`, flags: "gi" },
  { name: "URL", pattern: String.raw`https?:\/\/[^\s/$.?#][^\s]*`, flags: "gi" },
  { name: "IPv4 address", pattern: String.raw`\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b`, flags: "g" },
  { name: "Hex color", pattern: String.raw`#(?:[0-9a-fA-F]{3}){1,2}\b`, flags: "g" },
  { name: "UUID", pattern: String.raw`\b[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b`, flags: "gi" },
  { name: "Semantic version", pattern: String.raw`\bv?(?<major>0|[1-9]\d*)\.(?<minor>0|[1-9]\d*)\.(?<patch>0|[1-9]\d*)(?:-(?<pre>[\w.-]+))?\b`, flags: "g" },
  { name: "Phone number (intl.)", pattern: String.raw`\+\d{1,3}[\s.-]?\(?\d{1,4}\)?(?:[\s.-]?\d{2,4}){2,3}`, flags: "g" },
  { name: "HTML tag", pattern: String.raw`<(?<tag>[a-z][a-z0-9]*)\b[^>]*>`, flags: "gi" },
  { name: "Slug", pattern: String.raw`^[a-z0-9]+(?:-[a-z0-9]+)*$`, flags: "gm" },
  { name: "Strong password", pattern: String.raw`^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^\w\s]).{12,}$`, flags: "gm" },
];

const SAMPLE_TEXT = `Release v2.14.0-beta.1 shipped on 2026-03-14, hotfix v2.14.1 on 2026-04-02.
Contact: ada.lovelace+news@example.com, ops@devknife.io
Docs: https://example.com/docs?page=2#regex  Status: http://status.example.org
Servers: 192.168.1.20, 10.0.0.255, 256.1.1.1 (invalid)
Brand colors: #2ee59d #fff #1e1e2e
Request ID: 018f4e6a-3b7c-7d21-9a4e-6f1b2c3d4e5f
Call +1 (415) 555-0134 or +44 20 7946 0958
<div class="card"><a href="/home">Home</a></div>
my-awesome-post
Tr0ub4dor&3xyz!`;

type RunState = { status: "idle" | "running" | "done" | "timeout" | "error"; result?: WorkerResult };

function useRegexWorker(pattern: string, flags: string, text: string, replacement: string | null, enabled: boolean) {
  const workerRef = useRef<Worker | null>(null);
  const urlRef = useRef<string | null>(null);
  const idRef = useRef(0);
  const [state, setState] = useState<RunState>({ status: "idle" });

  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
  }, []);

  useEffect(() => {
    if (!enabled) {
      setState({ status: "idle" });
      return;
    }
    if (!urlRef.current) urlRef.current = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: "text/javascript" }));
    if (!workerRef.current) workerRef.current = new Worker(urlRef.current);
    const worker = workerRef.current;
    const id = ++idRef.current;
    setState((s) => ({ status: "running", result: s.result }));

    const timer = setTimeout(() => {
      if (id !== idRef.current) return;
      worker.terminate();
      workerRef.current = null;
      setState({ status: "timeout" });
    }, TIMEOUT_MS);

    const onMessage = (e: MessageEvent<WorkerResult>) => {
      if (e.data.id !== id) return;
      clearTimeout(timer);
      setState({ status: e.data.ok ? "done" : "error", result: e.data });
    };
    worker.addEventListener("message", onMessage);
    worker.postMessage({ id, pattern, flags, text, replacement });
    return () => {
      clearTimeout(timer);
      worker.removeEventListener("message", onMessage);
    };
  }, [pattern, flags, text, replacement, enabled]);

  return state;
}

function HighlightedText({ text, matches }: { text: string; matches: MatchInfo[] }) {
  const nodes: ReactNode[] = [];
  let last = 0;
  matches.forEach((m, i) => {
    if (m.end === m.index) return;
    if (m.index > last) nodes.push(text.slice(last, m.index));
    nodes.push(
      <mark
        key={i}
        className={cn(
          "rounded-[3px] text-foreground",
          i % 2 === 0 ? "bg-primary/25 shadow-[0_0_0_1px_hsl(var(--primary)/0.45)]" : "bg-[hsl(var(--tok-bool)/0.25)] shadow-[0_0_0_1px_hsl(var(--tok-bool)/0.45)]",
        )}
      >
        {text.slice(m.index, m.end)}
      </mark>,
    );
    last = m.end;
  });
  nodes.push(text.slice(last));
  // Trailing newline needs a placeholder so the overlay height matches the textarea.
  nodes.push("\n ");
  return <>{nodes}</>;
}

export default function RegexTool() {
  const [pattern, setPattern] = useState(PRESETS[0].pattern);
  const [flags, setFlags] = useState(PRESETS[0].flags);
  const [text, setText] = useState(SAMPLE_TEXT);
  const [replacement, setReplacement] = useState("");
  const overlayRef = useRef<HTMLDivElement>(null);

  const compileError = useMemo(() => {
    if (!pattern) return null;
    try {
      new RegExp(pattern, flags);
      return null;
    } catch (e) {
      return e instanceof Error ? e.message.replace(/^Invalid regular expression: /, "") : "Invalid pattern";
    }
  }, [pattern, flags]);

  const debouncedText = useDebounced(text, 120);
  const debouncedPattern = useDebounced(pattern, 120);
  const debouncedReplacement = useDebounced(replacement, 120);
  const enabled = debouncedPattern !== "" && compileError === null;
  const run = useRegexWorker(debouncedPattern, flags, debouncedText, debouncedReplacement === "" ? null : debouncedReplacement, enabled);

  const matches = useMemo(() => {
    // Only use matches that belong to the current text, so the overlay never misaligns.
    if (!enabled || debouncedText !== text || !run.result?.ok) return [];
    return run.result.matches ?? [];
  }, [enabled, debouncedText, text, run.result]);

  const groupCount = matches.reduce((n, m) => Math.max(n, m.groups.length), 0);
  const groupNames = useMemo(() => {
    const names = new Set<string>();
    matches.forEach((m) => m.named && Object.keys(m.named).forEach((k) => names.add(k)));
    return Array.from(names);
  }, [matches]);

  const toggleFlag = (f: string) => setFlags((cur) => (cur.includes(f) ? cur.replace(f, "") : cur + f));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <label htmlFor="regex-pattern" className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Pattern
          </label>
          <NativeSelect
            aria-label="Load a preset pattern"
            className="w-full sm:w-64"
            value=""
            onChange={(e) => {
              const preset = PRESETS.find((p) => p.name === e.target.value);
              if (preset) {
                setPattern(preset.pattern);
                setFlags(preset.flags);
              }
            }}
          >
            <option value="" disabled>
              Load a preset…
            </option>
            {PRESETS.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div
          className={cn(
            "flex items-center rounded-lg border border-input bg-background/60 font-mono text-[15px] transition-[border-color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/20",
            compileError && "border-destructive focus-within:border-destructive focus-within:ring-destructive/20",
          )}
        >
          <span className="pl-3 text-muted-foreground">/</span>
          <Input
            id="regex-pattern"
            value={pattern}
            onChange={(e) => setPattern(e.target.value)}
            spellCheck={false}
            autoComplete="off"
            placeholder="your pattern here"
            className="h-11 border-0 bg-transparent px-1 font-mono text-[15px] shadow-none hover:border-0 focus-visible:ring-0"
            aria-invalid={compileError ? true : undefined}
            aria-describedby={compileError ? "regex-error" : undefined}
          />
          <span className="pr-1 text-muted-foreground">/</span>
          <span className="min-w-[2ch] pr-3 text-primary">{flags}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Flags">
          {FLAGS.map(({ flag, name, help }) => {
            const on = flags.includes(flag);
            return (
              <Tooltip key={flag}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleFlag(flag)}
                    className={cn(
                      "inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      on ? "border-primary/40 bg-primary/10 text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground",
                    )}
                  >
                    <span className="font-mono font-semibold">{flag}</span>
                    <span>{name}</span>
                  </button>
                </TooltipTrigger>
                <TooltipContent>{help}</TooltipContent>
              </Tooltip>
            );
          })}
          <span className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
            {run.status === "running" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {enabled && run.status !== "timeout" && (
              <Badge variant={matches.length ? "default" : "secondary"}>
                {matches.length}
                {run.result?.truncated ? "+" : ""} match{matches.length === 1 ? "" : "es"}
              </Badge>
            )}
          </span>
        </div>
        {compileError && (
          <StatusLine tone="error">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span id="regex-error">{compileError}</span>
          </StatusLine>
        )}
        {run.status === "timeout" && (
          <StatusLine tone="warn">
            <Timer className="mt-0.5 h-4 w-4 shrink-0" />
            Matching took longer than {TIMEOUT_MS / 1000}s and was stopped. The pattern likely causes catastrophic backtracking (e.g. nested
            quantifiers like (a+)+).
          </StatusLine>
        )}
        {run.status === "error" && run.result?.error && <StatusLine tone="error">{run.result.error}</StatusLine>}
      </div>

      <Panel title="Test string" htmlFor="regex-text" description={`${text.length.toLocaleString()} chars`}>
        <div className="relative h-[300px] overflow-hidden rounded-lg border border-input bg-background/60 transition-[border-color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/20">
          <div
            ref={overlayRef}
            aria-hidden
            className="pointer-events-none absolute inset-0 overflow-y-scroll whitespace-pre-wrap break-words p-3 font-mono text-[13px] leading-6 text-foreground"
          >
            <HighlightedText text={text} matches={matches} />
          </div>
          <textarea
            id="regex-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onScroll={(e) => {
              if (overlayRef.current) overlayRef.current.scrollTop = e.currentTarget.scrollTop;
            }}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            className="absolute inset-0 h-full w-full resize-none overflow-y-scroll whitespace-pre-wrap break-words bg-transparent p-3 font-mono text-[13px] leading-6 text-transparent caret-foreground outline-none selection:bg-primary/30 selection:text-transparent"
          />
        </div>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Matches">
          {matches.length === 0 ? (
            <EmptyState icon={<RegexIcon />} title={enabled ? "No matches" : "Enter a valid pattern"}>
              {enabled ? "Try toggling flags like i (ignore case) or m (multiline)." : "Matches and capture groups appear here."}
            </EmptyState>
          ) : (
            <Card className="max-h-[360px] overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-card text-left text-xs text-muted-foreground">
                  <tr className="border-b">
                    <th className="px-3 py-2 font-medium">#</th>
                    <th className="px-3 py-2 font-medium">Index</th>
                    <th className="px-3 py-2 font-medium">Match</th>
                    {Array.from({ length: groupCount }, (_, g) => (
                      <th key={g} className="px-3 py-2 font-medium">
                        ${g + 1}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y font-mono text-[13px]">
                  {matches.slice(0, 300).map((m, i) => (
                    <tr key={i} className="hover:bg-accent/40">
                      <td className="px-3 py-1.5 text-muted-foreground">{i + 1}</td>
                      <td className="px-3 py-1.5 text-muted-foreground">{m.index}</td>
                      <td className="max-w-[260px] truncate px-3 py-1.5 text-primary">{m.text || <span className="text-muted-foreground">(empty)</span>}</td>
                      {Array.from({ length: groupCount }, (_, g) => (
                        <td key={g} className="max-w-[200px] truncate px-3 py-1.5">
                          {m.groups[g] ?? <span className="text-muted-foreground/50">—</span>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </Panel>

        <Panel title="Named groups">
          {groupNames.length === 0 ? (
            <EmptyState icon={<span className="font-mono text-xs">?&lt;&gt;</span>} title="No named groups">
              Use <code className="font-mono">(?&lt;name&gt;…)</code> to capture by name.
            </EmptyState>
          ) : (
            <Card className="max-h-[360px] overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-card text-left text-xs text-muted-foreground">
                  <tr className="border-b">
                    <th className="px-3 py-2 font-medium">#</th>
                    {groupNames.map((n) => (
                      <th key={n} className="px-3 py-2 font-mono font-medium text-[hsl(var(--tok-key))]">
                        {n}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y font-mono text-[13px]">
                  {matches.slice(0, 300).map((m, i) => (
                    <tr key={i} className="hover:bg-accent/40">
                      <td className="px-3 py-1.5 text-muted-foreground">{i + 1}</td>
                      {groupNames.map((n) => (
                        <td key={n} className="px-3 py-1.5">
                          {m.named?.[n] ?? <span className="text-muted-foreground/50">—</span>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </Panel>
      </div>

      <Panel title="Replace" htmlFor="regex-replace" description="supports $1, $<name>, $&">
        <Input
          id="regex-replace"
          value={replacement}
          onChange={(e) => setReplacement(e.target.value)}
          placeholder="Replacement string, e.g. $<day>/$<month>/$<year>"
          className="font-mono"
          spellCheck={false}
        />
        {replacement !== "" && run.result?.ok && typeof run.result.replaced === "string" && (
          <Card className="relative p-4">
            <div className="absolute right-2 top-2">
              <CopyButton value={run.result.replaced} />
            </div>
            <pre className="max-h-[260px] overflow-auto whitespace-pre-wrap break-words pr-8 font-mono text-[13px] leading-6">
              {run.result.replaced.split("\n").map((line, i) => (
                <Fragment key={i}>
                  {line}
                  {"\n"}
                </Fragment>
              ))}
            </pre>
          </Card>
        )}
      </Panel>
    </div>
  );
}
