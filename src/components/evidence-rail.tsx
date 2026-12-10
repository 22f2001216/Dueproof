"use client";

import * as React from "react";
import type { ChainStep, IsoDate, ReconciliationResult } from "@/contracts";
import { useCase } from "@/components/case-provider";
import { Traceable } from "@/components/traceable";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatDate, formatINR, formatShortDate } from "@/lib/format";

function isoToEpochMs(iso: IsoDate): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function getRateColor(annualRate: string): string {
  const numeric = Number(annualRate);
  if (numeric >= 18) return "var(--rate-3)";
  if (numeric >= 17) return "var(--rate-2)";
  return "var(--rate-1)";
}

const STEP_SHORT_LABEL: Record<ChainStep["step"], string> = {
  order: "Order",
  invoice: "Invoice",
  delivery: "Delivery",
  acceptance: "Accept",
  payment: "Paid",
};

interface RailSentenceProps {
  invoice: ReconciliationResult;
}

export function RailSentence({ invoice }: RailSentenceProps) {
  const deliveryStep = invoice.chain.find((s) => s.step === "delivery");
  const deliveryProof = deliveryStep?.label ? ` (${deliveryStep.label})` : "";

  const deliveryPart = invoice.deliveryDate
    ? `Delivered ${formatDate(invoice.deliveryDate)}${deliveryProof}.`
    : "Delivery date not proven.";

  const acceptancePart =
    invoice.acceptanceBasis === "deemed_no_objection" && invoice.acceptanceDate
      ? `No objection within 15 days, so accepted ${formatDate(invoice.acceptanceDate)}.`
      : invoice.acceptanceBasis === "written" && invoice.acceptanceDate
        ? `Written acceptance ${formatDate(invoice.acceptanceDate)}.`
        : invoice.acceptanceBasis === "disputed"
          ? "Written objection recorded; invoice is disputed."
          : "Acceptance basis unverified.";

  const duePart = invoice.dueDate ? `Due ${formatDate(invoice.dueDate)}.` : "";

  let statusPart = "";
  if (invoice.status === "cleared_net_of_tds" && invoice.payments[0]) {
    const p = invoice.payments[0];
    statusPart = `Paid ${formatDate(p.date)} net of ${p.tds?.rate ?? "2"}% TDS.`;
  } else if (invoice.status === "cleared" && invoice.payments[0]) {
    statusPart = `Paid in full on ${formatDate(invoice.payments[0].date)}.`;
  } else if (invoice.status === "partial" && invoice.payments[0]) {
    statusPart = `Part-paid ${formatINR(invoice.payments[0].credited)} on ${formatDate(
      invoice.payments[0].date
    )}; ${formatINR(invoice.outstanding)} overdue for ${invoice.overdueDays} days.`;
  } else if (invoice.status === "disputed") {
    statusPart = `Disputed; ${formatINR(invoice.outstanding)} claimed.`;
  } else {
    statusPart = `Unpaid for ${invoice.overdueDays} days.`;
  }

  return (
    <p className="text-[13px] leading-5 text-[var(--ink-muted)]">
      {[deliveryPart, acceptancePart, duePart, statusPart].filter(Boolean).join(" ")}
    </p>
  );
}

interface EvidenceRailProps {
  invoice: ReconciliationResult;
  asOf: IsoDate;
}

