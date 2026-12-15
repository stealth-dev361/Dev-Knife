"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy } from "lucide-react";

import { Button, type ButtonProps } from "@/components/ui/button";
import { useCopy } from "@/lib/hooks";
import { cn } from "@/lib/utils";

interface CopyButtonProps extends Omit<ButtonProps, "onClick" | "value"> {
  value: string | (() => string);
  label?: string;
  toastLabel?: string;
}

export function CopyButton({
  value,
  label,
  toastLabel,
  variant = "ghost",
  size,
  className,
  disabled,
  ...props
}: CopyButtonProps) {
  const { copied, copy } = useCopy();
  const resolvedSize = size ?? (label ? "sm" : "icon-sm");

  return (
    <Button
      variant={variant}
      size={resolvedSize}
      disabled={disabled}
      aria-label={label ?? "Copy to clipboard"}
      className={cn(copied && "text-primary", className)}
      onClick={() => void copy(typeof value === "function" ? value() : value, toastLabel)}
      {...props}
    >
      <span className="relative inline-flex h-3.5 w-3.5 items-center justify-center">
        <AnimatePresence mode="popLayout" initial={false}>
          {copied ? (
            <motion.span
              key="check"
              initial={{ scale: 0.4, opacity: 0, rotate: -45 }}
              animate={{ scale: 1, opacity: 1, rotate: 0 }}
              exit={{ scale: 0.4, opacity: 0 }}
              transition={{ type: "spring", stiffness: 500, damping: 22 }}
              className="absolute inset-0 inline-flex items-center justify-center"
            >
              <Check className="!size-3.5" strokeWidth={3} />
            </motion.span>
          ) : (
            <motion.span
              key="copy"
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.6, opacity: 0 }}
              transition={{ duration: 0.12 }}
              className="absolute inset-0 inline-flex items-center justify-center"
            >
              <Copy className="!size-3.5" />
            </motion.span>
          )}
        </AnimatePresence>
      </span>
      {label && <span>{copied ? "Copied" : label}</span>}
    </Button>
  );
}
