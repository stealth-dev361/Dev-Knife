"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, RefreshCw, ScanSearch } from "lucide-react";

import { CopyButton } from "@/components/copy-button";
import { Panel, ToggleRow } from "@/components/panel";
import { Segmented } from "@/components/segmented";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/misc";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { inspectUuid, uuidv4, uuidv7 } from "@/lib/uuid";
import { downloadBlob } from "@/lib/utils";

type Version = "v4" | "v7";

function Inspector() {
  const [value, setValue] = useState("");
  const info = useMemo(() => (value.trim() ? inspectUuid(value) : null), [value]);

  return (
    <Card className="p-4 sm:p-5">
      <Panel title="Inspect a UUID" htmlFor="uuid-inspect">
        <Input
          id="uuid-inspect"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Paste any UUID to see its version, variant and timestamp"
          className="font-mono"
          spellCheck={false}
          aria-invalid={info ? !info.valid : undefined}
        />
      </Panel>
      {info && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          {!info.valid ? (
            <Badge variant="destructive">Not a valid UUID</Badge>
          ) : (
            <>
              <Badge>{info.isNil ? "Nil" : info.isMax ? "Max" : `Version ${info.version}`}</Badge>
              <Badge variant="secondary">{info.variant}</Badge>
              {info.timestamp && !Number.isNaN(info.timestamp.getTime()) && (
                <span className="text-muted-foreground">
                  Created <span className="font-mono text-foreground">{info.timestamp.toISOString()}</span>
                </span>
              )}
            </>
          )}
        </div>
      )}
    </Card>
  );
}

export default function UuidTool() {
  const [version, setVersion] = useState<Version>("v7");
  const [count, setCount] = useState(10);
  const [uppercase, setUppercase] = useState(false);
  const [hyphens, setHyphens] = useState(true);
  const [raw, setRaw] = useState<string[] | null>(null);

  const generate = useCallback(() => {
    const fn = version === "v4" ? uuidv4 : uuidv7;
    setRaw(Array.from({ length: count }, fn));
  }, [version, count]);

  // Generate after mount (random values must not be rendered on the server).
  useEffect(() => {
    generate();
  }, [generate]);

  const ids = useMemo(
    () =>
      (raw ?? []).map((id) => {
        let out = hyphens ? id : id.replace(/-/g, "");
        if (uppercase) out = out.toUpperCase();
        return out;
      }),
    [raw, hyphens, uppercase],
  );

  const asList = () => ids.join("\n");
  const asJson = () => JSON.stringify(ids, null, 2);
  const asCsv = () => ["uuid", ...ids].join("\n");

  return (
    <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
      <div className="flex flex-col gap-5">
        <Panel title="Version">
          <Segmented
            aria-label="UUID version"
            value={version}
            onChange={setVersion}
            options={[
              { value: "v7", label: "v7 · time-ordered" },
              { value: "v4", label: "v4 · random" },
            ]}
          />
        </Panel>
        <Panel
          title="Count"
          htmlFor="uuid-count"
          actions={
            <Input
              id="uuid-count"
              type="number"
              min={1}
              max={100}
              value={count}
              onChange={(e) => setCount(Math.min(100, Math.max(1, Number(e.target.value) || 1)))}
              className="h-8 w-20 text-right font-mono"
            />
          }
        >
          <Slider aria-label="Number of UUIDs" min={1} max={100} step={1} value={[count]} onValueChange={([v]) => setCount(v)} />
        </Panel>
        <div className="flex flex-col gap-3">
          <ToggleRow label="Uppercase" htmlFor="uuid-upper">
            <Switch id="uuid-upper" checked={uppercase} onCheckedChange={setUppercase} />
          </ToggleRow>
          <ToggleRow label="Hyphens" htmlFor="uuid-hyphens">
            <Switch id="uuid-hyphens" checked={hyphens} onCheckedChange={setHyphens} />
          </ToggleRow>
        </div>
        <Button onClick={generate}>
          <RefreshCw /> Regenerate
        </Button>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <Panel
          title={`${ids.length} UUID${ids.length === 1 ? "" : "s"}`}
          actions={
            <>
              <CopyButton value={asList} label="Copy all" disabled={!ids.length} />
              <CopyButton value={asJson} label="JSON array" disabled={!ids.length} toastLabel="Copied as JSON array" />
              <CopyButton value={asCsv} label="CSV" disabled={!ids.length} toastLabel="Copied as CSV" />
              <Button variant="ghost" size="sm" disabled={!ids.length} onClick={() => downloadBlob(asList(), `uuids-${version}.txt`, "text/plain")}>
                <Download /> .txt
              </Button>
            </>
          }
        >
          <Card className="max-h-[440px] overflow-y-auto">
            {raw === null ? (
              <div className="space-y-3 p-4">
                {Array.from({ length: 6 }, (_, i) => (
                  <Skeleton key={i} className="h-5 w-full max-w-sm" />
                ))}
              </div>
            ) : (
              <ol className="divide-y">
                {ids.map((id, i) => (
                  <li key={`${raw[i]}`} className="group flex items-center gap-3 px-4 py-1.5 hover:bg-accent/40">
                    <span className="w-6 shrink-0 text-right font-mono text-xs text-muted-foreground/50">{i + 1}</span>
                    <code className="min-w-0 flex-1 break-all font-mono text-[13px]">{id}</code>
                    <CopyButton value={id} className="sm:opacity-0 sm:focus-visible:opacity-100 sm:group-hover:opacity-100" />
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </Panel>
        <Inspector />
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <ScanSearch className="h-3.5 w-3.5" />
          {version === "v7"
            ? "v7 IDs embed the creation time and sort chronologically — great as database primary keys."
            : "v4 IDs are 122 bits of pure randomness from crypto.randomUUID()."}
        </p>
      </div>
    </div>
  );
}
