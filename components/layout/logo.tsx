import Image from "next/image";
import Link from "next/link";

import logoUrl from "@/lib/assets/devknife-svg.svg";
import { siteConfig } from "@/lib/config";
import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      className={cn(
        "inline-flex items-center gap-2 rounded-lg font-semibold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      {/* Imported through the asset pipeline so the URL gets the configured
          assetPrefix — required for the /Dev-Knife basePath on GitHub Pages. */}
      <Image
        src={logoUrl}
        alt="DevKnife"
        width={28}
        height={28}
        priority
        className="h-7 w-7 rounded-lg"
      />
      <span className="text-[15px]">{siteConfig.name}</span>
    </Link>
  );
}
