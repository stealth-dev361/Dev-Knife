"use client";

import { Fragment, useMemo, type ReactNode } from "react";

import { cn } from "@/lib/utils";

const TOKEN_RE =
  /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(?:\s*:)?|\b(?:true|false)\b|\bnull\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[{}[\],])/g;

const MAX_HIGHLIGHT = 300_000;

/** Tokenize JSON text into React nodes — no innerHTML, so it's XSS-safe. */
export function highlightJson(text: string): ReactNode[] {
  if (text.length > MAX_HIGHLIGHT) return [text];
  const out: ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  TOKEN_RE.lastIndex = 0;
  while ((m = TOKEN_RE.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    let cls = "tok-number";
    if (tok.startsWith('"')) cls = /:\s*$/.test(tok) ? "tok-key" : "tok-string";
    else if (tok === "true" || tok === "false") cls = "tok-bool";
    else if (tok === "null") cls = "tok-null";
    else if (/^[{}[\],]$/.test(tok)) cls = "tok-punct";

    if (cls === "tok-key") {
      const colon = tok.lastIndexOf(":");
      out.push(
        <Fragment key={i++}>
          <span className="tok-key">{tok.slice(0, colon)}</span>
          <span className="tok-punct">{tok.slice(colon)}</span>
        </Fragment>,
      );
    } else {
      out.push(
        <span key={i++} className={cls}>
          {tok}
        </span>,
      );
    }
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

interface JsonViewProps {
  value: string;
  className?: string;
  wrap?: boolean;
}

export function JsonView({ value, className, wrap = false }: JsonViewProps) {
  const nodes = useMemo(() => highlightJson(value), [value]);
  return (
    <pre
      className={cn(
        "overflow-auto font-mono text-[13px] leading-6",
        wrap ? "whitespace-pre-wrap break-all" : "whitespace-pre",
        className,
      )}
    >
      <code>{nodes}</code>
    </pre>
  );
}
