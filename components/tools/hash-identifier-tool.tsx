"use client";

import { useMemo, useState } from "react";
import { KeyRound, Lightbulb, Lock, ScanSearch, ShieldOff } from "lucide-react";

import { EmptyState, Panel, StatusLine } from "@/components/panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { CATEGORY_LABELS, identifyHash, type HashMatch } from "@/lib/hash-identify";

const SAMPLES: { label: string; value: string }[] = [
  { label: "bcrypt", value: "$2b$12$GXkHZ3HKvbU10yjTVj.vSueYZZufLNHwTWT/vjvqrrWHY7V69l8Fm" },
  { label: "MD5", value: "5f4dcc3b5aa765d61d8327deb882cf99" },
  { label: "SHA-256", value: "5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8" },
  { label: "sha512crypt", value: "$6$rounds=5000$abcd1234$Jw9tQF7m" },
  { label: "Argon2", value: "$argon2id$v=19$m=65536,t=3,p=4$c29tZXNhbHQ$RdescudvJCsgt3ub+b+dWRWJTmaaJObG" },
];

const CONFIDENCE_VARIANT: Record<HashMatch["confidence"], "default" | "secondary" | "warning"> = {
  definite: "default",
  likely: "secondary",
  possible: "warning",
};

function MatchCard({ match, primary }: { match: HashMatch; primary: boolean }) {
  return (
    <Card className="flex flex-col gap-3 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg border bg-muted/40 text-primary">
          {match.category === "password-hash" ? <KeyRound className="h-4 w-4" /> : <ScanSearch className="h-4 w-4" />}
        </span>
        <span className="text-base font-semibold">{match.name}</span>
        <Badge variant={CONFIDENCE_VARIANT[match.confidence]}>{match.confidence}</Badge>
        <span className="ml-auto flex items-center gap-2">
          {match.bits && <span className="font-mono text-xs text-muted-foreground">{match.bits}-bit</span>}
          <Badge variant="secondary">{CATEGORY_LABELS[match.category]}</Badge>
        </span>
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">{match.note}</p>
      <div className="flex flex-wrap gap-2 text-xs">
        {match.salted ? (
          <span className="inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary/10 px-2 py-0.5 text-primary">
            <Lock className="h-3 w-3" /> Salted
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-muted-foreground">Unsalted</span>
        )}
        {(match.category === "password-hash" || match.category === "digest") && (
          <span className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-muted-foreground">
            <ShieldOff className="h-3 w-3" /> One-way
          </span>
        )}
      </div>
      {primary && (
        <div className="flex gap-2 rounded-lg border bg-muted/30 p-3 text-xs leading-relaxed text-muted-foreground">
          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <span>
            <span className="font-medium text-foreground">How to check a value: </span>
            {match.verify}
          </span>
        </div>
      )}
    </Card>
  );
}

export default function HashIdentifierTool() {
  const [input, setInput] = useState(SAMPLES[0].value);
  const matches = useMemo(() => identifyHash(input), [input]);
  const hasInput = input.trim() !== "";
  const anyOneWay = matches.some((m) => m.category === "password-hash" || m.category === "digest");

  return (
    <div className="flex flex-col gap-5">
      <StatusLine tone="muted">
        <ShieldOff className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          This identifies a hash by its format — it does <strong className="font-medium text-foreground">not</strong> reverse it. Hashes are one-way by
          design; there is no way to turn a hash back into the original text. You can only <em>verify</em> a candidate you already have.
        </span>
      </StatusLine>

      <Panel
        title="Hash or token"
        htmlFor="hash-id-input"
        actions={
          <Button variant="ghost" size="sm" onClick={() => setInput("")} disabled={!input}>
            Clear
          </Button>
        }
      >
        <Textarea
          id="hash-id-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Paste a hash, e.g. $2b$12$… or a 64-character hex SHA-256"
          className="min-h-[90px] break-all font-mono text-[13px] leading-6"
        />
      </Panel>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-xs text-muted-foreground">Try:</span>
        {SAMPLES.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => setInput(s.value)}
            className="rounded-full border px-2.5 py-1 text-xs text-muted-foreground transition-all active:scale-95 hover:border-primary/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {s.label}
          </button>
        ))}
      </div>

      {!hasInput ? (
        <EmptyState icon={<ScanSearch />} title="Paste a hash to identify it">
          Supports bcrypt, Argon2, scrypt, PBKDF2, MD5, SHA family, NTLM, MySQL, JWT, UUID and more.
        </EmptyState>
      ) : matches.length === 0 ? (
        <StatusLine tone="warn">
          Couldn&apos;t recognise this format. It may be truncated, an uncommon algorithm, or not a hash at all.
        </StatusLine>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-xs text-muted-foreground">
            {matches.length === 1 ? "1 likely match" : `${matches.length} possible matches, most likely first`}
          </p>
          {matches.map((m, i) => (
            <MatchCard key={`${m.name}-${i}`} match={m} primary={i === 0} />
          ))}
          {anyOneWay && (
            <StatusLine tone="muted">
              <KeyRound className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                If this is a password hash from your own app and you have a candidate password, verify it with the same library that created the
                hash (e.g. <code className="font-mono">bcrypt.compare</code>). There is no offline model or trick that can recover the original — that
                would require guessing every possibility, which salted, slow hashes are built to prevent.
              </span>
            </StatusLine>
          )}
        </div>
      )}
    </div>
  );
}
