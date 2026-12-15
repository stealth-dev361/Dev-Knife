"use client";

import { useMemo, useState } from "react";
import { ArrowDownUp, Globe } from "lucide-react";

import { CopyButton } from "@/components/copy-button";
import { EmptyState, Panel, StatusLine, ToggleRow } from "@/components/panel";
import { Segmented } from "@/components/segmented";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage } from "@/lib/utils";

type Scope = "component" | "full";
type Direction = "encode" | "decode";

function transform(input: string, scope: Scope, direction: Direction, plusAsSpace: boolean): string {
  if (direction === "encode") {
    const out = scope === "component" ? encodeURIComponent(input) : encodeURI(input);
    return plusAsSpace && scope === "component" ? out.replace(/%20/g, "+") : out;
  }
  const prepared = plusAsSpace ? input.replace(/\+/g, " ") : input;
  return scope === "component" ? decodeURIComponent(prepared) : decodeURI(prepared);
}

function safeDecode(v: string): string {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

function UrlBreakdown({ value }: { value: string }) {
  const parsed = useMemo(() => {
    const candidate = value.trim();
    if (!/^[a-z][a-z\d+\-.]*:\/\//i.test(candidate)) return null;
    try {
      return new URL(candidate);
    } catch {
      return null;
    }
  }, [value]);

  if (!parsed) {
    return (
      <EmptyState icon={<Globe />} title="No URL to break down">
        Enter a full URL (e.g. https://…) to see its parts and query parameters.
      </EmptyState>
    );
  }

  const rows: [string, string][] = [
    ["Protocol", parsed.protocol],
    ["Origin", parsed.origin],
    ["Host", parsed.hostname],
    ["Port", parsed.port || "(default)"],
    ["Path", safeDecode(parsed.pathname)],
    ["Hash", safeDecode(parsed.hash) || "—"],
  ];
  if (parsed.username) rows.splice(2, 0, ["Username", parsed.username]);
  const params = Array.from(parsed.searchParams.entries());

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="overflow-hidden">
        <div className="border-b px-4 py-2.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">URL parts</div>
        <dl className="divide-y text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="group grid grid-cols-[90px_1fr_auto] items-center gap-3 px-4 py-2">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="min-w-0 break-all font-mono text-[13px]">{v}</dd>
              <CopyButton value={v} className="opacity-60 group-hover:opacity-100" />
            </div>
          ))}
        </dl>
      </Card>
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b px-4 py-2.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Query parameters <span className="font-mono normal-case tracking-normal">{params.length}</span>
        </div>
        {params.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">No query string.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr className="border-b">
                  <th className="px-4 py-2 font-medium">Key</th>
                  <th className="px-4 py-2 font-medium">Value (decoded)</th>
                </tr>
              </thead>
              <tbody className="divide-y font-mono text-[13px]">
                {params.map(([k, v], i) => (
                  <tr key={`${k}-${i}`}>
                    <td className="px-4 py-2 align-top text-[hsl(var(--tok-key))]">{k}</td>
                    <td className="break-all px-4 py-2">{v || <span className="text-muted-foreground">(empty)</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

export default function UrlTool() {
  const [input, setInput] = useState("https://example.com/search?q=café & crème&tags=a,b&redirect=/home?tab=1#résultats");
  const [scope, setScope] = useState<Scope>("full");
  const [direction, setDirection] = useState<Direction>("encode");
  const [plusAsSpace, setPlusAsSpace] = useState(false);

  const result = useMemo(() => {
    if (!input) return { output: "", error: null as string | null };
    try {
      return { output: transform(input, scope, direction, plusAsSpace), error: null };
    } catch (e) {
      const msg = errorMessage(e);
      return {
        output: "",
        error: /malformed/i.test(msg) ? "Malformed percent-encoding: a % must be followed by two hex digits forming valid UTF-8." : msg,
      };
    }
  }, [input, scope, direction, plusAsSpace]);

  const breakdownSource = direction === "encode" ? result.output || input : input;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          aria-label="Direction"
          value={direction}
          onChange={setDirection}
          options={[
            { value: "encode", label: "Encode" },
            { value: "decode", label: "Decode" },
          ]}
        />
        <Segmented
          aria-label="Encoding scope"
          value={scope}
          onChange={setScope}
          options={[
            { value: "full", label: "Full URL" },
            { value: "component", label: "Component" },
          ]}
        />
        <ToggleRow label="Treat + as space (form encoding)" htmlFor="url-plus">
          <Switch id="url-plus" checked={plusAsSpace} onCheckedChange={setPlusAsSpace} />
        </ToggleRow>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_auto_1fr]">
        <Panel
          title="Input"
          htmlFor="url-input"
          actions={
            <Button variant="ghost" size="sm" onClick={() => setInput("")} disabled={!input}>
              Clear
            </Button>
          }
        >
          <Textarea
            id="url-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={direction === "encode" ? "Text or URL to encode" : "Percent-encoded text to decode"}
            className="min-h-[180px] break-all font-mono text-[13px] leading-6"
          />
        </Panel>
        <div className="flex items-center justify-center lg:pt-10">
          <Button
            variant="outline"
            size="icon"
            aria-label="Swap input and output"
            disabled={!result.output}
            onClick={() => {
              setInput(result.output);
              setDirection(direction === "encode" ? "decode" : "encode");
            }}
          >
            <ArrowDownUp className="lg:-rotate-90" />
          </Button>
        </div>
        <Panel title={direction === "encode" ? "Encoded" : "Decoded"} actions={<CopyButton value={result.output} disabled={!result.output} />}>
          <Textarea
            readOnly
            value={result.output}
            aria-label="Output"
            placeholder="Output appears here"
            className="min-h-[180px] break-all font-mono text-[13px] leading-6"
          />
        </Panel>
      </div>

      {result.error && <StatusLine tone="error">{result.error}</StatusLine>}
      {scope === "component" && direction === "encode" && /^[a-z]+:\/\//i.test(input.trim()) && (
        <StatusLine tone="warn">
          Component mode escapes “:”, “/”, “?” and “&” — the result is no longer a working URL. Use Full URL mode to encode a whole address.
        </StatusLine>
      )}

      <Panel title="Breakdown">
        <UrlBreakdown value={breakdownSource} />
      </Panel>
    </div>
  );
}
