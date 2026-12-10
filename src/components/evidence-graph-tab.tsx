"use client";

import * as React from "react";
import { AlertTriangle, CheckCircle2, FileText, XCircle } from "lucide-react";
import type { ChainStep, CheckResult, DocumentArtifact } from "@/contracts";
import { useCase } from "@/components/case-provider";
import { Traceable } from "@/components/traceable";
import { Checkbox } from "@/components/ui/checkbox";
import { formatShortDate, truncateMiddle } from "@/lib/format";

const STEP_TITLE: Record<ChainStep["step"], string> = {
  order: "Order",
  invoice: "Invoice",
  delivery: "Delivery",
  acceptance: "Acceptance",
  payment: "Payment",
};

function StepIcon({ status }: { status: ChainStep["status"] }) {
  if (status === "proven") {
    return <CheckCircle2 className="size-3.5 shrink-0 text-[var(--cleared)]" aria-hidden="true" />;
  }
  if (status === "weak") {
    return (
      <AlertTriangle className="size-3.5 shrink-0 text-[var(--attention)]" aria-hidden="true" />
    );
  }
  if (status === "missing") {
    return <XCircle className="size-3.5 shrink-0 text-[var(--overdue)]" aria-hidden="true" />;
  }
  return <span className="size-3.5 shrink-0 rounded-full bg-[var(--hairline-strong)]" />;
}

function docNameForStep(step: ChainStep, docs: DocumentArtifact[]): string {
  const firstDocId = step.sources[0]?.docId;
  if (!firstDocId) return "No document";
  const doc = docs.find((d) => d.id === firstDocId);
  return doc ? truncateMiddle(doc.filename, 18) : firstDocId;
}

