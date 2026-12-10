"use client";

import type { CaseResult } from "@/contracts";
import { useCase } from "@/components/case-provider";
import { buyerTaxHit, projectClaim } from "@/engine/leverage";
import { formatDate, formatINR, formatShortDate } from "@/lib/format";
import type { TraceableTarget } from "@/lib/targets";

type PlanTarget = Extract<TraceableTarget, { kind: "plan-claim" | "plan-tax" }>;

const cell = "px-2 py-2 font-data text-[12px] text-right whitespace-nowrap";
const head = "px-2 h-8 text-[12px] font-medium text-[var(--ink-muted)] text-right";

/** The working behind the Recovery plan figures: one row per invoice, each opening that invoice's own proof. */
export function PlanProvenance({ target, caseResult: c }: { target: PlanTarget; caseResult: CaseResult }) {
  const { openDrawer } = useCase();
  const inv = (no: string, kind: "invoice-interest" | "invoice-date") => (
    <button type="button" onClick={(e) => openDrawer({ kind, invoiceNo: no }, e.currentTarget)}
      className="text-[var(--authority)] hover:underline cursor-pointer rounded-[var(--radius-s)]">{no}</button>
  );

  if (target.kind === "plan-claim") {
    const p = projectClaim(c, target.payDate);
    return (
      <div className="space-y-5">
        <div>
          <div className="font-data text-[28px] leading-9 font-semibold text-[var(--ink)]">{formatINR(p.recoverable)}</div>
          <p className="text-[13px] text-[var(--ink-muted)] mt-1">
            Principal <span className="font-data text-[var(--ink)]">{formatINR(p.principal)}</span> + Section 16 interest{" "}
            <span className="font-data text-[var(--ink)]">{formatINR(p.interest)}</span> if paid in full on {formatDate(target.payDate)}.
            Interest compounds monthly from the day after each due date at three times the RBI Bank Rate; after today it assumes the rate stays at{" "}
            <span className="font-data">{c.totals.currentAnnualRate}%</span> a year. Disputed invoices are left out.
          </p>
          {p.extraInterest !== "0.00" && (
            <p className="text-[13px] text-[var(--ink-muted)] mt-2">
              Interest to today is <span className="font-data text-[var(--ink)]">{formatINR(c.totals.interest)}</span>, so waiting until{" "}
              {formatDate(target.payDate)} adds <span className="font-data text-[var(--overdue)]">{formatINR(p.extraInterest)}</span>.
            </p>
          )}
        </div>
        <table className="w-full rounded-[var(--radius-m)] border border-[var(--hairline)]">
          <thead className="bg-[var(--canvas)]"><tr>
            <th scope="col" className={`${head} text-left px-2.5`}>Invoice</th>
            <th scope="col" className={head}>Due</th>
            <th scope="col" className={head}>Unpaid</th>
            <th scope="col" className={`${head} px-2.5`}>Interest</th>
          </tr></thead>
          <tbody className="divide-y divide-[var(--hairline)]">
            {p.rows.map((r) => (
              <tr key={r.invoiceNo}>
                <td className="px-2.5 py-2 font-data text-[12px] whitespace-nowrap">{inv(r.invoiceNo, "invoice-interest")}</td>
                <td className={cell} title={formatDate(r.dueDate)}>{formatShortDate(r.dueDate)}</td>
                <td className={cell}>{formatINR(r.outstanding)}</td>
                <td className={`${cell} px-2.5`}>{formatINR(r.interest)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-[12px] text-[var(--ink-muted)]">Open an invoice to see its due-date rule, rate periods and source excerpts.</p>
      </div>
    );
  }

  const t = buyerTaxHit(c, target.payDate);
  const yearStart = `${Number(t.yearEnd.slice(0, 4)) - 1}-04-01`;
  return (
    <div className="space-y-5">
      <div>
        <div className="font-data text-[28px] leading-9 font-semibold text-[var(--ink)]">{formatINR(t.extraTax)}</div>
        <p className="text-[13px] text-[var(--ink-muted)] mt-1">
          {t.rows.length
            ? <>Deduction moved to a later year <span className="font-data text-[var(--ink)]">{formatINR(t.deferredDeduction)}</span> × <span className="font-data">{t.rate}%</span> company rate.</>
            : <>Nothing, because payment on {formatDate(target.payDate)} falls inside the tax year ending {formatDate(t.yearEnd)}.</>}
        </p>
      </div>
      <p className="text-[13px] leading-5 text-[var(--ink)]">
        Section 37(2)(g) of the Income-tax Act 2025 (Section 43B(h) before 2026-27) lets a buyer deduct a purchase from a micro or small
        enterprise only in the year it pays, once the Section 15 time limit has passed. Counted here: invoices dated from {formatDate(yearStart)} and
        due by {formatDate(t.yearEnd)}, still unpaid. Only the taxable share of the unpaid amount counts (unpaid × taxable value ÷ invoice total), because GST is claimed as input credit, not as an expense.
        The rate is an assumption: 22% plus 10% surcharge and 4% cess, the concessional company regime.
      </p>
      {t.rows.length > 0 && (
        <table className="w-full rounded-[var(--radius-m)] border border-[var(--hairline)]">
          <thead className="bg-[var(--canvas)]"><tr>
            <th scope="col" className={`${head} text-left px-2.5`}>Invoice</th>
            <th scope="col" className={head}>Unpaid</th>
            <th scope="col" className={head}>Taxable value</th>
            <th scope="col" className={`${head} px-2.5`}>Deferred</th>
          </tr></thead>
          <tbody className="divide-y divide-[var(--hairline)]">
            {t.rows.map((r) => (
              <tr key={r.invoiceNo}>
                <td className="px-2.5 py-2 font-data text-[12px] whitespace-nowrap">{inv(r.invoiceNo, "invoice-date")}</td>
                <td className={cell}>{formatINR(r.outstanding)}</td>
                <td className={cell}>{formatINR(r.taxable)}</td>
                <td className={`${cell} px-2.5`}>{formatINR(r.deferred)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="text-[12px] text-[var(--ink-muted)]">
        This is a deferral, not a permanent loss: the deduction returns in the year the buyer pays. Section 16 interest is never deductible (MSMED Act s.23).
      </p>
    </div>
  );
}
