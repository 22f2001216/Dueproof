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
    <p className="text-[13px] leading-5 text-[var(--ink-muted)] min-w-0">
      {[deliveryPart, acceptancePart, duePart, statusPart].filter(Boolean).join(" ")}
    </p>
  );
}

interface EvidenceRailProps {
  invoice: ReconciliationResult;
  asOf: IsoDate;
}

interface RailKnot {
  id: string;
  label: string;
  tooltipLabel: string;
  date: IsoDate;
  pct: number;
  status: ChainStep["status"] | "due";
  placement: "top" | "bottom" | "bottom-low" | "none";
  align: "left" | "center" | "right";
  target: React.ComponentProps<typeof Traceable>["target"];
}

export function EvidenceRail({ invoice, asOf }: EvidenceRailProps) {
  const { openDrawer } = useCase();

  const datedPoints: number[] = [isoToEpochMs(invoice.invoiceDate), isoToEpochMs(asOf)];
  for (const step of invoice.chain) {
    if (step.date) datedPoints.push(isoToEpochMs(step.date));
  }
  if (invoice.dueDate) datedPoints.push(isoToEpochMs(invoice.dueDate));
  for (const p of invoice.payments) datedPoints.push(isoToEpochMs(p.date));

  const minMs = Math.min(...datedPoints);
  const maxMs = Math.max(...datedPoints);
  const spanMs = Math.max(maxMs - minMs, 86_400_000);

  const toPct = (iso: IsoDate): number => {
    const raw = (isoToEpochMs(iso) - minMs) / spanMs;
    return 3 + raw * 93;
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

  // Build knots with collision-free label placement
  const knots: RailKnot[] = [];
  const orderPct = orderStep?.date ? toPct(orderStep.date) : null;
  const invPct = invoiceStep?.date ? toPct(invoiceStep.date) : null;
  const delPct = deliveryStep?.date ? toPct(deliveryStep.date) : null;
  const sameDayAcc =
    !!deliveryStep?.date && !!acceptanceStep?.date && deliveryStep.date === acceptanceStep.date;

  if (orderStep?.date && orderPct !== null) {
    knots.push({
      id: "order",
      label: "Order",
      tooltipLabel: `Order · ${formatDate(orderStep.date)}`,
      date: orderStep.date,
      pct: orderPct,
      status: orderStep.status,
      placement: "bottom",
      align: "left",
      target: { kind: "chain-step", invoiceNo: invoice.invoiceNo, step: "order" },
    });
  }

  if (invoiceStep?.date && invPct !== null) {
    const closeToOrder = orderPct !== null && Math.abs(invPct - orderPct) < 8;
    knots.push({
      id: "invoice",
      label: "Invoice",
      tooltipLabel: `Invoice · ${formatDate(invoiceStep.date)}`,
      date: invoiceStep.date,
      pct: invPct,
      status: invoiceStep.status,
      placement: "top",
      align: closeToOrder ? "left" : "center",
      target: { kind: "chain-step", invoiceNo: invoice.invoiceNo, step: "invoice" },
    });
  }

  if (deliveryStep?.date && delPct !== null) {
    const closeToOrder = orderPct !== null && Math.abs(delPct - orderPct) < 9;
    knots.push({
      id: "delivery",
      label: sameDayAcc ? "Deliv & Acc" : "Delivery",
      tooltipLabel: sameDayAcc
        ? `Delivered & deemed accepted · ${formatDate(deliveryStep.date)}`
        : `Delivery · ${formatDate(deliveryStep.date)}`,
      date: deliveryStep.date,
      pct: delPct - (sameDayAcc ? 0.5 : 0),
      status: deliveryStep.status,
      placement: closeToOrder ? "bottom-low" : "bottom",
      align: "center",
      target: { kind: "chain-step", invoiceNo: invoice.invoiceNo, step: "delivery" },
    });
  }

  if (acceptanceStep?.date && accPct !== null) {
    const closeToInvoice = invPct !== null && Math.abs(accPct - invPct) < 10;
    knots.push({
      id: "acceptance",
      label: "Accept",
      tooltipLabel: `Acceptance · ${formatDate(acceptanceStep.date)}`,
      date: acceptanceStep.date,
      pct: accPct + (sameDayAcc ? 0.5 : 0),
      status: acceptanceStep.status,
      // When same day as delivery, delivery renders "Deliv & Acc" so acceptance dot stays interactive without duplicate overlapping text
      placement: sameDayAcc ? "none" : closeToInvoice ? "bottom-low" : "top",
      align: "center",
      target: { kind: "chain-step", invoiceNo: invoice.invoiceNo, step: "acceptance" },
    });
  }

  if (invoice.dueDate && duePct !== null) {
    const closeToDel = delPct !== null && Math.abs(duePct - delPct) < 10;
    knots.push({
      id: "due",
      label: "Due",
      tooltipLabel: `Due date · ${formatDate(invoice.dueDate)}`,
      date: invoice.dueDate,
      pct: duePct,
      status: "due",
      placement: closeToDel ? "bottom-low" : "bottom",
      align: "center",
      target: { kind: "invoice-due-date", invoiceNo: invoice.invoiceNo },
    });
  }

  const narrowBracket = accPct !== null && duePct !== null && duePct - accPct < 22;

  return (
    <div className="bg-[var(--canvas)] px-4 sm:px-5 py-3.5 space-y-2.5 border-t border-[var(--hairline)]">
      {/* Visual day-scaled rail */}
      <div className="relative h-[138px] w-full select-none">
        {/* Credit window bracket above the line (acceptance -> due) */}
        {accPct !== null && duePct !== null && duePct > accPct ? (
          <div
            className="absolute top-0 flex flex-col"
            style={{
              left: `${accPct}%`,
              width: `${duePct - accPct}%`,
            }}
          >
            <span
              className={`text-[11px] leading-4 text-[var(--ink-muted)] whitespace-nowrap bg-[var(--canvas)] px-1 ${
                narrowBracket ? "self-start -ml-1" : "self-center"
              }`}
            >
              {bracketLabel}
            </span>
            <div className="w-full h-2 border-t border-l border-r border-[var(--hairline-strong)] mt-0.5" />
          </div>
        ) : null}

        {/* Base quiet hairline from order to due (or today) */}
        <div
          className="absolute top-[74px] h-[2px] bg-[var(--hairline-strong)]"
          style={{
            left: `${startPct}%`,
            width: `${Math.max(0, (hasOverdueStretch && duePct !== null ? duePct : todayPct) - startPct)}%`,
          }}
        />

        {/* Gap indicator if delivery proof is missing */}
        {deliveryStep?.status === "missing" && invoiceStep?.date ? (
          <div
            className="absolute top-[73px] h-[4px] border-b-2 border-dashed border-[var(--overdue)] bg-[var(--canvas)]"
            style={{
              left: `${toPct(invoiceStep.date) + 2}%`,
              width: "6%",
            }}
          />
        ) : null}

        {/* Overdue crimson line from due date to today */}
        {hasOverdueStretch && duePct !== null ? (
          <div
            className="absolute top-[73px] h-[3px] bg-[var(--overdue)]"
            style={{
              left: `${duePct}%`,
              width: `${Math.max(0, todayPct - duePct)}%`,
            }}
          />
        ) : null}

        {/* Rate-coloured Section 16 interest band directly beneath overdue line */}
        {hasOverdueStretch && invoice.interestSegments.length > 0 ? (
          <div
            className="absolute top-[79px] h-[6px] flex"
            style={{
              left: `${duePct!}%`,
              width: `${Math.max(0, todayPct - duePct!)}%`,
            }}
          >
            {invoice.interestSegments.map((seg, segIdx) => {
              const segStart = toPct(seg.from);
              const segEnd = toPct(seg.to);
              const totalBand = Math.max(todayPct - duePct!, 0.01);
              const widthPct = Math.max(((segEnd - segStart) / totalBand) * 100, 1.5);
              const isFirst = segIdx === 0;
              const isLast = segIdx === invoice.interestSegments.length - 1;
              return (
                <div
                  key={`${seg.from}-${seg.to}`}
                  style={{ width: `${widthPct}%` }}
                  className="relative h-full group/seg"
                >
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: getRateColor(seg.annualRate) }}
                    className={`block w-full h-full border-r border-white/40 group-hover/seg:opacity-85 transition-opacity ${
                      isFirst ? "rounded-l-[1px]" : ""
                    } ${isLast ? "rounded-r-[1px] border-r-0" : ""}`}
                  />
                  <Tooltip>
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
                        aria-label={`Interest ${formatDate(seg.from)} to ${formatDate(seg.to)} at ${seg.annualRate}%: ${formatINR(seg.interest)}`}
                        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 min-w-[24px] w-full min-h-[24px] h-6 bg-transparent cursor-pointer z-10 rounded-[2px] focus-visible:outline-none focus-visible:shadow-[var(--focus)]"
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
                </div>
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

          const alignClass =
            k.align === "left"
              ? "left-0"
              : k.align === "right"
                ? "right-0 text-right"
                : "left-1/2 -translate-x-1/2 text-center";

          return (
            <div
              key={k.id}
              className="absolute -translate-x-1/2"
              style={{ left: `${k.pct}%`, top: "62px" }}
            >
              <Tooltip>
                <TooltipTrigger asChild>
                  <Traceable
                    target={k.target}
                    aria-label={k.tooltipLabel}
                    className="size-6 min-w-[24px] min-h-[24px] flex items-center justify-center rounded-full hover:bg-[var(--row-hover)]/70"
                  >
                    <span className={`size-3 rounded-full border block ${dotClass}`} />
                  </Traceable>
                </TooltipTrigger>
                <TooltipContent className="bg-[var(--surface)] text-[var(--ink)] border border-[var(--hairline-strong)] shadow-sm px-2 py-1 text-[11px]">
                  {k.tooltipLabel}
                </TooltipContent>
              </Tooltip>

              {k.placement !== "none" ? (
                <div
                  className={`absolute whitespace-nowrap pointer-events-none ${alignClass} ${
                    k.placement === "top"
                      ? "bottom-7"
                      : k.placement === "bottom-low"
                        ? "top-[52px]"
                        : "top-7"
                  }`}
                >
                  <div className="text-[11px] leading-3.5 font-medium text-[var(--ink)]">
                    {k.label}
                  </div>
                  <div className="font-data text-[10px] leading-3 text-[var(--ink-faint)]">
                    {formatShortDate(k.date)}
                  </div>
                </div>
              ) : null}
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
              style={{ left: `${pPct}%`, top: "60px" }}
            >
              <Traceable
                target={{ kind: "invoice-status", invoiceNo: invoice.invoiceNo }}
                aria-label={`Payment ${pLabel} on ${formatDate(pmt.date)}`}
                className="min-w-[24px] min-h-[28px] h-7 flex items-center justify-center rounded-[var(--radius-s)] hover:bg-[var(--row-hover)]/70"
              >
                <span className="h-6 w-[3px] rounded-full bg-[var(--cleared)] block" />
              </Traceable>
              <div className="absolute left-1/2 -translate-x-1/2 -top-6 whitespace-nowrap rounded-[var(--radius-s)] bg-[var(--cleared-tint)] px-1.5 py-0.5 text-[11px] font-data font-medium text-[var(--cleared)] pointer-events-none">
                {pLabel}
              </div>
            </div>
          );
        })}

        {/* As-of Today marker at right edge */}
        <div
          className="absolute -translate-x-1/2"
          style={{ left: `${todayPct}%`, top: "67px" }}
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

      {/* Bottom meta row: plain sentence + rate legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <RailSentence invoice={invoice} />

        {uniqueRates.length > 0 ? (
          <Traceable
            target={{ kind: "invoice-interest", invoiceNo: invoice.invoiceNo }}
            className="min-h-[24px] min-w-[24px] inline-flex items-center gap-2.5 shrink-0 px-2 py-1 text-[11px] text-[var(--ink-muted)]"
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
