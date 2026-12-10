"use client";

import * as React from "react";
import { cn } from "cn";
import { useCase } from "@/components/case-provider";
import type { TraceableTarget } from "@/lib/targets";

interface TraceableProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> {
  target: TraceableTarget;
  children: React.ReactNode;
  inline?: boolean;
}

/**
 * Interactive wrapper around any figure, date, chip, or document reference
 * from CaseResult. Opens the ProvenanceDrawer and restores focus on close.
 */
export function Traceable({
  target,
  children,
  className,
  inline = false,
  ...props
}: TraceableProps) {
  const { openDrawer } = useCase();

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        openDrawer(target, e.currentTarget);
      }}
      className={cn(
        "traceable-trigger group/trace cursor-pointer text-left transition-colors rounded-[var(--radius-s)]",
        inline
          ? "inline-flex items-baseline gap-1 underline decoration-[var(--hairline-strong)] underline-offset-3 hover:decoration-[var(--authority)] hover:text-[var(--authority)]"
          : "hover:bg-[var(--row-hover)]",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}
