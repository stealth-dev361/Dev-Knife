import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Labelled section with an optional right-aligned toolbar. */
export function Panel({
  title,
  htmlFor,
  actions,
  children,
  className,
  description,
}: {
  title: ReactNode;
  htmlFor?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  description?: ReactNode;
}) {
  const TitleTag = htmlFor ? "label" : "div";
  return (
    <section className={cn("flex min-w-0 flex-col gap-2", className)}>
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-baseline gap-2">
          <TitleTag
            {...(htmlFor ? { htmlFor } : {})}
            className="text-xs font-medium uppercase tracking-wider text-muted-foreground"
          >
            {title}
          </TitleTag>
          {description && <span className="truncate text-xs text-muted-foreground/70">{description}</span>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-1">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

export function EmptyState({ icon, title, children, className }: { icon: ReactNode; title: string; children?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed px-6 py-12 text-center", className)}>
      <div className="flex h-10 w-10 items-center justify-center rounded-xl border bg-muted/40 text-muted-foreground [&_svg]:h-5 [&_svg]:w-5">
        {icon}
      </div>
      <div>
        <p className="text-sm font-medium">{title}</p>
        {children && <div className="mt-1 text-xs text-muted-foreground">{children}</div>}
      </div>
    </div>
  );
}

export function StatusLine({ tone, children }: { tone: "ok" | "error" | "warn" | "muted"; children: ReactNode }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2 rounded-lg border px-3 py-2 text-xs leading-5",
        tone === "ok" && "border-primary/25 bg-primary/[0.06] text-primary",
        tone === "error" && "border-destructive/30 bg-destructive/[0.07] text-destructive",
        tone === "warn" && "border-warning/30 bg-warning/[0.08] text-warning",
        tone === "muted" && "bg-muted/30 text-muted-foreground",
      )}
    >
      {children}
    </div>
  );
}

export function ToggleRow({ label, children, htmlFor }: { label: string; children: ReactNode; htmlFor: string }) {
  return (
    <div className="flex items-center gap-2">
      {children}
      <label htmlFor={htmlFor} className="cursor-pointer select-none text-sm text-muted-foreground">
        {label}
      </label>
    </div>
  );
}
