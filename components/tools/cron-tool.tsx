"use client";

import { useEffect, useMemo, useState } from "react";
import cronstrue from "cronstrue";
import { AlertTriangle, CalendarClock, CalendarX2 } from "lucide-react";

import { CopyButton } from "@/components/copy-button";
import { EmptyState, Panel, StatusLine } from "@/components/panel";
import { Segmented } from "@/components/segmented";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/misc";
import { CronError, FIELD_SPECS, describeField, nextRuns, parseCron, type ParsedCron } from "@/lib/cron";
import { cn, relativeTime } from "@/lib/utils";

const PRESETS = [
  { label: "Every minute", expr: "* * * * *" },
  { label: "Every 15 min", expr: "*/15 * * * *" },
  { label: "Hourly", expr: "0 * * * *" },
  { label: "Daily at midnight", expr: "0 0 * * *" },
  { label: "Weekdays 9:00", expr: "0 9 * * MON-FRI" },
  { label: "Every Sunday 3:30", expr: "30 3 * * 0" },
  { label: "1st of month", expr: "0 0 1 * *" },
  { label: "Quarterly", expr: "0 0 1 JAN,APR,JUL,OCT *" },
  { label: "@daily", expr: "@daily" },
];

const CHEATSHEET = [
  ["*", "any value"],
  [",", "list separator — 1,15,30"],
  ["-", "range — 1-5"],
  ["/", "step — */10, 0-30/5"],
  ["JAN–DEC", "month names"],
  ["SUN–SAT", "weekday names (0 and 7 = Sunday)"],
];

type Parsed = { ok: true; cron: ParsedCron; description: string } | { ok: false; error: string; field?: string };

function parse(expr: string): Parsed {
  try {
    const cron = parseCron(expr);
    let description: string;
    try {
      description = cronstrue.toString(cron.expression, { use24HourTimeFormat: false, verbose: true });
    } catch {
      description = "Custom schedule";
    }
    return { ok: true, cron, description };
  } catch (e) {
    if (e instanceof CronError) return { ok: false, error: e.message, field: e.field };
    return { ok: false, error: "Invalid cron expression" };
  }
}

export default function CronTool() {
  const [expr, setExpr] = useState("0 9 * * MON-FRI");
  const [tz, setTz] = useState<"local" | "utc">("local");
  const [now, setNow] = useState<Date | null>(null);

  // Time-dependent values are computed after mount to avoid hydration mismatches.
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  const parsed = useMemo(() => parse(expr), [expr]);
  const runs = useMemo(
    () => (parsed.ok && now ? nextRuns(parsed.cron, now, 5, tz === "utc") : null),
    [parsed, now, tz],
  );

  const tzName = useMemo(() => {
    if (tz === "utc") return "UTC";
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return "local time";
    }
  }, [tz]);

  const fmt = useMemo(
    () =>
      new Intl.DateTimeFormat("en-US", {
        weekday: "short",
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: tz === "utc" ? "UTC" : undefined,
      }),
    [tz],
  );

  const parts = expr.trim().split(/\s+/);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <label htmlFor="cron-input" className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Cron expression
        </label>
        <div className="relative">
          <Input
            id="cron-input"
            value={expr}
            onChange={(e) => setExpr(e.target.value)}
            spellCheck={false}
            autoComplete="off"
            className="h-14 pr-12 text-center font-mono text-xl tracking-[0.15em] sm:text-2xl"
            aria-invalid={!parsed.ok}
            aria-describedby="cron-description"
          />
          <div className="absolute right-2 top-1/2 -translate-y-1/2">
            <CopyButton value={expr} />
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.expr}
              type="button"
              onClick={() => setExpr(p.expr)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                expr === p.expr ? "border-primary/40 bg-primary/10 text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div id="cron-description" aria-live="polite">
        {parsed.ok ? (
          <Card className="relative overflow-hidden p-6 text-center">
            <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-b from-primary/[0.06] to-transparent" />
            <p className="relative text-balance text-xl font-medium tracking-tight sm:text-2xl">“{parsed.description}”</p>
          </Card>
        ) : (
          <StatusLine tone="error">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {parsed.error}
          </StatusLine>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {FIELD_SPECS.map((spec, i) => {
          const field = parsed.ok ? parsed.cron.fields[spec.name] : null;
          const invalid = !parsed.ok && parsed.field === spec.name;
          const raw = parsed.ok ? parsed.cron.expression.split(" ")[i] : parts[i];
          return (
            <Card
              key={spec.name}
              className={cn("flex flex-col gap-1 p-3 text-center", invalid && "border-destructive/50 bg-destructive/5", i === 4 && "col-span-2 sm:col-span-1")}
            >
              <span className={cn("font-mono text-lg", invalid ? "text-destructive" : "text-primary")}>{raw ?? "·"}</span>
              <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{spec.label}</span>
              <span className="truncate text-xs text-muted-foreground/80" title={field ? describeField(field) : undefined}>
                {field ? describeField(field) : `${spec.min}–${spec.name === "dayOfWeek" ? 6 : spec.max}`}
              </span>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Panel
          title="Next 5 runs"
          actions={
            <Segmented
              aria-label="Time zone"
              size="sm"
              value={tz}
              onChange={setTz}
              options={[
                { value: "local", label: "Local" },
                { value: "utc", label: "UTC" },
              ]}
            />
          }
        >
          {!parsed.ok ? (
            <EmptyState icon={<CalendarClock />} title="Fix the expression to preview runs" />
          ) : runs === null ? (
            <Card className="space-y-3 p-4">
              {Array.from({ length: 5 }, (_, i) => (
                <Skeleton key={i} className="h-6 w-full" />
              ))}
            </Card>
          ) : runs.length === 0 ? (
            <EmptyState icon={<CalendarX2 />} title="This schedule never runs">
              No matching date in the next 8 years (e.g. February 30th).
            </EmptyState>
          ) : (
            <Card className="divide-y overflow-hidden">
              {runs.map((d, i) => (
                <div key={d.getTime()} className="flex items-center gap-4 px-4 py-3">
                  <span
                    className={cn(
                      "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border font-mono text-xs",
                      i === 0 ? "border-primary/40 bg-primary/10 text-primary" : "text-muted-foreground",
                    )}
                  >
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 font-mono text-sm">{fmt.format(d)}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{now && relativeTime(d, now)}</span>
                </div>
              ))}
              <p className="px-4 py-2 text-xs text-muted-foreground">Times shown in {tzName}.</p>
            </Card>
          )}
        </Panel>

        <Panel title="Syntax">
          <Card className="divide-y text-sm">
            {CHEATSHEET.map(([sym, meaning]) => (
              <div key={sym} className="flex items-center gap-3 px-4 py-2">
                <code className="w-20 shrink-0 font-mono text-primary">{sym}</code>
                <span className="text-muted-foreground">{meaning}</span>
              </div>
            ))}
            <div className="px-4 py-2 font-mono text-[11px] leading-5 text-muted-foreground">
              min · hour · day · month · weekday
            </div>
          </Card>
        </Panel>
      </div>
    </div>
  );
}
