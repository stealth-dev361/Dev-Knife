"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, Eye, EyeOff, Lightbulb, RefreshCw, ShieldCheck } from "lucide-react";

import { CopyButton } from "@/components/copy-button";
import { Panel, ToggleRow } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  analyzePassword,
  generatePassword,
  generatorEntropy,
  type CharsetKey,
  type GeneratorOptions,
  type StrengthResult,
} from "@/lib/password";
import { cn, humanizeSeconds } from "@/lib/utils";

const SCORE_STYLES = [
  { bar: "bg-destructive", text: "text-destructive" },
  { bar: "bg-orange-500", text: "text-orange-500" },
  { bar: "bg-warning", text: "text-warning" },
  { bar: "bg-primary/80", text: "text-primary" },
  { bar: "bg-primary", text: "text-primary" },
];

function StrengthMeter({ result, empty }: { result: StrengthResult; empty: boolean }) {
  const style = SCORE_STYLES[result.score];
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-1.5" role="meter" aria-label="Password strength" aria-valuemin={0} aria-valuemax={4} aria-valuenow={empty ? 0 : result.score + 1}>
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
            <motion.div
              className={cn("h-full rounded-full", style.bar)}
              initial={false}
              animate={{ width: !empty && i <= result.score ? "100%" : "0%" }}
              transition={{ duration: 0.3, delay: i * 0.04 }}
            />
          </div>
        ))}
      </div>
      <div className="flex items-baseline justify-between text-sm">
        <span className={cn("font-medium", empty ? "text-muted-foreground" : style.text)}>
          {empty ? "Enter a password" : result.label}
        </span>
        <span className="font-mono text-xs text-muted-foreground">{empty ? "—" : `${result.entropy} bits of entropy`}</span>
      </div>
    </div>
  );
}

