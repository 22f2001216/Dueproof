"use client";

import { AlertCircle, AlertTriangle, CheckCircle2, CircleDot, Info } from "lucide-react";
import type { ReconciliationResult } from "@/contracts";

interface StatusChipProps {
  invoice: ReconciliationResult;
}

export function StatusChip({ invoice }: StatusChipProps) {
  switch (invoice.status) {
    case "cleared":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-s)] bg-[var(--cleared-tint)] px-2 py-0.5 text-[12px] font-medium text-[var(--cleared)] whitespace-nowrap">
          <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
          Paid
        </span>
      );
    case "cleared_net_of_tds": {
      const tdsRate = invoice.payments.find((p) => p.tds)?.tds?.rate ?? "2";
      return (
        <span className="inline-flex items-center gap-1 rounded-[var(--radius-s)] bg-[var(--cleared-tint)] px-2 py-0.5 text-[11.5px] leading-4 font-medium text-[var(--cleared)] whitespace-normal max-w-[155px] xl:max-w-none">
          <Info className="size-3.5 shrink-0" aria-hidden="true" />
          <span>Paid net of {tdsRate}% TDS, check 26AS</span>
        </span>
      );
    }
    case "partial":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-s)] bg-[var(--attention-tint)] px-2 py-0.5 text-[12px] font-medium text-[var(--attention)] whitespace-nowrap">
          <CircleDot className="size-3.5 shrink-0" aria-hidden="true" />
          Part-paid
        </span>
      );
    case "disputed":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-s)] border border-[var(--overdue)] bg-[var(--surface)] px-2 py-0.5 text-[12px] font-medium text-[var(--overdue)] whitespace-nowrap">
          <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
          Disputed
        </span>
      );
    case "unpaid":
    default:
      return (
        <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-s)] bg-[var(--overdue-tint)] px-2 py-0.5 text-[12px] font-medium text-[var(--overdue)] whitespace-nowrap">
          <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
          Unpaid
        </span>
      );
  }
}
