import Link from "next/link";
import { Compass } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-28 text-center">
      <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl border bg-card text-muted-foreground">
        <Compass className="h-6 w-6" />
      </div>
      <p className="font-mono text-sm text-primary">404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">This tool doesn&apos;t exist (yet)</h1>
      <p className="mt-2 text-sm text-muted-foreground">The page you&apos;re looking for has moved or never existed.</p>
      <Button asChild className="mt-6">
        <Link href="/">Back to all tools</Link>
      </Button>
    </div>
  );
}
