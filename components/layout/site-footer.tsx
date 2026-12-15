import { Lock } from "lucide-react";

import { siteConfig } from "@/lib/config";

export function SiteFooter() {
  return (
    <footer className="border-t">
      {/* Extra bottom padding keeps the footer text clear of the floating command button. */}
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 pb-24 pt-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:pb-20 lg:px-10">
        <p>
          Built by{" "}
          {siteConfig.authors.map((a, i) => (
            <span key={a.name}>
              {i > 0 && " & "}
              <a
                href={a.url}
                className="font-medium text-foreground underline-offset-4 transition-colors hover:text-primary hover:underline"
              >
                {a.name}
              </a>
            </span>
          ))}
          <span className="mx-2 text-border">/</span>
          <span>© {new Date().getFullYear()} {siteConfig.name}</span>
        </p>
        <p className="flex items-center gap-2 text-xs">
          <Lock className="h-3.5 w-3.5 text-primary" />
          No cookies · No analytics · Everything runs in your browser
        </p>
      </div>
    </footer>
  );
}
