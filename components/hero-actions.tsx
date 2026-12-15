"use client";

import Link from "next/link";
import { ArrowDown, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/misc";
import { openCommandMenu } from "@/components/layout/command-menu";
import { useIsMac } from "@/lib/hooks";

export function HeroActions() {
  const isMac = useIsMac();
  return (
    <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row">
      <Button size="lg" asChild>
        <Link href="#tools">
          Browse tools <ArrowDown />
        </Link>
      </Button>
      <Button size="lg" variant="outline" onClick={openCommandMenu}>
        <Search /> Quick search
        <Kbd className="ml-1 hidden sm:inline-flex">{isMac ? "⌘" : "Ctrl"} K</Kbd>
      </Button>
    </div>
  );
}
