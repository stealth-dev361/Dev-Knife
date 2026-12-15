import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";

import "./globals.css";
import { Providers } from "@/components/layout/providers";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { SearchTrigger } from "@/components/layout/command-menu";
import { siteConfig } from "@/lib/config";

const sans = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: `${siteConfig.name} — ${siteConfig.tagline}`,
    template: `%s · ${siteConfig.name}`,
  },
  description: siteConfig.description,
  applicationName: siteConfig.name,
  keywords: ["developer tools", "jwt decoder", "hash generator", "base64", "json formatter", "regex tester", "cron", "uuid"],
  openGraph: {
    type: "website",
    siteName: siteConfig.name,
    title: `${siteConfig.name} — ${siteConfig.tagline}`,
    description: siteConfig.description,
  },
  twitter: {
    card: "summary_large_image",
    title: `${siteConfig.name} — ${siteConfig.tagline}`,
    description: siteConfig.description,
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#08080b" },
    { media: "(prefers-color-scheme: light)", color: "#fcfcfc" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} dark`} suppressHydrationWarning>
      <body className="min-h-screen font-sans">
        <Providers>
          <a
            href="#main"
            className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
          >
            Skip to content
          </a>
          {/* Ambient background: grid + glow + film grain */}
          <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
            <div className="bg-grid absolute inset-0" />
            <div className="bg-glow absolute inset-0" />
            <div className="bg-noise absolute inset-0" />
          </div>

          <SiteHeader />
          <div className="flex">
            <aside className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-64 shrink-0 flex-col border-r bg-background/40 lg:flex">
              <div className="px-3 pt-4">
                <SearchTrigger />
              </div>
              <div className="flex-1 overflow-y-auto px-3 py-5">
                <SidebarNav />
              </div>
              <div className="border-t px-5 py-3 text-[11px] leading-4 text-muted-foreground">
                <span className="mr-1.5 inline-block h-1.5 w-1.5 translate-y-[-1px] rounded-full bg-primary shadow-[0_0_8px_hsl(var(--primary))]" />
                100% client-side · offline-ready
              </div>
            </aside>
            <div className="flex min-h-[calc(100dvh-3.5rem)] min-w-0 flex-1 flex-col">
              <main id="main" className="flex-1">
                {children}
              </main>
              <SiteFooter />
            </div>
          </div>
        </Providers>
      </body>
    </html>
  );
}