function CheckBadge({ result }: { result: CheckResult["result"] }) {
  if (result === "pass") {
    return (
      <span className="inline-flex items-center gap-1 rounded-[var(--radius-s)] bg-[var(--cleared-tint)] px-2 py-0.5 text-[12px] font-medium text-[var(--cleared)] shrink-0">
        <CheckCircle2 className="size-3.5" aria-hidden="true" />
        Pass
      </span>
    );
  }
  if (result === "warn") {
    return (
      <span className="inline-flex items-center gap-1 rounded-[var(--radius-s)] bg-[var(--attention-tint)] px-2 py-0.5 text-[12px] font-medium text-[var(--attention)] shrink-0">
        <AlertTriangle className="size-3.5" aria-hidden="true" />
        Warn
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-[var(--radius-s)] bg-[var(--overdue-tint)] px-2 py-0.5 text-[12px] font-medium text-[var(--overdue)] shrink-0">
      <XCircle className="size-3.5" aria-hidden="true" />
      Fail
    </span>
  );
}

export function EvidenceGraphTab() {
  const { caseResult, checkedMissingIds, toggleMissingChecked } = useCase();
  if (!caseResult) return null;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] gap-6 items-start">
      {/* Left column: per-invoice 5-step chains + eligibility checks */}
      <div className="space-y-6 min-w-0">
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[16px] leading-6 font-semibold text-[var(--ink)]">
              Proof chains by invoice
            </h2>
            <span className="text-[12px] text-[var(--ink-faint)]">
              Click any step to inspect its excerpt
            </span>
          </div>

          <div className="space-y-3">
            {caseResult.invoices.map((inv) => (
              <div
                key={inv.invoiceNo}
                className="rounded-[var(--radius-m)] border border-[var(--hairline)] bg-[var(--surface)] p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-data text-[14px] font-semibold text-[var(--ink)]">
                    {inv.invoiceNo}
                  </span>
                  <span className="text-[12px] text-[var(--ink-muted)]">
                    {inv.writtenAgreement
                      ? `Written PO (${inv.appliedDays}d cap)`
                      : `No written agreement (${inv.appliedDays}d)`}
                  </span>
                </div>

                {/* Five boxes in a row joined by connecting lines */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-stretch relative">
                  {inv.chain.map((step, idx) => {
                    const borderTone =
                      step.status === "proven"
                        ? "border-[var(--hairline)] bg-[var(--canvas)]"
                        : step.status === "weak"
                          ? "border-[var(--attention)]/50 bg-[var(--attention-tint)]/50"
                          : step.status === "missing"
                            ? "border-[var(--overdue)]/60 bg-[var(--overdue-tint)]/50"
                            : "border-[var(--hairline)] bg-[var(--canvas)]";

                    return (
                      <div key={step.step} className="relative flex items-stretch">
                        {idx > 0 ? (
                          <span
                            className="hidden sm:block absolute -left-2 top-1/2 w-2 h-px bg-[var(--hairline-strong)]"
                            aria-hidden="true"
                          />
                        ) : null}
                        <Traceable
                          target={{
                            kind: "chain-step",
                            invoiceNo: inv.invoiceNo,
                            step: step.step,
                          }}
                          className={`w-full rounded-[var(--radius-s)] border p-2 flex flex-col justify-between gap-1.5 hover:border-[var(--authority)] ${borderTone}`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[12px] font-medium text-[var(--ink)]">
                              {STEP_TITLE[step.step]}
                            </span>
                            <StepIcon status={step.status} />
                          </div>
                          <div className="space-y-0.5 min-w-0">
                            <div className="font-data text-[11px] text-[var(--ink-muted)]">
                              {step.date ? formatShortDate(step.date) : "Unpaid"}
                            </div>
                            <div className="flex items-center gap-1 text-[11px] text-[var(--ink-faint)] truncate">
                              <FileText className="size-3 shrink-0" aria-hidden="true" />
                              <span className="truncate">
                                {docNameForStep(step, caseResult.documents)}
                              </span>
                            </div>
                          </div>
                        </Traceable>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Eligibility checks underneath */}
        <section className="space-y-3">
          <h2 className="text-[16px] leading-6 font-semibold text-[var(--ink)]">
            Eligibility checks
          </h2>
          <div className="divide-y divide-[var(--hairline)] rounded-[var(--radius-m)] border border-[var(--hairline)] bg-[var(--surface)]">
            {caseResult.eligibility.map((chk) => (
              <Traceable
                key={chk.id}
                target={{ kind: "check", checkId: chk.id }}
                className="w-full p-3.5 flex items-start justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="text-[14px] font-medium text-[var(--ink)]">{chk.label}</div>
                  <p className="text-[13px] leading-5 text-[var(--ink-muted)]">{chk.detail}</p>
                  <p className="text-[12px] text-[var(--ink-faint)]">{chk.citation}</p>
                </div>
                <CheckBadge result={chk.result} />
              </Traceable>
            ))}
          </div>
        </section>
      </div>

      {/* Right column: Missing proof checklist */}
      <aside className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[16px] leading-6 font-semibold text-[var(--ink)]">
            Missing proof ({caseResult.missing.length})
          </h2>
        </div>

        {caseResult.missing.length === 0 ? (
          <div className="rounded-[var(--radius-m)] border border-[var(--hairline)] bg-[var(--surface)] p-4 text-[14px] text-[var(--ink-muted)]">
            All invoice proof links are backed by primary documents.
          </div>
        ) : (
          <div className="space-y-3">
            {caseResult.missing.map((item) => {
              const checked = !!checkedMissingIds[item.id];
              return (
                <div
                  key={item.id}
                  className={`rounded-[var(--radius-m)] border border-[var(--hairline)] bg-[var(--surface)] p-4 space-y-2.5 transition-opacity ${
                    checked ? "opacity-65" : ""
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <label
                      htmlFor={`missing-${item.id}`}
                      className="flex items-start gap-2.5 cursor-pointer"
                    >
                      <Checkbox
                        id={`missing-${item.id}`}
                        checked={checked}
                        onCheckedChange={() => toggleMissingChecked(item.id)}
                        className="mt-0.5"
                      />
                      <span
                        className={`text-[14px] font-semibold text-[var(--ink)] ${
                          checked ? "line-through" : ""
                        }`}
                      >
                        {item.missing}
                      </span>
                    </label>

                    <span
                      className={`shrink-0 inline-flex items-center gap-1 rounded-[var(--radius-s)] px-2 py-0.5 text-[11px] font-medium ${
                        item.severity === "critical"
                          ? "bg-[var(--overdue-tint)] text-[var(--overdue)]"
                          : "bg-[var(--attention-tint)] text-[var(--attention)]"
                      }`}
                    >
                      <AlertTriangle className="size-3" aria-hidden="true" />
                      {item.severity === "critical" ? "Critical" : "Attention"}
                    </span>
                  </div>

                  <div className="pl-6 space-y-1.5 text-[13px] leading-5">
                    <div className="font-data text-[12px] text-[var(--ink-faint)]">
                      {item.invoiceNo}
                    </div>
                    <p className="text-[var(--ink-muted)]">
                      <span className="font-medium text-[var(--ink)]">Weakens: </span>
                      {item.impact}
                    </p>
                    <p className="text-[var(--ink-muted)]">
                      <span className="font-medium text-[var(--ink)]">This week: </span>
                      {item.remediation}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </aside>
    </div>
  );
}
