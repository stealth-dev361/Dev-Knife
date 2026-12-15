"use client";

import type { ReactNode } from "react";
import { ThemeProvider } from "next-themes";

import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { CommandMenu } from "@/components/layout/command-menu";
import { CommandFab } from "@/components/layout/command-fab";
import { AssistantPanel } from "@/components/assistant/assistant-panel";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} disableTransitionOnChange>
      <TooltipProvider delayDuration={250}>
        {children}
        <CommandMenu />
        <CommandFab />
        <AssistantPanel />
        <Toaster />
      </TooltipProvider>
    </ThemeProvider>
  );
}
