"use client";

import Link from "next/link";
import { useTheme } from "next-themes";
import { AlertTriangle, ArrowUpRight } from "lucide-react";

import { memo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";

import { CopyButton } from "@/components/copy-button";
import { openCommandMenu } from "@/components/layout/command-menu";
import { readableTextColor, hexToRgb } from "@/lib/color";
import { useCopy } from "@/lib/hooks";
import { getTool } from "@/lib/tools";
import { cn } from "@/lib/utils";
import type { ActionResult, ResultAction, ResultBlock } from "@/lib/assistant/actions";

/** LLM prose rendered as Markdown (bold, headings, lists, tables, inline code). */
const MarkdownText = memo(function MarkdownText({ text }: { text: string }) {
  return (
    <div className="md-preview md-preview--assistant text-sm leading-relaxed text-muted-foreground">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeHighlight, { detect: true, ignoreMissing: true }]]}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
});

function Swatch({ hex, label }: { hex: string; label?: string }) {
  const { copy } = useCopy();
  const rgb = hexToRgb(hex);
  return (
    <button
      type="button"
      onClick={() => void copy(hex, `${hex} copied`)}
      className="flex flex-col items-stretch gap-1 transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      aria-label={`Copy ${hex}`}
    >
      <span
        className="flex h-12 w-16 items-end justify-center rounded-md border border-black/10 pb-1 text-[10px] font-medium shadow-sm dark:border-white/10"
        style={{ backgroundColor: hex, color: rgb ? readableTextColor(rgb) : undefined }}
      >
        {label}
      </span>
      <span className="text-center font-mono text-[11px] text-muted-foreground">{hex}</span>
    </button>
  );
}

function Block({ block }: { block: ResultBlock }) {
  switch (block.type) {
    case "text":
      return block.markdown ? (
        <MarkdownText text={block.text} />
      ) : (
        <p className="text-sm leading-relaxed text-muted-foreground">{block.text}</p>
      );
    case "code":
      return (
        <div className="relative rounded-lg border bg-background/60">
          <div className="absolute right-1.5 top-1.5">
            <CopyButton value={block.code} />
          </div>
          <pre className="overflow-x-auto whitespace-pre-wrap break-all p-3 pr-10 font-mono text-[13px] leading-6">{block.code}</pre>
        </div>
      );
    case "list":
      return (
        <ul className="flex flex-col gap-1">
          {block.items.map((item, i) => (
            <li key={i} className="flex items-baseline gap-2 font-mono text-[13px]">
              <span className="text-muted-foreground/50">{i + 1}.</span>
              <span className="break-all">{item}</span>
            </li>
          ))}
        </ul>
      );
    case "keyvalue":
      return (
        <dl className="overflow-hidden rounded-lg border">
          {block.rows.map((row, i) => (
            <div key={i} className="group flex items-center gap-2 border-b px-3 py-1.5 last:border-b-0">
              <dt className="w-32 shrink-0 text-xs uppercase tracking-wider text-muted-foreground">{row.key}</dt>
              <dd className="min-w-0 flex-1 break-all font-mono text-[13px]">{row.value}</dd>
              <CopyButton value={row.value} className="opacity-0 group-hover:opacity-100" />
            </div>
          ))}
        </dl>
      );
    case "swatches":
      return (
        <div className="flex flex-wrap gap-2">
          {block.colors.map((c, i) => (
            <Swatch key={i} hex={c.hex} label={c.label} />
          ))}
        </div>
      );
    default:
      return null;
  }
}

const actionButtonClass =
  "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function ActionButton({ action, onNavigate }: { action: ResultAction; onNavigate?: () => void }) {
  const { setTheme } = useTheme();
  if (action.href) {
    return (
      <a href={action.href} target="_blank" rel="noreferrer" className={actionButtonClass}>
        {action.label} <ArrowUpRight className="h-3.5 w-3.5" />
      </a>
    );
  }
  return (
    <button
      type="button"
      className={actionButtonClass}
      onClick={() => {
        if (action.command === "light") setTheme("light");
        else if (action.command === "dark") setTheme("dark");
        else if (action.command === "search") {
          onNavigate?.();
          openCommandMenu();
        }
      }}
    >
      {action.label}
    </button>
  );
}

export function ResultCard({
  result,
  onNavigate,
  onExample,
}: {
  result: ActionResult;
  onNavigate?: () => void;
  onExample?: (text: string) => void;
}) {
  const tool = result.toolSlug ? getTool(result.toolSlug) : undefined;
  return (
    <div className={cn("flex flex-col gap-3 rounded-xl border bg-card/60 p-3", result.error && "border-destructive/30 bg-destructive/[0.04]")}>
      <div className="flex items-center gap-2">
        {result.error && <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />}
        <p className="text-sm font-semibold">{result.title}</p>
      </div>
      {result.blocks.map((block, i) => (
        <Block key={i} block={block} />
      ))}
      {result.note && <p className="text-xs text-muted-foreground">{result.note}</p>}

      {result.examples && result.examples.length > 0 && onExample && (
        <div className="flex flex-col gap-1.5">
          {result.examples.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => onExample(ex)}
              className="rounded-lg border bg-background/50 px-2.5 py-1.5 text-left text-[13px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
            >
              {ex}
            </button>
          ))}
        </div>
      )}

      {(tool || (result.actions && result.actions.length > 0)) && (
        <div className="flex flex-wrap gap-1.5">
          {tool && (
            <Link href={`/tools/${tool.slug}`} onClick={onNavigate} className={actionButtonClass}>
              Open {tool.name} <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          )}
          {result.actions?.map((action, i) => (
            <ActionButton key={i} action={action} onNavigate={onNavigate} />
          ))}
        </div>
      )}
    </div>
  );
}
