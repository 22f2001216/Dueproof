"use client";

import * as React from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Info,
  XCircle,
} from "lucide-react";
import type {
  CaseResult,
  CheckResult,
  ReconciliationResult,
  SourceRef,
} from "@/contracts";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { useCase } from "@/components/case-provider";
import { ExcerptQuote } from "@/components/excerpt-quote";
import {
  formatBytes,
  formatDate,
  formatDocType,
  formatEventKind,
  formatINR,
  formatShortDate,
} from "@/lib/format";
import type { TraceableTarget } from "@/lib/targets";
import { PlanProvenance } from "@/components/plan-provenance";

function uniqueSources(sources: SourceRef[]): SourceRef[] {
  const seen = new Set<string>();
  const out: SourceRef[] = [];
  for (const s of sources) {
    const key = `${s.docId}|${s.page ?? ""}|${s.line ?? ""}|${s.excerpt}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(s);
    }
  }
  return out;
}

function getOdrClaim(caseResult: CaseResult, inv: ReconciliationResult): string | null {
  const row = caseResult.dossier.odrRows.find((r) => r.invoiceNo === inv.invoiceNo);
  if (row?.totalClaim) return formatINR(row.totalClaim);
  if (inv.outstanding === "0.00" && inv.interest === "0.00") return formatINR("0.00");
  if (inv.interest === "0.00") return formatINR(inv.outstanding);
  if (inv.outstanding === "0.00") return formatINR(inv.interest);
  return null;
}

function CheckBadge({ result }: { result: CheckResult["result"] }) {
  if (result === "pass") {
    return (
      <span className="inline-flex items-center gap-1 rounded-[var(--radius-s)] bg-[var(--cleared-tint)] px-2 py-0.5 text-[12px] font-medium text-[var(--cleared)]">
        <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
        Pass
      </span>
    );
  }
  if (result === "warn") {
    return (
      <span className="inline-flex items-center gap-1 rounded-[var(--radius-s)] bg-[var(--attention-tint)] px-2 py-0.5 text-[12px] font-medium text-[var(--attention)]">
        <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
        Attention
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-[var(--radius-s)] bg-[var(--overdue-tint)] px-2 py-0.5 text-[12px] font-medium text-[var(--overdue)]">
      <XCircle className="size-3.5 shrink-0" aria-hidden="true" />
      Fail
    </span>
  );
}

function SourcesSection({
  sources,
  caseResult,
  heading = "Where the inputs came from",
}: {
  sources: SourceRef[];
  caseResult: CaseResult;
  heading?: string;
}) {
  const deduped = uniqueSources(sources);
  if (deduped.length === 0) return null;
  return (
    <section className="space-y-2.5">
      <h3 className="text-[14px] font-semibold text-[var(--ink)]">{heading}</h3>
      <div className="space-y-2.5">
        {deduped.map((src, idx) => (
          <ExcerptQuote
            key={`${src.docId}-${idx}`}
            source={src}
            documents={caseResult.documents}
          />
        ))}
      </div>
    </section>
  );
}

function DateRuleSummary({ inv }: { inv: ReconciliationResult }) {
  const agreementRule = inv.writtenAgreement
    ? inv.agreedDays && inv.agreedDays > inv.appliedDays
      ? `Written PO term ${inv.agreedDays} days, capped at ${inv.appliedDays} days from acceptance by MSMED Act s.15.`
      : `Written PO term ${inv.appliedDays} days from acceptance under MSMED Act s.15.`
    : `No written agreement found; ${inv.appliedDays}-day statutory limit from acceptance under MSMED Act s.15.`;

  const acceptanceRule =
    inv.acceptanceBasis === "deemed_no_objection"
      ? `Deemed accepted on delivery (${formatDate(inv.acceptanceDate)}): no written objection within 15 days (s.2(b) Explanation).`
      : inv.acceptanceBasis === "written"
        ? `Written buyer acceptance dated ${formatDate(inv.acceptanceDate)}.`
        : inv.acceptanceBasis === "disputed"
          ? "Written objection recorded; invoice is marked disputed until the objection is removed."
          : "Acceptance date not yet established from uploaded records.";

  return (
    <div className="rounded-[var(--radius-m)] border border-[var(--hairline)] bg-[var(--canvas)] p-3 space-y-1.5 text-[14px] leading-5 text-[var(--ink)]">
      <p>{agreementRule}</p>
      <p className="text-[var(--ink-muted)]">{acceptanceRule}</p>
    </div>
  );
}

function InterestCalculationSection({ inv }: { inv: ReconciliationResult }) {
  if (inv.interestSegments.length === 0) {
    return (
      <section className="space-y-2">
        <h3 className="text-[14px] font-semibold text-[var(--ink)]">How it was worked out</h3>
        <p className="text-[14px] leading-5 text-[var(--ink-muted)]">
          No Section 16 interest accrued ({inv.overdueDays} overdue days).
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-2.5">
      <h3 className="text-[14px] font-semibold text-[var(--ink)]">How it was worked out</h3>
      <p className="text-[13px] leading-5 text-[var(--ink-muted)]">
        Section 16 compounds monthly rests at 3× the RBI Bank Rate in force each day ({inv.overdueDays}{" "}
        overdue days through as-of date).
      </p>
      <div className="rounded-[var(--radius-m)] border border-[var(--hairline)] overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-[var(--canvas)] hover:bg-[var(--canvas)]">
              <TableHead className="text-[12px] font-medium text-[var(--ink-muted)] h-8 px-1.5">
                Period
              </TableHead>
              <TableHead className="text-[12px] font-medium text-[var(--ink-muted)] h-8 px-1 text-right">
                Days
              </TableHead>
              <TableHead className="text-[12px] font-medium text-[var(--ink-muted)] h-8 px-1 text-right">
                Rate
              </TableHead>
              <TableHead className="text-[12px] font-medium text-[var(--ink-muted)] h-8 px-1 text-right">
                Opening
              </TableHead>
              <TableHead className="text-[12px] font-medium text-[var(--ink-muted)] h-8 px-1.5 text-right">
                Interest
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {inv.interestSegments.map((seg, i) => {
              const nextFrom = inv.interestSegments[i + 1]?.from;
              return (
                <React.Fragment key={`${seg.from}-${seg.to}`}>
                  <TableRow className="hover:bg-[var(--row-hover)]">
                    <TableCell className="px-1.5 py-2 text-[12px] font-data whitespace-nowrap">
                      {formatShortDate(seg.from)}–{formatShortDate(seg.to)}
                    </TableCell>
                    <TableCell className="px-1 py-2 text-[12px] font-data text-right">
                      {seg.days}
                    </TableCell>
                    <TableCell className="px-1 py-2 text-[12px] font-data text-right">
                      {seg.annualRate}%
                    </TableCell>
                    <TableCell className="px-1 py-2 text-[12px] font-data text-right whitespace-nowrap">
                      {formatINR(seg.openingBalance)}
                    </TableCell>
                    <TableCell className="px-1.5 py-2 text-[12px] font-data font-medium text-right whitespace-nowrap">
                      {formatINR(seg.interest)}
                    </TableCell>
                  </TableRow>
                  {seg.restAtEnd ? (
                    <TableRow className="bg-[var(--canvas)] hover:bg-[var(--canvas)]">
                      <TableCell
                        colSpan={5}
                        className="px-1.5 py-1.5 text-[12px] text-[var(--ink-muted)] whitespace-normal"
                      >
                        {nextFrom
                          ? `Added to balance on ${formatDate(nextFrom)} (monthly rest)`
                          : `Added to balance at end of ${formatDate(seg.to)} (monthly rest)`}
                      </TableCell>
                    </TableRow>
                  ) : null}
                </React.Fragment>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <p className="text-[12px] leading-4 text-[var(--ink-faint)]">
        Each period is rounded to paise independently for display; the invoice total is rounded once from full-precision daily accrual.
      </p>
    </section>
  );
}

function DocumentModeView({ docId, caseResult }: { docId: string; caseResult: CaseResult }) {
  const [copied, setCopied] = React.useState(false);
  const doc = caseResult.documents.find((d) => d.id === docId);
  const manifestItem = caseResult.dossier.manifest.find((m) => m.docId === docId);
  const docEvents = caseResult.events.filter((e) => e.source.docId === docId);

  if (!doc) {
    return (
      <p className="text-[14px] text-[var(--ink-muted)]">
        Document record not found in the current case.
      </p>
    );
  }

  const copyHash = async () => {
    try {
      await navigator.clipboard.writeText(doc.sha256);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted browser contexts
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-[var(--radius-m)] border border-[var(--hairline)] bg-[var(--canvas)] p-3.5 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-0.5 min-w-0">
            <div className="text-[12px] text-[var(--ink-faint)]">Document type</div>
            <div className="text-[14px] font-medium text-[var(--ink)]">
              {formatDocType(doc.docType)}
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-[12px] text-[var(--ink-faint)]">Size</div>
            <div className="text-[14px] font-data text-[var(--ink)]">{formatBytes(doc.bytes)}</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-[12px]">
          <div>
            <div className="text-[var(--ink-faint)]">MIME type</div>
            <div className="font-data text-[var(--ink-muted)]">{doc.mime}</div>
          </div>
          <div>
            <div className="text-[var(--ink-faint)]">Text layer</div>
            <div className="text-[var(--ink)]">
              {doc.textLayer ? "Embedded text" : "Image scan (vision-read)"}
            </div>
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[12px] text-[var(--ink-faint)]">SHA-256 fingerprint</span>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={copyHash}
              className="h-6 px-2 text-[12px] text-[var(--authority)]"
            >
              {copied ? (
                <>
                  <Check className="size-3" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="size-3" aria-hidden="true" />
                  Copy hash
                </>
              )}
            </Button>
          </div>
          <div className="font-data text-[12px] leading-4 text-[var(--ink)] break-all rounded-[var(--radius-s)] border border-[var(--hairline)] bg-[var(--surface)] p-2">
            {doc.sha256}
          </div>
        </div>

        {manifestItem ? (
          <div className="space-y-1 pt-1 border-t border-[var(--hairline)]">
            <div className="text-[12px] font-medium text-[var(--ink)]">
              How to preserve original (Section 63 BSA)
            </div>
            <p className="text-[13px] leading-5 text-[var(--ink-muted)]">
              {manifestItem.howToExport}
            </p>
          </div>
        ) : null}
      </div>

      <section className="space-y-3">
        <h3 className="text-[14px] font-semibold text-[var(--ink)]">
          Extracted events ({docEvents.length})
        </h3>
        {docEvents.length === 0 ? (
          <p className="text-[13px] text-[var(--ink-muted)]">
            No events were extracted from this document.
          </p>
        ) : (
          <div className="space-y-3">
            {docEvents.map((ev) => (
              <div
                key={ev.id}
                className="rounded-[var(--radius-m)] border border-[var(--hairline)] bg-[var(--surface)] p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-[var(--ink)]">
                    {formatEventKind(ev.kind)}
                  </span>
                  <div className="flex items-center gap-2 font-data text-[12px] text-[var(--ink-muted)]">
                    {ev.date ? <span>{formatDate(ev.date)}</span> : null}
                    {ev.amount ? (
                      <span className="font-semibold text-[var(--ink)]">
                        {formatINR(ev.amount)}
                      </span>
                    ) : null}
                  </div>
                </div>

                {Object.entries(ev.fields).length > 0 ? (
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-[12px]">
                    {Object.entries(ev.fields).map(([k, v]) => (
                      <div key={k} className="truncate">
                        <dt className="inline text-[var(--ink-faint)]">{k}: </dt>
                        <dd className="inline text-[var(--ink)]">{v}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}

                <ExcerptQuote source={ev.source} documents={caseResult.documents} />
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function getDrawerTitle(target: TraceableTarget, caseResult: CaseResult): string {
  switch (target.kind) {
    case "summary-eligibility":
      return "Eligibility gate";
    case "summary-principal":
      return "Principal outstanding";
    case "summary-interest":
      return "Section 16 interest to date";
    case "summary-recoverable":
      return "Total recoverable claim";
    case "summary-evidence":
      return "Evidence completeness";
    case "invoice-interest":
      return `${target.invoiceNo} — Section 16 interest`;
    case "invoice-outstanding":
      return `${target.invoiceNo} — Principal outstanding`;
    case "invoice-gross":
      return `${target.invoiceNo} — Invoice gross value`;
    case "invoice-total":
      return `${target.invoiceNo} — Total claim`;
    case "invoice-status":
      return `${target.invoiceNo} — Payment and TDS reconciliation`;
    case "invoice-due-date":
      return `${target.invoiceNo} — Due date`;
    case "invoice-acceptance-date":
      return `${target.invoiceNo} — Acceptance date`;
    case "invoice-delivery-date":
      return `${target.invoiceNo} — Delivery date`;
    case "invoice-date":
      return `${target.invoiceNo} — Invoice date`;
    case "chain-step": {
      const names = {
        order: "Order proof",
        invoice: "Invoice proof",
        delivery: "Delivery proof",
        acceptance: "Acceptance basis",
        payment: "Payment status",
      };
      return `${target.invoiceNo} — ${names[target.step]}`;
    }
    case "check":
      return target.invoiceNo ? `${target.invoiceNo} — Legal check` : "Eligibility check";
    case "document": {
      const doc = caseResult.documents.find((d) => d.id === target.docId);
      return doc ? doc.filename : target.docId;
    }
    case "plan-claim":
      return `Owed if paid on ${formatDate(target.payDate)}`;
    case "plan-tax":
      return `Buyer's extra tax if paid on ${formatDate(target.payDate)}`;
  }
}

