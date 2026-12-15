"use client";

import { forwardRef, useMemo, useState, type TextareaHTMLAttributes } from "react";

import { cn } from "@/lib/utils";

interface CodeEditorProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "onChange" | "value"> {
  value: string;
  onValueChange: (value: string) => void;
  /** 1-based line to highlight as an error. */
  errorLine?: number | null;
  className?: string;
  textareaClassName?: string;
}

const LINE_HEIGHT = 24;
const PADDING_TOP = 12;

/**
 * A lightweight code input: textarea + synced line-number gutter +
 * error-line highlight. No wrapping, so line N is always at a fixed offset.
 */
export const CodeEditor = forwardRef<HTMLTextAreaElement, CodeEditorProps>(function CodeEditor(
  { value, onValueChange, errorLine, className, textareaClassName, ...props },
  ref,
) {
  const [scroll, setScroll] = useState({ top: 0, left: 0 });
  const lineCount = useMemo(() => {
    let n = 1;
    for (let i = 0; i < value.length; i++) if (value.charCodeAt(i) === 10) n++;
    return n;
  }, [value]);
  const gutter = useMemo(() => Array.from({ length: lineCount }, (_, i) => i + 1).join("\n"), [lineCount]);
  const gutterWidth = `${Math.max(2, String(lineCount).length) + 2}ch`;

  return (
    <div
      className={cn(
        "relative flex overflow-hidden rounded-lg border border-input bg-background/60 font-mono text-[13px] transition-[border-color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/20",
        errorLine && "border-destructive/60 focus-within:border-destructive focus-within:ring-destructive/20",
        className,
      )}
    >
      <div
        aria-hidden
        className="relative shrink-0 select-none overflow-hidden border-r bg-muted/30 text-right text-muted-foreground/60"
        style={{ width: gutterWidth }}
      >
        <pre
          className="px-2"
          style={{ lineHeight: `${LINE_HEIGHT}px`, paddingTop: PADDING_TOP, transform: `translateY(${-scroll.top}px)` }}
        >
          {gutter}
        </pre>
        {errorLine ? (
          <div
            className="absolute inset-x-0 bg-destructive/15 text-destructive"
            style={{ top: PADDING_TOP + (errorLine - 1) * LINE_HEIGHT - scroll.top, height: LINE_HEIGHT }}
          />
        ) : null}
      </div>
      <div className="relative min-w-0 flex-1">
        {errorLine ? (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 border-l-2 border-destructive bg-destructive/[0.08]"
            style={{ top: PADDING_TOP + (errorLine - 1) * LINE_HEIGHT - scroll.top, height: LINE_HEIGHT }}
          />
        ) : null}
        <textarea
          ref={ref}
          value={value}
          onChange={(e) => onValueChange(e.target.value)}
          onScroll={(e) => setScroll({ top: e.currentTarget.scrollTop, left: e.currentTarget.scrollLeft })}
          wrap="off"
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          aria-invalid={errorLine ? true : undefined}
          className={cn(
            "absolute inset-0 h-full w-full resize-none whitespace-pre bg-transparent px-3 outline-none placeholder:text-muted-foreground/60",
            textareaClassName,
          )}
          style={{ lineHeight: `${LINE_HEIGHT}px`, paddingTop: PADDING_TOP, paddingBottom: PADDING_TOP, tabSize: 2 }}
          onKeyDown={(e) => {
            // Insert two spaces on Tab instead of moving focus (Shift+Tab / Esc still escape).
            if (e.key === "Tab" && !e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey) {
              e.preventDefault();
              const el = e.currentTarget;
              const { selectionStart, selectionEnd } = el;
              const next = value.slice(0, selectionStart) + "  " + value.slice(selectionEnd);
              onValueChange(next);
              requestAnimationFrame(() => el.setSelectionRange(selectionStart + 2, selectionStart + 2));
            }
          }}
          {...props}
        />
      </div>
    </div>
  );
});