export function EvidenceRail({ invoice, asOf }: EvidenceRailProps) {
  const { openDrawer } = useCase();
  // Collect all dated points to establish the visual day-scaled X axis
  const datedPoints: number[] = [isoToEpochMs(invoice.invoiceDate), isoToEpochMs(asOf)];
  for (const step of invoice.chain) {
    if (step.date) datedPoints.push(isoToEpochMs(step.date));
  }
  if (invoice.dueDate) datedPoints.push(isoToEpochMs(invoice.dueDate));
  for (const p of invoice.payments) datedPoints.push(isoToEpochMs(p.date));

  const minMs = Math.min(...datedPoints);
  const maxMs = Math.max(...datedPoints);
  const spanMs = Math.max(maxMs - minMs, 86_400_000); // at least 1 day span

  const toPct = (iso: IsoDate): number => {
    const raw = (isoToEpochMs(iso) - minMs) / spanMs;
    // Pad 4% on each side so edge knots & labels never clip
    return 4 + raw * 92;
  };

  const orderStep = invoice.chain.find((s) => s.step === "order");
  const invoiceStep = invoice.chain.find((s) => s.step === "invoice");
  const deliveryStep = invoice.chain.find((s) => s.step === "delivery");
  const acceptanceStep = invoice.chain.find((s) => s.step === "acceptance");

  const startPct = toPct(orderStep?.date ?? invoice.invoiceDate);
  const todayPct = toPct(asOf);
  const accPct = invoice.acceptanceDate ? toPct(invoice.acceptanceDate) : null;
  const duePct = invoice.dueDate ? toPct(invoice.dueDate) : null;

  const hasOverdueStretch = invoice.overdueDays > 0 && duePct !== null && todayPct > duePct;

  const bracketLabel = invoice.writtenAgreement
    ? invoice.agreedDays && invoice.agreedDays > invoice.appliedDays
      ? `${invoice.appliedDays} days (agreed ${invoice.agreedDays}, capped by s.15)`
      : `${invoice.appliedDays} days (written agreement)`
    : `${invoice.appliedDays} days (no written agreement)`;

  const uniqueRates = Array.from(
    new Set(invoice.interestSegments.map((s) => s.annualRate))
  );

  // Build non-overlapping knot entries
  const knots: Array<{
    id: string;
    label: string;
    date: IsoDate;
    pct: number;
    status: ChainStep["status"] | "due";
    row: "top" | "bottom";
    target: React.ComponentProps<typeof Traceable>["target"];
  }> = [];

  if (orderStep?.date) {
    knots.push({
      id: "order",
      label: STEP_SHORT_LABEL.order,
      date: orderStep.date,
      pct: toPct(orderStep.date),
      status: orderStep.status,
      row: "bottom",
      target: { kind: "chain-step", invoiceNo: invoice.invoiceNo, step: "order" },
    });
  }
  if (invoiceStep?.date) {
    knots.push({
      id: "invoice",
      label: STEP_SHORT_LABEL.invoice,
      date: invoiceStep.date,
      pct: toPct(invoiceStep.date),
      status: invoiceStep.status,
      row: "bottom",
      target: { kind: "chain-step", invoiceNo: invoice.invoiceNo, step: "invoice" },
    });
  }
  if (deliveryStep?.date) {
    // If acceptance is on the same day, put delivery slightly left (-0.6%) and acceptance slightly right (+0.6%)
    const sameDayAcc = acceptanceStep?.date === deliveryStep.date;
    knots.push({
      id: "delivery",
      label: STEP_SHORT_LABEL.delivery,
      date: deliveryStep.date,
      pct: toPct(deliveryStep.date) - (sameDayAcc ? 0.6 : 0),
      status: deliveryStep.status,
      row: "bottom",
      target: { kind: "chain-step", invoiceNo: invoice.invoiceNo, step: "delivery" },
    });
  }
  if (acceptanceStep?.date) {
    const sameDayDel = deliveryStep?.date === acceptanceStep.date;
    knots.push({
      id: "acceptance",
      label: STEP_SHORT_LABEL.acceptance,
      date: acceptanceStep.date,
      pct: toPct(acceptanceStep.date) + (sameDayDel ? 0.6 : 0),
      status: acceptanceStep.status,
      row: sameDayDel ? "top" : "bottom",
      target: { kind: "chain-step", invoiceNo: invoice.invoiceNo, step: "acceptance" },
    });
  }
  if (invoice.dueDate) {
    knots.push({
      id: "due",
      label: "Due",
      date: invoice.dueDate,
      pct: toPct(invoice.dueDate),
      status: "due",
      row: "bottom",
      target: { kind: "invoice-due-date", invoiceNo: invoice.invoiceNo },
    });
  }

  return (
    <div className="bg-[var(--canvas)] px-4 sm:px-6 py-4 space-y-3 border-t border-[var(--hairline)]">
      {/* Visual day-scaled rail */}
      <div className="relative h-[108px] select-none min-w-[540px] overflow-x-auto">
        <div className="relative h-full w-full">
          {/* Credit window bracket above the line (acceptance -> due) */}
          {accPct !== null && duePct !== null && duePct > accPct ? (
            <div
              className="absolute top-1.5 flex flex-col items-center"
              style={{
                left: `${accPct}%`,
                width: `${duePct - accPct}%`,
              }}
            >
              <span className="text-[11px] leading-4 text-[var(--ink-muted)] whitespace-nowrap px-1 bg-[var(--canvas)]">
                {bracketLabel}
              </span>
              <div className="w-full h-2 border-t border-l border-r border-[var(--hairline-strong)] mt-0.5" />
            </div>
          ) : null}

          {/* Base quiet hairline from order to today (or up to due date) */}
          <div
            className="absolute top-[52px] h-[2px] bg-[var(--hairline-strong)]"
            style={{
              left: `${startPct}%`,
              width: `${Math.max(0, (hasOverdueStretch && duePct !== null ? duePct : todayPct) - startPct)}%`,
            }}
          />

          {/* Gap indicator if delivery proof is missing */}
          {deliveryStep?.status === "missing" && invoiceStep?.date ? (
            <div
              className="absolute top-[51px] h-[4px] border-b-2 border-dashed border-[var(--overdue)] bg-[var(--canvas)]"
              style={{
                left: `${toPct(invoiceStep.date) + 2}%`,
                width: "6%",
              }}
            />
          ) : null}

          {/* Overdue crimson line from due date to today */}
          {hasOverdueStretch && duePct !== null ? (
            <div
              className="absolute top-[51px] h-[3px] bg-[var(--overdue)]"
              style={{
                left: `${duePct}%`,
                width: `${Math.max(0, todayPct - duePct)}%`,
              }}
            />
          ) : null}

          {/* Rate-coloured Section 16 interest band directly beneath overdue line */}
          {hasOverdueStretch && invoice.interestSegments.length > 0 ? (
            <div
              className="absolute top-[57px] h-[6px] flex overflow-hidden rounded-[1px]"
              style={{
                left: `${duePct!}%`,
                width: `${Math.max(0, todayPct - duePct!)}%`,
              }}
            >
              {invoice.interestSegments.map((seg) => {
                const segStart = toPct(seg.from);
                const segEnd = toPct(seg.to);
                const totalBand = Math.max(todayPct - duePct!, 0.01);
                const widthPct = Math.max(((segEnd - segStart) / totalBand) * 100, 1.5);
                return (
                  <Tooltip key={`${seg.from}-${seg.to}`}>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDrawer(
                            { kind: "invoice-interest", invoiceNo: invoice.invoiceNo },
                            e.currentTarget
                          );
                        }}
                        style={{
                          width: `${widthPct}%`,
                          backgroundColor: getRateColor(seg.annualRate),
                        }}
                        aria-label={`Interest ${formatDate(seg.from)} to ${formatDate(seg.to)} at ${seg.annualRate}%: ${formatINR(seg.interest)}`}
                        className="h-full cursor-pointer hover:opacity-85 transition-opacity border-r border-white/40 last:border-r-0"
                      />
                    </TooltipTrigger>
                    <TooltipContent className="bg-[var(--surface)] text-[var(--ink)] border border-[var(--hairline-strong)] shadow-sm px-2.5 py-1.5 text-[12px]">
                      <div className="font-data">
                        {formatDate(seg.from)} – {formatDate(seg.to)} ({seg.days}d)
                      </div>
                      <div className="font-data font-semibold">
                        {seg.annualRate}% p.a. → {formatINR(seg.interest)}
                      </div>
                    </TooltipContent>
                  </Tooltip>
                );
              })}
            </div>
          ) : null}

          {/* Knots on the line */}
          {knots.map((k) => {
            const dotClass =
              k.status === "proven"
                ? "bg-[var(--ink)] border-[var(--ink)]"
                : k.status === "weak"
                  ? "bg-[var(--surface)] border-2 border-[var(--attention)]"
                  : k.status === "missing"
                    ? "bg-[var(--surface)] border-2 border-[var(--overdue)]"
                    : "bg-[var(--overdue)] border-[var(--overdue)]";

            return (
              <div
                key={k.id}
                className="absolute -translate-x-1/2"
                style={{ left: `${k.pct}%`, top: "45px" }}
              >
                <Traceable
                  target={k.target}
                  aria-label={`${k.label} on ${formatDate(k.date)}`}
                  className="flex flex-col items-center p-0.5 hover:bg-transparent"
                >
                  <span className={`size-3 rounded-full border block ${dotClass}`} />
                </Traceable>

                <div
                  className={`absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-center pointer-events-none ${
                    k.row === "top" ? "bottom-6" : "top-6"
                  }`}
                >
                  <div className="text-[11px] leading-3.5 font-medium text-[var(--ink)]">
                    {k.label}
                  </div>
                  <div className="font-data text-[10px] leading-3 text-[var(--ink-faint)]">
                    {formatShortDate(k.date)}
                  </div>
                </div>
              </div>
            );
          })}

          {/* Payment green ticks */}
          {invoice.payments.map((pmt) => {
            const pPct = toPct(pmt.date);
            const pLabel = pmt.tds
              ? `${formatINR(pmt.credited)} + ${formatINR(pmt.tds.amount)} TDS`
              : `${formatINR(pmt.credited)}`;
            return (
              <div
                key={pmt.eventId}
                className="absolute -translate-x-1/2"
                style={{ left: `${pPct}%`, top: "38px" }}
              >
                <Traceable
                  target={{ kind: "invoice-status", invoiceNo: invoice.invoiceNo }}
                  aria-label={`Payment ${pLabel} on ${formatDate(pmt.date)}`}
                  className="flex flex-col items-center p-0.5 hover:bg-transparent"
                >
                  <span className="h-6 w-[3px] rounded-full bg-[var(--cleared)] block" />
                </Traceable>
                <div className="absolute left-1/2 -translate-x-1/2 -top-7 whitespace-nowrap rounded-[var(--radius-s)] bg-[var(--cleared-tint)] px-1.5 py-0.5 text-[11px] font-data font-medium text-[var(--cleared)] pointer-events-none">
                  {pLabel}
                </div>
              </div>
            );
          })}

          {/* As-of Today marker at right edge */}
          <div
            className="absolute -translate-x-1/2"
            style={{ left: `${todayPct}%`, top: "45px" }}
          >
            <span
              className={`size-2.5 rotate-45 block border ${
                hasOverdueStretch
                  ? "bg-[var(--overdue)] border-[var(--overdue)]"
                  : "bg-[var(--ink-muted)] border-[var(--ink-muted)]"
              }`}
              aria-hidden="true"
            />
            <div className="absolute right-0 top-5 whitespace-nowrap text-right pointer-events-none">
              <div className="text-[11px] leading-3.5 font-medium text-[var(--ink)]">Today</div>
              <div className="font-data text-[10px] leading-3 text-[var(--ink-faint)]">
                {formatShortDate(asOf)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom meta row: plain sentence + rate legend */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
        <RailSentence invoice={invoice} />

        {uniqueRates.length > 0 ? (
          <Traceable
            target={{ kind: "invoice-interest", invoiceNo: invoice.invoiceNo }}
            className="inline-flex items-center gap-2.5 shrink-0 px-1.5 py-0.5 text-[11px] text-[var(--ink-muted)]"
          >
            <span>Rates:</span>
            {uniqueRates.map((rate) => (
              <span key={rate} className="inline-flex items-center gap-1 font-data">
                <span
                  className="size-2 rounded-[1px] inline-block"
                  style={{ backgroundColor: getRateColor(rate) }}
                  aria-hidden="true"
                />
                {rate}%
              </span>
            ))}
          </Traceable>
        ) : null}
      </div>
    </div>
  );
}
