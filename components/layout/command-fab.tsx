"use client";

import { Sparkles } from "lucide-react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { openAssistant } from "@/components/assistant/assistant-panel";

/**
 * Floating round launcher pinned to the bottom-right corner (x.com style).
 * It opens the local assistant panel. The ⌘K command palette stays reachable
 * from the header, sidebar and keyboard shortcut.
 * The tooltip is hidden below `md` so it only appears on hover (desktop).
 */
export function CommandFab() {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={openAssistant}
          aria-label="Open assistant"
          className="group fixed right-4 z-30 flex h-12 w-12 items-center justify-center rounded-full border border-primary/40 bg-card/90 text-primary shadow-[0_8px_24px_-6px_hsl(var(--primary)/0.45)] backdrop-blur-md transition-[transform,box-shadow,border-color] duration-200 ease-out hover:scale-110 hover:border-primary/70 hover:shadow-[0_0_28px_-2px_hsl(var(--primary)/0.8)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-95 sm:h-14 sm:w-14"
          style={{ bottom: "max(1rem, env(safe-area-inset-bottom))" }}
        >
          <span
            aria-hidden
            className="absolute inset-0 rounded-full bg-primary/15 opacity-0 blur-md transition-opacity duration-200 group-hover:opacity-100"
          />
          <Sparkles className="relative h-5 w-5 transition-transform duration-200 group-hover:rotate-[-6deg] sm:h-[22px] sm:w-[22px]" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="left" className="hidden md:block">
        Assistant
      </TooltipContent>
    </Tooltip>
  );
}
