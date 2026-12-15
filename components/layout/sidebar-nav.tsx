"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { LayoutGrid } from "lucide-react";

import { toolsByCategory } from "@/lib/tools";
import { cn } from "@/lib/utils";

export function SidebarNav({ onNavigate, layoutId = "sidebar-active" }: { onNavigate?: () => void; layoutId?: string }) {
  const pathname = usePathname();

  const item = (href: string, label: string, Icon: React.ComponentType<{ className?: string }>) => {
    const active = pathname === href;
    return (
      <li key={href}>
        <Link
          href={href}
          onClick={onNavigate}
          aria-current={active ? "page" : undefined}
          className={cn(
            "group relative flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            active ? "text-foreground" : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
          )}
        >
          {active && (
            <motion.span
              layoutId={layoutId}
              className="absolute inset-0 rounded-lg border border-primary/20 bg-primary/[0.08]"
              transition={{ type: "spring", stiffness: 480, damping: 38 }}
            />
          )}
          <Icon
            className={cn(
              "relative h-4 w-4 shrink-0 transition-colors",
              active ? "text-primary" : "text-muted-foreground/80 group-hover:text-foreground",
            )}
          />
          <span className="relative truncate">{label}</span>
        </Link>
      </li>
    );
  };

  return (
    <nav aria-label="Tools" className="flex flex-col gap-6">
      <ul className="flex flex-col gap-0.5">{item("/", "All tools", LayoutGrid)}</ul>
      {toolsByCategory().map(({ category, tools }) => (
        <div key={category.id}>
          <p className="mb-1.5 px-2.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground/70">
            {category.label}
          </p>
          <ul className="flex flex-col gap-0.5">
            {tools.map((tool) => item(`/tools/${tool.slug}`, tool.name, tool.icon))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
