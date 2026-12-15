import Link from "next/link";
import { ArrowRight, Lock, UserX, WifiOff, Zap } from "lucide-react";

import { HeroActions } from "@/components/hero-actions";
import { siteConfig } from "@/lib/config";
import { TOOLS, toolsByCategory } from "@/lib/tools";

const VALUE_PROPS = [
  { icon: UserX, title: "No signup", text: "Open a tool and use it. No account, no email, no paywall." },
  { icon: Lock, title: "No tracking", text: "No analytics, no cookies, no third-party scripts watching you." },
  { icon: WifiOff, title: "Runs in your browser", text: "Tokens, secrets and files never leave your machine." },
  { icon: Zap, title: "Instant", text: "Native Web Crypto and live updates as you type." },
];

export default function HomePage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
      <section className="flex flex-col items-center pb-16 pt-14 text-center sm:pb-20 sm:pt-24">
        <Link
          href="#tools"
          className="group mb-6 inline-flex items-center gap-2 rounded-full border bg-card/60 py-1 pl-1 pr-3 text-xs text-muted-foreground backdrop-blur transition-colors hover:border-primary/40 hover:text-foreground"
        >
          <span className="rounded-full bg-primary/15 px-2 py-0.5 font-medium text-primary">{TOOLS.length} tools</span>
          Zero trackers. Zero servers.
          <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
        </Link>
        <h1 className="max-w-3xl text-balance text-4xl font-semibold tracking-tight sm:text-6xl">
          The developer&apos;s{" "}
          <span className="bg-gradient-to-r from-primary via-primary to-emerald-300 bg-clip-text text-transparent dark:to-teal-200">
            Swiss Army knife
          </span>
        </h1>
        <p className="mt-5 max-w-2xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">
          No signup, no tracking — runs entirely in your browser. JWTs, hashes, regex, JSON, cron, colors and more,
          built for the way you actually work.
        </p>
        <HeroActions />
      </section>

      <section aria-label="Why use it" className="mb-16 grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-2 lg:grid-cols-4">
        {VALUE_PROPS.map(({ icon: Icon, title, text }) => (
          <div key={title} className="bg-background/90 p-5">
            <Icon className="mb-3 h-5 w-5 text-primary" />
            <p className="text-sm font-medium">{title}</p>
            <p className="mt-1 text-sm text-muted-foreground">{text}</p>
          </div>
        ))}
      </section>

      <div id="tools" className="scroll-mt-24 space-y-12 pb-20">
        {toolsByCategory().map(({ category, tools }) => (
          <section key={category.id} aria-labelledby={`cat-${category.id}`}>
            <h2 id={`cat-${category.id}`} className="mb-4 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {category.label}
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {tools.map((tool) => {
                const Icon = tool.icon;
                return (
                  <li key={tool.slug}>
                    <Link
                      href={`/tools/${tool.slug}`}
                      className="group relative flex h-full flex-col gap-3 overflow-hidden rounded-xl border bg-card/60 p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/35 hover:bg-card hover:shadow-[0_8px_32px_-12px_hsl(var(--primary)/0.35)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span
                        aria-hidden
                        className="pointer-events-none absolute -right-16 -top-16 h-32 w-32 rounded-full bg-primary/10 opacity-0 blur-2xl transition-opacity duration-300 group-hover:opacity-100"
                      />
                      <div className="flex items-center justify-between">
                        <span className="flex h-9 w-9 items-center justify-center rounded-lg border bg-background text-muted-foreground transition-colors group-hover:border-primary/40 group-hover:text-primary">
                          <Icon className="h-[18px] w-[18px]" />
                        </span>
                        <ArrowRight className="h-4 w-4 -translate-x-1 text-muted-foreground opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" />
                      </div>
                      <div>
                        <h3 className="font-medium">{tool.name}</h3>
                        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{tool.summary}</p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      <p className="sr-only">{siteConfig.description}</p>
    </div>
  );
}
