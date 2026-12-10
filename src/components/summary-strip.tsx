"use client";

import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { useCase } from "@/components/case-provider";
import { Traceable } from "@/components/traceable";
import { formatINR, formatShortDate } from "@/lib/format";

export function SummaryStrip() {
  const { caseResult } = useCase();
  if (!caseResult) return null;

  const failingCheck = caseResult.eligibility.find((c) => c.result === "fail");
  const warningCheck = caseResult.eligibility.find((c) => c.result === "warn");

  const eligibilityTone = failingCheck ? "fail" : warningCheck ? "warn" : "pass";
  const eligibilityText = failingCheck
    ? `Check failed: ${failingCheck.label}`
    : warningCheck
      ? `Review needed: ${warningCheck.label}`
      : `Eligible: ${caseResult.supplier.classification}, Udyam before all orders`;

  return (
    <div className="shrink-0 bg-[var(--surface)] border-b border-[var(--hairline)]">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:flex lg:items-stretch lg:min-h-[72px] divide-y md:divide-y-0 lg:divide-x divide-[var(--hairline)]">
        {/* 1. Eligibility */}
        <Traceable
          target={{ kind: "summary-eligibility" }}
          className="px-4 py-2.5 lg:py-2 flex flex-col justify-center lg:max-w-[235px] lg:shrink-0"
        >
          <span className="text-[12px] leading-4 text-[var(--ink-faint)]">Eligibility</span>
          <span className="mt-1 flex items-center gap-1.5 text-[13px] leading-5 font-medium text-[var(--ink)]">
            {eligibilityTone === "pass" ? (
              <CheckCircle2
                className="size-4 shrink-0 text-[var(--cleared)]"
                aria-hidden="true"
              />
            ) : eligibilityTone === "warn" ? (
              <AlertTriangle
                className="size-4 shrink-0 text-[var(--attention)]"
                aria-hidden="true"
              />
            ) : (
              <XCircle className="size-4 shrink-0 text-[var(--overdue)]" aria-hidden="true" />
            )}
            <span className="line-clamp-2">{eligibilityText}</span>
          </span>
        </Traceable>

        {/* 2. Principal */}
        <Traceable
          target={{ kind: "summary-principal" }}
          className="px-4 py-2.5 lg:py-2 flex flex-col justify-center lg:flex-[0.9] min-w-0"
        >
          <span className="text-[12px] leading-4 text-[var(--ink-faint)]">
            Principal outstanding
          </span>
          <span className="mt-0.5 font-data text-[16px] xl:text-[18px] leading-6 font-medium text-[var(--ink)] truncate">
            {formatINR(caseResult.totals.principal)}
          </span>
        </Traceable>

        {/* 3. Interest */}
        <Traceable
          target={{ kind: "summary-interest" }}
          className="px-4 py-2.5 lg:py-2 flex flex-col justify-center lg:flex-[0.95] min-w-0"
        >
          <span className="text-[12px] leading-4 text-[var(--ink-faint)]">Interest to {formatShortDate(caseResult.asOf)}</span>
          <div className="mt-0.5 flex items-baseline gap-2 flex-wrap">
            <span className="font-data text-[16px] xl:text-[18px] leading-6 font-medium text-[var(--overdue)]">
              {formatINR(caseResult.totals.interest)}
            </span>
            <span className="text-[12px] text-[var(--ink-muted)] whitespace-nowrap">
              at <span className="font-data">{caseResult.totals.currentAnnualRate}%</span> p.a.
            </span>
          </div>
        </Traceable>

        {/* 4. Recoverable (largest figure on screen) */}
        <Traceable
          target={{ kind: "summary-recoverable" }}
          className="px-4 py-2.5 lg:py-2 flex flex-col justify-center lg:flex-[1.35] min-w-0"
        >
          <span className="text-[12px] leading-4 text-[var(--ink-faint)]">Total recoverable</span>
          <span className="mt-0.5 font-data text-[30px] xl:text-[36px] leading-[36px] xl:leading-[44px] font-semibold text-[var(--ink)] tracking-tight truncate">
            {formatINR(caseResult.totals.recoverable)}
          </span>
        </Traceable>

        {/* 5. Evidence completeness */}
        <Traceable
          target={{ kind: "summary-evidence" }}
          className="px-4 py-2.5 lg:py-2 flex flex-col justify-center lg:w-[190px] lg:shrink-0 md:col-span-2 lg:col-span-1"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] leading-4 text-[var(--ink-faint)]">Evidence</span>
            <span className="font-data text-[15px] leading-5 font-medium text-[var(--ink)]">
              {caseResult.totals.evidenceCompleteness}%
            </span>
          </div>
          <div
            className="mt-1.5 flex items-center gap-1.5"
            aria-label={`Evidence completeness ${caseResult.totals.evidenceCompleteness}% across ${caseResult.invoices.length} invoices`}
          >
            {caseResult.invoices.map((inv) => (
              <div key={inv.invoiceNo} className="flex items-center gap-[2px]">
                {inv.chain.map((step) => (
                  <span
                    key={step.step}
                    className={`h-2.5 w-1 rounded-[1px] ${
                      step.status === "proven"
                        ? "bg-[var(--cleared)]"
                        : step.status === "weak"
                          ? "bg-[var(--attention)]"
                          : step.status === "missing"
                            ? "bg-[var(--overdue)]"
                            : "bg-[var(--hairline-strong)]"
                    }`}
                  />
                ))}
              </div>
            ))}
          </div>
        </Traceable>
      </div>

      {/* Compliance strip: 32px directly under summary strip, never dismissible */}
      <div className="min-h-8 border-t border-[var(--hairline)] bg-[var(--attention-tint)] px-4 lg:px-6 py-1.5 flex items-center gap-2 text-[14px] leading-5 text-[var(--ink-muted)]">
        <Info className="size-4 shrink-0 text-[var(--attention)]" aria-hidden="true" />
        <span>
          Evidence preparation &amp; reconciliation tool. Review with your CA/advocate before
          filing; not legal advice.
        </span>
      </div>
    </div>
  );
}
