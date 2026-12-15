"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { ArrowRight, Home, Moon, Search, Sun } from "lucide-react";

import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { rankTools, toolsByCategory, type Tool } from "@/lib/tools";
import { useIsMac } from "@/lib/hooks";
import { cn } from "@/lib/utils";

export const OPEN_COMMAND_EVENT = "devknife:open-command";

export function openCommandMenu() {
  window.dispatchEvent(new Event(OPEN_COMMAND_EVENT));
}

export function CommandMenu() {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const { setTheme, resolvedTheme } = useTheme();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_COMMAND_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_COMMAND_EVENT, onOpen);
    };
  }, []);

  useEffect(() => {
    if (!open) setSearch("");
  }, [open]);

  const run = useCallback((fn: () => void) => {
    setOpen(false);
    fn();
  }, []);

  // We rank results ourselves (cmdk's built-in filter doesn't reorder grouped items well).
  const query = search.trim().toLowerCase();
  const results = useMemo(() => (query ? rankTools(query) : null), [query]);
  const generalCommands = [
    { id: "home", label: "Go to homepage", terms: "home landing all tools", icon: Home, action: () => router.push("/") },
    {
      id: "theme",
      label: "Toggle theme",
      terms: "toggle theme dark light mode",
      icon: resolvedTheme === "light" ? Moon : Sun,
      action: () => setTheme(resolvedTheme === "light" ? "dark" : "light"),
    },
  ].filter((c) => !query || query.split(/\s+/).every((t) => c.terms.includes(t)));

  const renderTool = (tool: Tool) => {
    const Icon = tool.icon;
    return (
      <CommandItem key={tool.slug} value={tool.slug} onSelect={() => run(() => router.push(`/tools/${tool.slug}`))} className="group">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border bg-background text-muted-foreground group-data-[selected=true]:border-primary/40 group-data-[selected=true]:text-primary">
          <Icon className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{tool.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{tool.summary}</span>
        </span>
        <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-data-[selected=true]:opacity-100" />
      </CommandItem>
    );
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        hideClose
        className="max-w-xl p-0"
        onOpenAutoFocus={(e) => {
          // Focus the search field (not the first tabbable element) so typing filters immediately.
          e.preventDefault();
          inputRef.current?.focus();
        }}
      >
        <DialogTitle className="sr-only">Search tools</DialogTitle>
        <DialogDescription className="sr-only">Type to search tools, use arrow keys to navigate and Enter to open.</DialogDescription>
        <Command loop shouldFilter={false}>
          <CommandInput ref={inputRef} value={search} onValueChange={setSearch} placeholder="Search tools…" />
          <CommandList>
            {results === null ? (
              toolsByCategory().map(({ category, tools }) => (
                <CommandGroup key={category.id} heading={category.label}>
                  {tools.map(renderTool)}
                </CommandGroup>
              ))
            ) : results.length > 0 ? (
              <CommandGroup heading="Tools">{results.map(renderTool)}</CommandGroup>
            ) : null}
            {generalCommands.length > 0 && (
              <CommandGroup heading="General">
                {generalCommands.map((c) => (
                  <CommandItem key={c.id} value={`general-${c.id}`} onSelect={() => run(c.action)}>
                    <span className="flex h-8 w-8 items-center justify-center rounded-md border bg-background text-muted-foreground">
                      <c.icon className="h-4 w-4" />
                    </span>
                    {c.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {results?.length === 0 && generalCommands.length === 0 && (
              <p className="py-10 text-center text-sm text-muted-foreground">No tools match “{search.trim()}”.</p>
            )}
          </CommandList>
          <div className="flex items-center justify-between border-t px-4 py-2 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd> navigate
              <Kbd className="ml-2">↵</Kbd> open
            </span>
            <span className="flex items-center gap-1.5">
              <Kbd>esc</Kbd> close
            </span>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

export function SearchTrigger({ className, compact }: { className?: string; compact?: boolean }) {
  const isMac = useIsMac();
  if (compact) {
    return (
      <Button variant="ghost" size="icon" aria-label="Search tools" onClick={openCommandMenu} className={className}>
        <Search />
      </Button>
    );
  }
  return (
    <button
      type="button"
      onClick={openCommandMenu}
      className={cn(
        "group flex h-9 w-full items-center gap-2 rounded-lg border bg-muted/30 pl-3 pr-1.5 text-sm text-muted-foreground transition-colors hover:border-foreground/20 hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <Search className="h-4 w-4" />
      <span className="flex-1 text-left">Search tools…</span>
      <Kbd>{isMac ? "⌘" : "Ctrl"} K</Kbd>
    </button>
  );
}
