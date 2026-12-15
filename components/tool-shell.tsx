import Link from "next/link";
import { ChevronRight, Lock } from "lucide-react";
import type { ReactNode } from "react";

import { ToolErrorBoundary } from "@/components/error-boundary";
import { Badge } from "@/components/ui/badge";
import { categoryLabel, type Tool } from "@/lib/tools";
import type { DocSection } from "@/lib/tool-docs";

/** Render `inline code` spans inside plain doc strings. */
function renderInline(text: string): ReactNode[] {
  return text.split(/(`[^`]+`)/g).map((part, i) =>
    part.startsWith("`") && part.endsWith("`") ? (
      <code key={i} className="rounded border bg-muted/60 px-1 py-0.5 font-mono text-[0.85em] text-foreground">
        {part.slice(1, -1)}
      </code>
    ) : (
      part
    ),
  );
}

export function ToolShell({ tool, docs, children }: { tool: Tool; docs: DocSection[]; children: ReactNode }) {
  const Icon = tool.icon;
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-10">
      <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-1 text-xs text-muted-foreground">
        <Link href="/" className="transition-colors hover:text-foreground">
          Tools
        </Link>
        <ChevronRight className="h-3 w-3" />
        <span>{categoryLabel(tool.category)}</span>
      </nav>

      <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-5">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-gradient-to-b from-primary/15 to-primary/5 text-primary shadow-[0_0_32px_-8px_hsl(var(--primary)/0.6)]">
          <Icon className="h-6 w-6" />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{tool.name}</h1>
          <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-muted-foreground">{tool.description}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge variant="secondary">
              <Lock /> Runs locally
            </Badge>
            <Badge variant="secondary">No data leaves your browser</Badge>
          </div>
        </div>
      </header>

      <ToolErrorBoundary name={tool.slug}>{children}</ToolErrorBoundary>

      {docs.length > 0 && (
        <details className="disclosure group mt-12 rounded-xl border bg-card/50">
          <summary className="flex cursor-pointer items-center gap-3 rounded-xl px-5 py-4 transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <ChevronRight className="disclosure-chevron h-4 w-4 text-muted-foreground transition-transform duration-200" />
            <span className="font-medium">How it works</span>
            <span className="ml-auto text-xs text-muted-foreground">{docs.length} sections</span>
          </summary>
          <div className="disclosure-body grid gap-8 border-t px-5 py-6 sm:px-8 md:grid-cols-2">
            {docs.map((section) => (
              <section key={section.heading} className="min-w-0">
                <h2 className="mb-2 text-sm font-semibold">{section.heading}</h2>
                {section.body.map((p, i) => (
                  <p key={i} className="mb-3 text-sm leading-relaxed text-muted-foreground last:mb-0">
                    {renderInline(p)}
                  </p>
                ))}
              </section>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
