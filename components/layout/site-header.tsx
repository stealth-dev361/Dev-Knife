"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Github, Menu } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogTitle, DialogTrigger, SheetContent } from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { SearchTrigger } from "@/components/layout/command-menu";
import { Logo } from "@/components/layout/logo";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { siteConfig } from "@/lib/config";

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => setMenuOpen(false), [pathname]);

  return (
    <header className="sticky top-0 z-40 border-b bg-background/70 backdrop-blur-xl supports-[backdrop-filter]:bg-background/55">
      <div className="flex h-14 items-center gap-2 px-4 sm:px-6">
        <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
          <DialogTrigger asChild>
            <Button variant="ghost" size="icon" className="-ml-2 lg:hidden" aria-label="Open navigation">
              <Menu />
            </Button>
          </DialogTrigger>
          <SheetContent>
            <DialogTitle className="sr-only">Navigation</DialogTitle>
            <DialogDescription className="sr-only">Browse all tools</DialogDescription>
            <div className="flex h-14 items-center border-b px-4">
              <Logo />
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-4">
              <SidebarNav onNavigate={() => setMenuOpen(false)} layoutId="mobile-active" />
            </div>
          </SheetContent>
        </Dialog>

        <Logo />

        <div className="ml-auto flex items-center gap-1">
          <SearchTrigger className="mr-1 hidden w-64 md:flex" />
          <SearchTrigger compact className="md:hidden" />
          <ThemeToggle />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" asChild>
                <a href={siteConfig.links.github} target="_blank" rel="noreferrer" aria-label="GitHub repository">
                  <Github />
                </a>
              </Button>
            </TooltipTrigger>
            <TooltipContent>View source on GitHub</TooltipContent>
          </Tooltip>
        </div>
      </div>
    </header>
  );
}
