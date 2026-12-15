export function ToolSkeleton() {
  return (
    <div className="grid animate-pulse gap-4 lg:grid-cols-2" aria-busy="true" aria-label="Loading tool">
      <div className="space-y-3">
        <div className="h-4 w-24 rounded bg-muted/70" />
        <div className="h-64 rounded-xl border bg-muted/30" />
      </div>
      <div className="space-y-3">
        <div className="h-4 w-24 rounded bg-muted/70" />
        <div className="h-64 rounded-xl border bg-muted/30" />
      </div>
    </div>
  );
}
