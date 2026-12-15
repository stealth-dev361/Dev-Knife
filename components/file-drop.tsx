"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { UploadCloud } from "lucide-react";

import { cn } from "@/lib/utils";

interface FileDropProps {
  onFile: (file: File) => void;
  accept?: string;
  title?: string;
  hint?: ReactNode;
  className?: string;
  compact?: boolean;
}

export function FileDrop({ onFile, accept, title = "Drop a file here", hint, className, compact }: FileDropProps) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const id = useId();

  return (
    <label
      htmlFor={id}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file) onFile(file);
      }}
      className={cn(
        "group relative flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border border-dashed bg-muted/20 px-6 text-center transition-all hover:border-primary/50 hover:bg-primary/[0.03] focus-within:border-primary focus-within:ring-[3px] focus-within:ring-ring/20",
        compact ? "py-6" : "py-12",
        dragging && "scale-[1.01] border-primary bg-primary/[0.06]",
        className,
      )}
    >
      <div
        className={cn(
          "flex h-11 w-11 items-center justify-center rounded-xl border bg-background text-muted-foreground shadow-sm transition-all group-hover:-translate-y-0.5 group-hover:text-primary",
          dragging && "-translate-y-1 text-primary",
        )}
      >
        <UploadCloud className="h-5 w-5" />
      </div>
      <div>
        <p className="text-sm font-medium">{dragging ? "Release to load" : title}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {hint ?? (
            <>
              or <span className="text-primary underline-offset-2 group-hover:underline">browse</span> — stays on your device
            </>
          )}
        </p>
      </div>
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept={accept}
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          if (inputRef.current) inputRef.current.value = "";
        }}
      />
    </label>
  );
}
