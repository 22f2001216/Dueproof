"use client";

import * as React from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useCase } from "@/components/case-provider";
import { Traceable } from "@/components/traceable";
import { StatusChip } from "@/components/status-chip";
import { EvidenceRail } from "@/components/evidence-rail";
import { formatDate, formatINR, getInvoiceSortValue, getInvoiceTotalClaim } from "@/lib/format";

export function LedgerTimelineTab() {
  const { caseResult } = useCase();
  const [expanded, setExpanded] = React.useState<Record<string, boolean>>({});
  const initializedRef = React.useRef(false);

  const sortedInvoices = React.useMemo(() => {
    if (!caseResult) return [];
    return [...caseResult.invoices].sort(
      (a, b) => getInvoiceSortValue(caseResult, b) - getInvoiceSortValue(caseResult, a)
    );
  }, [caseResult]);

  // Expand the highest-claim invoice on initial load so the Evidence Rail is immediately visible
  React.useEffect(() => {
    if (!initializedRef.current && sortedInvoices.length > 0) {
      initializedRef.current = true;
      setExpanded({ [sortedInvoices[0].invoiceNo]: true });
    }
  }, [sortedInvoices]);

  if (!caseResult) return null;

  const toggleRow = (invoiceNo: string) => {
    setExpanded((prev) => ({ ...prev, [invoiceNo]: !prev[invoiceNo] }));
  };

  return (
    <div className="rounded-[var(--radius-m)] border border-[var(--hairline)] bg-[var(--surface)] overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow className="bg-[var(--canvas)] hover:bg-[var(--canvas)] border-b border-[var(--hairline)]">
            <TableHead className="w-8 px-1.5" aria-label="Expand evidence rail" />
            <TableHead className="text-[12px] font-medium text-[var(--ink-muted)] h-9 px-2">
              Invoice
            </TableHead>
            <TableHead className="text-[12px] font-medium text-[var(--ink-muted)] h-9 px-2">
              Status
            </TableHead>
            <TableHead className="text-[12px] font-medium text-[var(--ink-muted)] h-9 px-2">
              Due date
            </TableHead>
            <TableHead className="text-[12px] font-medium text-[var(--ink-muted)] h-9 px-2 text-right">
              Overdue
            </TableHead>
            <TableHead className="text-[12px] font-medium text-[var(--ink-muted)] h-9 px-2 text-right">
              Outstanding
            </TableHead>
            <TableHead className="text-[12px] font-medium text-[var(--ink-muted)] h-9 px-2 text-right">
              Interest
            </TableHead>
            <TableHead className="text-[12px] font-medium text-[var(--ink-muted)] h-9 px-2.5 text-right">
              Total
            </TableHead>
          </TableRow>
        </TableHeader>

        <TableBody>
          {sortedInvoices.map((inv) => {
            const isOpen = !!expanded[inv.invoiceNo];
            const totalClaim = getInvoiceTotalClaim(caseResult, inv);

            return (
              <React.Fragment key={inv.invoiceNo}>
                <TableRow
                  className={`border-b border-[var(--hairline)] hover:bg-[var(--row-hover)] transition-colors ${
                    isOpen ? "bg-[var(--row-hover)]/50" : ""
                  }`}
                >
                  <TableCell className="px-1.5 py-2 align-middle">
                    <button
                      type="button"
                      onClick={() => toggleRow(inv.invoiceNo)}
                      aria-expanded={isOpen}
                      aria-label={`${isOpen ? "Collapse" : "Expand"} evidence rail for ${inv.invoiceNo}`}
                      className="size-7 min-w-[24px] min-h-[24px] inline-flex items-center justify-center rounded-[var(--radius-s)] text-[var(--ink-muted)] hover:bg-[var(--surface)] hover:text-[var(--ink)] cursor-pointer"
                    >
                      {isOpen ? (
                        <ChevronDown className="size-4" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="size-4" aria-hidden="true" />
                      )}
                    </button>
                  </TableCell>

                  <TableCell className="px-2 py-2 align-middle">
                    <button
                      type="button"
                      onClick={() => toggleRow(inv.invoiceNo)}
                      className="min-h-[24px] min-w-[24px] inline-flex items-center px-1 py-0.5 font-data text-[12.5px] font-medium text-[var(--ink)] hover:text-[var(--authority)] cursor-pointer text-left whitespace-nowrap rounded-[var(--radius-s)]"
                    >
                      {inv.invoiceNo}
                    </button>
                  </TableCell>

                  <TableCell className="px-2 py-2 align-middle">
                    <Traceable
                      target={{ kind: "invoice-status", invoiceNo: inv.invoiceNo }}
                      className="min-h-[24px] min-w-[24px] inline-flex items-center px-1 py-0.5"
                    >
                      <StatusChip invoice={inv} />
                    </Traceable>
                  </TableCell>

                  <TableCell className="px-2 py-2 align-middle">
                    <Traceable
                      target={{ kind: "invoice-due-date", invoiceNo: inv.invoiceNo }}
                      className="min-h-[24px] min-w-[24px] inline-flex items-center px-1.5 py-0.5 font-data text-[12.5px] text-[var(--ink)] whitespace-nowrap"
                    >
                      {formatDate(inv.dueDate)}
                    </Traceable>
                  </TableCell>

                  <TableCell className="px-2 py-2 align-middle text-right">
                    <Traceable
                      target={{ kind: "invoice-due-date", invoiceNo: inv.invoiceNo }}
                      className="min-h-[24px] min-w-[24px] inline-flex items-center justify-end px-1.5 py-0.5 font-data text-[12.5px] text-[var(--ink-muted)] whitespace-nowrap ml-auto"
                    >
                      {inv.overdueDays}d
                    </Traceable>
                  </TableCell>

                  <TableCell className="px-2 py-2 align-middle text-right">
                    <Traceable
                      target={{ kind: "invoice-outstanding", invoiceNo: inv.invoiceNo }}
                      className="min-h-[24px] min-w-[24px] inline-flex items-center justify-end px-1.5 py-0.5 font-data text-[12.5px] text-[var(--ink)] whitespace-nowrap ml-auto"
                    >
                      {formatINR(inv.outstanding)}
                    </Traceable>
                  </TableCell>

                  <TableCell className="px-2 py-2 align-middle text-right">
                    <Traceable
                      target={{ kind: "invoice-interest", invoiceNo: inv.invoiceNo }}
                      className={`min-h-[24px] min-w-[24px] inline-flex items-center justify-end px-1.5 py-0.5 font-data text-[12.5px] whitespace-nowrap ml-auto ${
                        inv.interest !== "0.00"
                          ? "text-[var(--overdue)] font-medium"
                          : "text-[var(--ink-muted)]"
                      }`}
                    >
                      {formatINR(inv.interest)}
                    </Traceable>
                  </TableCell>

                  <TableCell className="px-2.5 py-2 align-middle text-right">
                    <Traceable
                      target={{ kind: "invoice-total", invoiceNo: inv.invoiceNo }}
                      className="min-h-[24px] min-w-[24px] inline-flex items-center justify-end px-1.5 py-0.5 font-data text-[13px] font-semibold text-[var(--ink)] whitespace-nowrap ml-auto"
                    >
                      {totalClaim !== null
                        ? formatINR(totalClaim)
                        : `${formatINR(inv.outstanding)} + ${formatINR(inv.interest)}`}
                    </Traceable>
                  </TableCell>
                </TableRow>

                {isOpen ? (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={8} className="p-0 whitespace-normal">
                      <EvidenceRail invoice={inv} asOf={caseResult.asOf} />
                    </TableCell>
                  </TableRow>
                ) : null}
              </React.Fragment>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