function DrawerBody({ target, caseResult }: { target: TraceableTarget; caseResult: CaseResult }) {
  const { openDrawer } = useCase();

  if (target.kind === "document") {
    return <DocumentModeView docId={target.docId} caseResult={caseResult} />;
  }

  if (target.kind === "plan-claim" || target.kind === "plan-tax") {
    return <PlanProvenance target={target} caseResult={caseResult} />;
  }

  if (target.kind === "summary-eligibility") {
    return (
      <div className="space-y-5">
        <div className="space-y-1">
          <div className="text-[12px] text-[var(--ink-faint)]">Supplier</div>
          <div className="text-[16px] font-semibold text-[var(--ink)]">
            {caseResult.supplier.name}
          </div>
          <div className="font-data text-[13px] text-[var(--ink-muted)]">
            {caseResult.supplier.udyamNo} · {caseResult.supplier.classification} · Registered{" "}
            {formatDate(caseResult.supplier.udyamDate)}
          </div>
        </div>

        <section className="space-y-2.5">
          <h3 className="text-[14px] font-semibold text-[var(--ink)]">
            Chapter V checks ({caseResult.eligibility.length})
          </h3>
          <div className="space-y-2.5">
            {caseResult.eligibility.map((chk) => (
              <div
                key={chk.id}
                className="rounded-[var(--radius-m)] border border-[var(--hairline)] p-3 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[14px] font-medium text-[var(--ink)]">{chk.label}</span>
                  <CheckBadge result={chk.result} />
                </div>
                <p className="text-[13px] leading-5 text-[var(--ink-muted)]">{chk.detail}</p>
                <p className="text-[12px] leading-4 text-[var(--ink-faint)]">{chk.citation}</p>
                {chk.sources.map((src, i) => (
                  <ExcerptQuote key={i} source={src} documents={caseResult.documents} />
                ))}
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  if (
    target.kind === "summary-principal" ||
    target.kind === "summary-interest" ||
    target.kind === "summary-recoverable"
  ) {
    const headline =
      target.kind === "summary-principal"
        ? formatINR(caseResult.totals.principal)
        : target.kind === "summary-interest"
          ? formatINR(caseResult.totals.interest)
          : formatINR(caseResult.totals.recoverable);

    const allSources = caseResult.invoices.flatMap((inv) =>
      inv.chain.flatMap((step) => step.sources)
    );

    return (
      <div className="space-y-5">
        <div>
          <div className="font-data text-[28px] leading-9 font-semibold text-[var(--ink)]">
            {headline}
          </div>
          {target.kind === "summary-interest" ? (
            <p className="text-[13px] text-[var(--ink-muted)] mt-1">
              Accrued through {formatDate(caseResult.asOf)} at current 3× RBI Bank Rate of{" "}
              <span className="font-data">{caseResult.totals.currentAnnualRate}%</span> p.a.
            </p>
          ) : null}
          {target.kind === "summary-recoverable" ? (
            <p className="text-[13px] text-[var(--ink-muted)] mt-1">
              Principal{" "}
              <span className="font-data text-[var(--ink)]">
                {formatINR(caseResult.totals.principal)}
              </span>{" "}
              + Section 16 interest{" "}
              <span className="font-data text-[var(--ink)]">
                {formatINR(caseResult.totals.interest)}
              </span>
            </p>
          ) : null}
        </div>

        <section className="space-y-2">
          <h3 className="text-[14px] font-semibold text-[var(--ink)]">Invoice breakdown</h3>
          <div className="rounded-[var(--radius-m)] border border-[var(--hairline)] overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-[var(--canvas)] hover:bg-[var(--canvas)]">
                  <TableHead className="text-[12px] h-8 px-2.5">Invoice</TableHead>
                  <TableHead className="text-[12px] h-8 px-2 text-right">Principal</TableHead>
                  <TableHead className="text-[12px] h-8 px-2 text-right">Interest</TableHead>
                  <TableHead className="text-[12px] h-8 px-2.5 text-right">Claim</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {caseResult.invoices.map((inv) => {
                  const claim = getOdrClaim(caseResult, inv);
                  return (
                    <TableRow key={inv.invoiceNo} className="hover:bg-[var(--row-hover)]">
                      <TableCell className="px-2.5 py-2 font-data text-[12px]">
                        <button
                          type="button"
                          onClick={(e) =>
                            openDrawer(
                              {
                                kind:
                                  target.kind === "summary-interest"
                                    ? "invoice-interest"
                                    : target.kind === "summary-principal"
                                      ? "invoice-outstanding"
                                      : "invoice-total",
                                invoiceNo: inv.invoiceNo,
                              },
                              e.currentTarget
                            )
                          }
                          className="text-[var(--authority)] hover:underline cursor-pointer"
                        >
                          {inv.invoiceNo}
                        </button>
                      </TableCell>
                      <TableCell className="px-2 py-2 font-data text-[12px] text-right">
                        {formatINR(inv.outstanding)}
                      </TableCell>
                      <TableCell className="px-2 py-2 font-data text-[12px] text-right">
                        {formatINR(inv.interest)}
                      </TableCell>
                      <TableCell className="px-2.5 py-2 font-data text-[12px] font-medium text-right">
                        {claim ?? `${formatINR(inv.outstanding)} + ${formatINR(inv.interest)}`}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </section>

        <SourcesSection sources={allSources.slice(0, 6)} caseResult={caseResult} />
      </div>
    );
  }

  if (target.kind === "summary-evidence") {
    return (
      <div className="space-y-5">
        <div>
          <div className="font-data text-[28px] leading-9 font-semibold text-[var(--ink)]">
            {caseResult.totals.evidenceCompleteness}%
          </div>
          <p className="text-[13px] leading-5 text-[var(--ink-muted)] mt-1">
            Proportion of proven proof-chain links across all {caseResult.invoices.length} invoices
            (5 links per invoice: order, invoice, delivery, acceptance, payment). Secondary chat or
            screenshot links do not count as proven.
          </p>
        </div>

        <section className="space-y-2">
          <h3 className="text-[14px] font-semibold text-[var(--ink)]">Per-invoice chain</h3>
          <div className="space-y-2">
            {caseResult.invoices.map((inv) => (
              <div
                key={inv.invoiceNo}
                className="rounded-[var(--radius-m)] border border-[var(--hairline)] p-2.5 flex items-center justify-between gap-2"
              >
                <span className="font-data text-[13px] font-medium text-[var(--ink)]">
                  {inv.invoiceNo}
                </span>
                <div className="flex items-center gap-1.5">
                  {inv.chain.map((step) => (
                    <button
                      key={step.step}
                      type="button"
                      onClick={(e) =>
                        openDrawer(
                          { kind: "chain-step", invoiceNo: inv.invoiceNo, step: step.step },
                          e.currentTarget
                        )
                      }
                      title={`${step.step}: ${step.status}`}
                      className={`px-1.5 py-0.5 rounded-[var(--radius-s)] text-[12px] font-medium cursor-pointer border ${
                        step.status === "proven"
                          ? "bg-[var(--cleared-tint)] text-[var(--cleared)] border-transparent"
                          : step.status === "weak"
                            ? "bg-[var(--attention-tint)] text-[var(--attention)] border-transparent"
                            : "bg-[var(--overdue-tint)] text-[var(--overdue)] border-transparent"
                      }`}
                    >
                      {step.step}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {caseResult.missing.length > 0 ? (
          <section className="space-y-2">
            <h3 className="text-[14px] font-semibold text-[var(--ink)]">
              Missing or weak proof ({caseResult.missing.length})
            </h3>
            {caseResult.missing.map((m) => (
              <div
                key={m.id}
                className="rounded-[var(--radius-m)] border border-[var(--hairline)] bg-[var(--canvas)] p-3 space-y-1 text-[13px]"
              >
                <div className="flex items-center justify-between">
                  <span className="font-data font-medium text-[var(--ink)]">{m.invoiceNo}</span>
                  <span
                    className={`text-[12px] font-medium ${
                      m.severity === "critical" ? "text-[var(--overdue)]" : "text-[var(--attention)]"
                    }`}
                  >
                    {m.severity === "critical" ? "Critical gap" : "Attention"}
                  </span>
                </div>
                <div className="font-medium text-[var(--ink)]">{m.missing}</div>
                <p className="text-[var(--ink-muted)]">{m.remediation}</p>
              </div>
            ))}
          </section>
        ) : null}
      </div>
    );
  }

  if (target.kind === "check") {
    const chk =
      caseResult.eligibility.find((c) => c.id === target.checkId) ??
      caseResult.invoices
        .find((i) => i.invoiceNo === target.invoiceNo)
        ?.checks.find((c) => c.id === target.checkId);
    if (!chk) return null;
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[15px] font-semibold text-[var(--ink)]">{chk.label}</span>
          <CheckBadge result={chk.result} />
        </div>
        <p className="text-[14px] leading-5 text-[var(--ink)]">{chk.detail}</p>
        <div className="rounded-[var(--radius-m)] border border-[var(--hairline)] bg-[var(--canvas)] p-3 text-[13px] text-[var(--ink-muted)]">
          Citation: {chk.citation}
        </div>
        <SourcesSection sources={chk.sources} caseResult={caseResult} />
      </div>
    );
  }

  // Remaining targets are invoice-scoped
  const inv = caseResult.invoices.find((i) => i.invoiceNo === target.invoiceNo);
  if (!inv) {
    return <p className="text-[14px] text-[var(--ink-muted)]">Invoice not found.</p>;
  }

  const allInvSources = inv.chain.flatMap((c) => c.sources);

  if (target.kind === "chain-step") {
    const step = inv.chain.find((c) => c.step === target.step);
    if (!step) return null;
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="font-data text-[16px] font-semibold text-[var(--ink)]">
            {step.date ? formatDate(step.date) : "No date"}
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-[var(--radius-s)] px-2 py-0.5 text-[12px] font-medium ${
              step.status === "proven"
                ? "bg-[var(--cleared-tint)] text-[var(--cleared)]"
                : step.status === "weak"
                  ? "bg-[var(--attention-tint)] text-[var(--attention)]"
                  : "bg-[var(--overdue-tint)] text-[var(--overdue)]"
            }`}
          >
            {step.status === "proven"
              ? "Proven"
              : step.status === "weak"
                ? "Weak proof"
                : step.status === "missing"
                  ? "Missing"
                  : "Not applicable"}
          </span>
        </div>
        <p className="text-[14px] leading-5 text-[var(--ink)]">{step.label}</p>
        <SourcesSection sources={step.sources} caseResult={caseResult} />
      </div>
    );
  }

  if (
    target.kind === "invoice-due-date" ||
    target.kind === "invoice-acceptance-date" ||
    target.kind === "invoice-delivery-date" ||
    target.kind === "invoice-date"
  ) {
    const dateValue =
      target.kind === "invoice-due-date"
        ? inv.dueDate
        : target.kind === "invoice-acceptance-date"
          ? inv.acceptanceDate
          : target.kind === "invoice-delivery-date"
            ? inv.deliveryDate
            : inv.invoiceDate;

    const stepFilter =
      target.kind === "invoice-due-date"
        ? ["order", "delivery", "acceptance"]
        : target.kind === "invoice-acceptance-date"
          ? ["delivery", "acceptance"]
          : target.kind === "invoice-delivery-date"
            ? ["delivery"]
            : ["invoice"];

    const relevantSources = inv.chain
      .filter((s) => stepFilter.includes(s.step))
      .flatMap((s) => s.sources);

    return (
      <div className="space-y-5">
        <div className="font-data text-[28px] leading-9 font-semibold text-[var(--ink)]">
          {formatDate(dateValue)}
        </div>
        <DateRuleSummary inv={inv} />
        <dl className="grid grid-cols-2 gap-3 rounded-[var(--radius-m)] border border-[var(--hairline)] p-3 text-[13px]">
          <div>
            <dt className="text-[12px] text-[var(--ink-faint)]">Invoice date</dt>
            <dd className="font-data font-medium text-[var(--ink)]">
              {formatDate(inv.invoiceDate)}
            </dd>
          </div>
          <div>
            <dt className="text-[12px] text-[var(--ink-faint)]">Delivery date</dt>
            <dd className="font-data font-medium text-[var(--ink)]">
              {formatDate(inv.deliveryDate)}
            </dd>
          </div>
          <div>
            <dt className="text-[12px] text-[var(--ink-faint)]">Acceptance date</dt>
            <dd className="font-data font-medium text-[var(--ink)]">
              {formatDate(inv.acceptanceDate)}
            </dd>
          </div>
          <div>
            <dt className="text-[12px] text-[var(--ink-faint)]">Due date ({inv.appliedDays}d)</dt>
            <dd className="font-data font-medium text-[var(--ink)]">{formatDate(inv.dueDate)}</dd>
          </div>
        </dl>
        <SourcesSection sources={relevantSources} caseResult={caseResult} />
      </div>
    );
  }

  if (target.kind === "invoice-interest") {
    return (
      <div className="space-y-5">
        <div>
          <div className="font-data text-[28px] leading-9 font-semibold text-[var(--ink)]">
            {formatINR(inv.interest)}
          </div>
          <p className="text-[13px] text-[var(--ink-muted)] mt-1">
            Principal balance{" "}
            <span className="font-data text-[var(--ink)]">{formatINR(inv.outstanding)}</span> · Due{" "}
            <span className="font-data text-[var(--ink)]">{formatDate(inv.dueDate)}</span> ·{" "}
            <span className="font-data text-[var(--ink)]">{inv.overdueDays}</span> days overdue
          </p>
        </div>

        <InterestCalculationSection inv={inv} />
        <SourcesSection sources={allInvSources} caseResult={caseResult} />
      </div>
    );
  }

  // invoice-outstanding, invoice-gross, invoice-total, invoice-status
  const headline =
    target.kind === "invoice-gross"
      ? formatINR(inv.gross)
      : target.kind === "invoice-total"
        ? (getOdrClaim(caseResult, inv) ??
          `${formatINR(inv.outstanding)} + ${formatINR(inv.interest)}`)
        : formatINR(inv.outstanding);

  const paymentSources = inv.chain
    .filter((s) => s.step === "invoice" || s.step === "payment")
    .flatMap((s) => s.sources);

  return (
    <div className="space-y-5">
      <div>
        <div className="font-data text-[28px] leading-9 font-semibold text-[var(--ink)]">
          {headline}
        </div>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-[var(--ink-muted)]">
          <span>
            Invoice gross: <span className="font-data text-[var(--ink)]">{formatINR(inv.gross)}</span>
          </span>
          <span>
            Taxable value: <span className="font-data text-[var(--ink)]">{formatINR(inv.taxable)}</span>
          </span>
          {target.kind === "invoice-total" ? (
            <span>
              Section 16 interest:{" "}
              <span className="font-data text-[var(--ink)]">{formatINR(inv.interest)}</span>
            </span>
          ) : null}
        </div>
      </div>

      <section className="space-y-2.5">
        <h3 className="text-[14px] font-semibold text-[var(--ink)]">Payment & TDS reconciliation</h3>
        {inv.payments.length === 0 ? (
          <div className="rounded-[var(--radius-m)] border border-[var(--hairline)] bg-[var(--canvas)] p-3 text-[13px] text-[var(--ink-muted)]">
            No bank credit matched for this invoice through {formatDate(caseResult.asOf)}.
          </div>
        ) : (
          <div className="space-y-2.5">
            {inv.payments.map((pmt) => (
              <div
                key={pmt.eventId}
                className="rounded-[var(--radius-m)] border border-[var(--hairline)] p-3 space-y-2 text-[13px]"
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium text-[var(--ink)]">
                    Credited on <span className="font-data">{formatDate(pmt.date)}</span>
                  </span>
                  <span className="font-data font-semibold text-[var(--ink)]">
                    {formatINR(pmt.credited)}
                  </span>
                </div>

                {pmt.verdict === "net_of_tds" && pmt.tds ? (
                  <div className="rounded-[var(--radius-s)] bg-[var(--cleared-tint)] p-2.5 space-y-1 text-[var(--cleared)]">
                    <div className="flex items-center gap-1.5 font-medium">
                      <Info className="size-3.5 shrink-0" aria-hidden="true" />
                      Cleared net of {pmt.tds.rate}% TDS ({pmt.tds.section})
                    </div>
                    <p className="text-[12px] text-[var(--ink)] leading-4">
                      TDS of <span className="font-data">{formatINR(pmt.tds.amount)}</span> computed
                      on taxable value <span className="font-data">{formatINR(pmt.tds.base)}</span>{" "}
                      (excluding GST shown separately per CBDT Circular 23/2017). Verify credit in
                      Form 26AS / AIS; confirm section treatment with your CA.
                    </p>
                  </div>
                ) : null}

                {pmt.verdict === "partial" ? (
                  <div className="rounded-[var(--radius-s)] bg-[var(--attention-tint)] p-2.5 space-y-1 text-[var(--attention)]">
                    <div className="font-medium">
                      Partial payment — {formatINR(inv.outstanding)} still outstanding
                    </div>
                    <p className="text-[12px] text-[var(--ink)] leading-4">
                      Shortfall exceeds statutory TDS rates (0.1%, 1%, 2%, 10%), so it is treated as
                      part-payment. Any payment after due date reduces principal from its credit date
                      onward.
                    </p>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>

      {target.kind === "invoice-total" && inv.interestSegments.length > 0 ? (
        <InterestCalculationSection inv={inv} />
      ) : null}

      <SourcesSection
        sources={paymentSources.length > 0 ? paymentSources : allInvSources}
        caseResult={caseResult}
      />
    </div>
  );
}

export function ProvenanceDrawer() {
  const { caseResult, drawerTarget, closeDrawer, returnFocusToTrigger } = useCase();

  if (!caseResult) return null;

  const title = drawerTarget ? getDrawerTitle(drawerTarget, caseResult) : "Provenance";

  return (
    <Sheet
      open={drawerTarget !== null}
      onOpenChange={(open) => {
        if (!open) closeDrawer();
      }}
    >
      <SheetContent
        side="right"
        aria-labelledby="provenance-drawer-title"
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          returnFocusToTrigger();
        }}
        className="w-full data-[side=right]:sm:max-w-full data-[side=right]:lg:w-[420px] data-[side=right]:lg:max-w-[420px] max-md:inset-x-0 max-md:bottom-0 max-md:top-auto max-md:h-[85vh] max-md:w-full max-md:max-w-full max-md:rounded-t-[var(--radius-m)] max-md:border-t max-md:border-l-0 bg-[var(--surface)] border-l border-[var(--hairline)] p-0 flex flex-col gap-0 shadow-[0_8px_24px_rgb(15_23_42/0.12)]"
      >
        <SheetHeader className="px-5 py-4 border-b border-[var(--hairline)] pr-12 shrink-0">
          <SheetTitle
            id="provenance-drawer-title"
            className="text-[16px] leading-6 font-semibold text-[var(--ink)] flex items-center gap-2 break-words"
          >
            {drawerTarget?.kind === "document" ? (
              <FileText className="size-4 shrink-0 text-[var(--authority)]" aria-hidden="true" />
            ) : null}
            <span>{title}</span>
          </SheetTitle>
          <SheetDescription className="sr-only">
            Forensic provenance details, calculation breakdown, and source document excerpts.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {drawerTarget ? <DrawerBody target={drawerTarget} caseResult={caseResult} /> : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}
