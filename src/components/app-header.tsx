"use client";

import { Download, RotateCcw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCase } from "@/components/case-provider";
import { formatDate } from "@/lib/format";

interface AppHeaderProps {
  onOpenExport: () => void;
}

export function AppHeader({ onOpenExport }: AppHeaderProps) {
  const { caseResult, isProcessing, resetCase: clearCase } = useCase();
  const resetCase = () => {
    if (!caseResult || window.confirm("Start a new case? The current case is cleared from this page.")) clearCase();
  };

  return (
    <header className="h-14 shrink-0 border-b border-[var(--hairline)] bg-[var(--surface)] px-4 lg:px-6 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={resetCase}
          disabled={isProcessing}
          className="flex items-center gap-2 text-[16px] font-semibold tracking-tight text-[var(--ink)] hover:text-[var(--authority)] transition-colors cursor-pointer disabled:opacity-60 shrink-0 rounded-[var(--radius-s)]"
        >
          <ShieldCheck className="size-4 text-[var(--authority)]" aria-hidden="true" />
          <span>DueProof</span>
        </button>

        {caseResult ? (
          <>
            <span className="h-4 w-px bg-[var(--hairline)] hidden sm:block" aria-hidden="true" />
            <div className="hidden sm:flex items-center gap-2 min-w-0 text-[14px]">
              <span className="font-medium text-[var(--ink)] truncate">
                {caseResult.supplier.name} vs {caseResult.buyer.name}
              </span>
              {caseResult.synthetic ? (
                <span className="shrink-0 rounded-[var(--radius-s)] border border-[var(--hairline)] bg-[var(--canvas)] px-2 py-0.5 text-[12px] text-[var(--ink-muted)]">
                  Synthetic demo data
                </span>
              ) : null}
            </div>
          </>
        ) : null}
      </div>

      {caseResult ? (
        <div className="flex items-center gap-3 shrink-0">
          <span className="text-[13px] text-[var(--ink-muted)] hidden md:inline">
            As of <span className="font-data text-[var(--ink)]">{formatDate(caseResult.asOf)}</span>
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={resetCase}
            className="hidden lg:inline-flex text-[13px] text-[var(--ink-muted)] hover:text-[var(--ink)]"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            New case
          </Button>
          <Button
            type="button"
            onClick={onOpenExport}
            className="hidden md:inline-flex bg-[var(--authority)] text-white hover:bg-[var(--authority)]/90 rounded-[var(--radius-s)] h-9 px-3.5 text-[14px] font-medium cursor-pointer"
          >
            <Download className="size-4" aria-hidden="true" />
            Export recovery pack
          </Button>
        </div>
      ) : null}
    </header>
  );
}