function Checker() {
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const result = useMemo(() => analyzePassword(password), [password]);
  const empty = password.length === 0;

  const classes: [keyof StrengthResult["classes"], string][] = [
    ["lower", "a–z"],
    ["upper", "A–Z"],
    ["digits", "0–9"],
    ["symbols", "!@#"],
    ["other", "Unicode"],
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Strength checker</CardTitle>
        <CardDescription>Analysed locally as you type — nothing is sent or stored.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="relative">
          <label htmlFor="pw-check" className="sr-only">
            Password to check
          </label>
          <Input
            id="pw-check"
            type={visible ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Type a password to analyse"
            className="h-11 pr-11 font-mono text-[15px]"
            autoComplete="off"
            spellCheck={false}
          />
          <Button
            variant="ghost"
            size="icon-sm"
            className="absolute right-2 top-1/2 -translate-y-1/2 active:-translate-y-1/2"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? "Hide password" : "Show password"}
          >
            {visible ? <EyeOff /> : <Eye />}
          </Button>
        </div>

        <StrengthMeter result={result} empty={empty} />

        <div className="flex flex-wrap gap-1.5">
          {classes.map(([key, label]) => (
            <span
              key={key}
              className={cn(
                "rounded-md border px-2 py-0.5 font-mono text-xs transition-colors",
                result.classes[key] ? "border-primary/30 bg-primary/10 text-primary" : "text-muted-foreground/60",
              )}
            >
              {label}
            </span>
          ))}
          <span className="ml-auto self-center text-xs text-muted-foreground">
            {Array.from(password).length} chars · pool {result.poolSize}
          </span>
        </div>

        <div className="overflow-hidden rounded-lg border">
          <div className="border-b bg-muted/30 px-3 py-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Estimated time to crack
          </div>
          <dl className="divide-y">
            {result.crackTimes.map((t) => (
              <div key={t.label} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <dt className="text-muted-foreground">
                  {t.label}
                  <span className="ml-1.5 hidden font-mono text-[11px] text-muted-foreground/60 sm:inline">
                    {t.guessesPerSecond.toExponential(0).replace("e+", "e")}/s
                  </span>
                </dt>
                <dd className="text-right font-medium">{empty ? "—" : humanizeSeconds(t.seconds)}</dd>
              </div>
            ))}
          </dl>
        </div>

        {!empty && (result.warnings.length > 0 || result.suggestions.length > 0) && (
          <ul className="flex flex-col gap-2 text-sm">
            {result.warnings.map((w) => (
              <li key={w} className="flex gap-2 text-warning">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {w}
              </li>
            ))}
            {result.suggestions.map((s) => (
              <li key={s} className="flex gap-2 text-muted-foreground">
                <Lightbulb className="mt-0.5 h-4 w-4 shrink-0" /> {s}
              </li>
            ))}
          </ul>
        )}
        {!empty && result.score === 4 && result.warnings.length === 0 && (
          <p className="flex items-center gap-2 text-sm text-primary">
            <ShieldCheck className="h-4 w-4" /> Excellent — no predictable patterns detected.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

const SET_LABELS: { key: CharsetKey; label: string; sample: string }[] = [
  { key: "upper", label: "Uppercase", sample: "A–Z" },
  { key: "lower", label: "Lowercase", sample: "a–z" },
  { key: "digits", label: "Digits", sample: "0–9" },
  { key: "symbols", label: "Symbols", sample: "!@#$" },
];

function Generator() {
  const [options, setOptions] = useState<GeneratorOptions>({
    length: 20,
    sets: { upper: true, lower: true, digits: true, symbols: true },
    excludeAmbiguous: false,
  });
  const [password, setPassword] = useState("");
  const [nonce, setNonce] = useState(0);

  const regenerate = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    setPassword(generatePassword(options));
  }, [options, nonce]);

  const entropy = generatorEntropy(options);
  const strength = analyzePassword(password);
  const noneSelected = !Object.values(options.sets).some(Boolean);

  const toggleSet = (key: CharsetKey, on: boolean) => setOptions((o) => ({ ...o, sets: { ...o.sets, [key]: on } }));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Generator</CardTitle>
        <CardDescription>Cryptographically secure, via crypto.getRandomValues.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="group relative overflow-hidden rounded-xl border bg-background/60 p-4">
          <p
            className="min-h-[3.5rem] break-all pr-20 font-mono text-lg leading-7 tracking-wide"
            aria-live="polite"
            aria-label="Generated password"
          >
            {noneSelected ? <span className="text-sm text-muted-foreground">Select at least one character set</span> : password}
          </p>
          <div className="absolute right-3 top-3 flex gap-1">
            <Button variant="ghost" size="icon-sm" onClick={regenerate} aria-label="Generate new password" disabled={noneSelected}>
              <RefreshCw />
            </Button>
            <CopyButton value={password} disabled={!password} toastLabel="Password copied" />
          </div>
          <div className="mt-3 flex items-center justify-between text-xs">
            <span className={SCORE_STYLES[strength.score].text}>{password ? strength.label : ""}</span>
            <span className="font-mono text-muted-foreground">{entropy} bits</span>
          </div>
        </div>

        <Panel title={`Length · ${options.length}`}>
          <Slider
            aria-label="Password length"
            min={6}
            max={128}
            step={1}
            value={[options.length]}
            onValueChange={([v]) => setOptions((o) => ({ ...o, length: v }))}
          />
        </Panel>

        <div className="grid grid-cols-2 gap-2">
          {SET_LABELS.map(({ key, label, sample }) => (
            <label
              key={key}
              htmlFor={`pw-set-${key}`}
              className={cn(
                "flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2.5 transition-colors hover:bg-accent/50",
                options.sets[key] && "border-primary/30 bg-primary/[0.04]",
              )}
            >
              <span className="text-sm">
                {label} <span className="ml-1 font-mono text-xs text-muted-foreground">{sample}</span>
              </span>
              <Switch id={`pw-set-${key}`} checked={options.sets[key]} onCheckedChange={(v) => toggleSet(key, v)} />
            </label>
          ))}
        </div>

        <ToggleRow label="Exclude ambiguous characters (I l 1 O 0 …)" htmlFor="pw-ambiguous">
          <Switch
            id="pw-ambiguous"
            checked={options.excludeAmbiguous}
            onCheckedChange={(v) => setOptions((o) => ({ ...o, excludeAmbiguous: v }))}
          />
        </ToggleRow>

        <Button onClick={regenerate} disabled={noneSelected} className="w-full sm:w-auto sm:self-start">
          <RefreshCw /> Generate new password
        </Button>
      </CardContent>
    </Card>
  );
}

export default function PasswordTool() {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <Checker />
      <Generator />
    </div>
  );
}
