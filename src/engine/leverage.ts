import type { CaseResult } from "../contracts";
import { addDays } from "./dates";
import { sec16Interest } from "./interest";
import { D, money } from "./money";

// Pvt Ltd on the concessional company regime: 22% + 10% surcharge + 4% cess. An assumption about the buyer.
export const COMPANY_RATE = "25.168";

/** Indian tax years run April to March. */
export const taxYearEnd = (day: string): string => {
  const [y, m] = day.split("-").map(Number);
  return `${m >= 4 ? y + 1 : y}-03-31`;
};

type Claim = Pick<CaseResult, "asOf" | "invoices" | "totals">;

const accruing = (c: Claim) =>
  c.invoices.filter((v) => v.status !== "disputed" && v.dueDate && v.outstanding !== "0.00");

/** The claim if the buyer pays in full on payDate. Same filters and rounding as buildCase, so payDate = asOf matches the header. */
export function projectClaim(c: Claim, payDate: string) {
  const rows = accruing(c).map((v) => ({
    invoiceNo: v.invoiceNo, outstanding: v.outstanding, dueDate: v.dueDate!,
    interest: sec16Interest(v.outstanding, v.dueDate!, payDate).interest,
  }));
  const interest = rows.reduce((a, r) => a.add(r.interest), new D(0));
  return {
    rows,
    principal: c.totals.principal,
    interest: money(interest),
    recoverable: money(interest.add(c.totals.principal)),
    extraInterest: money(interest.sub(c.totals.interest)),
  };
}

/**
 * s.37(2)(g) Income-tax Act 2025 (s.43B(h) before 2026-27): an expense owed to a micro or small
 * enterprise and paid after the s.15 limit is deductible only in the year it is paid. So unpaid at
 * the tax year end, the buyer's deduction moves to a later year. Base is the taxable value: GST the
 * buyer claims as input credit is not an expense. s.16 interest is never deductible (MSMED s.23).
 */
export function buyerTaxHit(c: Claim, payDate: string) {
  const yearEnd = taxYearEnd(c.asOf), yearStart = `${Number(yearEnd.slice(0, 4)) - 1}-04-01`;
  const inYear = payDate <= yearEnd ? [] : accruing(c).filter((v) => v.invoiceDate >= yearStart && v.dueDate! <= yearEnd);
  const base = inYear.reduce((a, v) => a.add(new D(v.outstanding).mul(v.taxable).div(v.gross)), new D(0));
  return {
    rows: inYear.map((v) => ({
      invoiceNo: v.invoiceNo, invoiceDate: v.invoiceDate, dueDate: v.dueDate!, outstanding: v.outstanding,
      taxable: v.taxable, gross: v.gross, deferred: money(new D(v.outstanding).mul(v.taxable).div(v.gross)),
    })),
    yearEnd,
    deferredDeduction: money(base),
    rate: COMPANY_RATE,
    extraTax: money(base.mul(COMPANY_RATE).div(100)),
    nonDeductibleInterest: projectClaim(c, payDate).interest,
  };
}

export type PlanStep = { key: "tier1" | "tier2" | "file" | "taxYearEnd" | "councilDecision"; date: string; tier: 1 | 2 | 3 | null; blockers: string[] };

/** Letter 1 asks for payment in 15 days, letter 2 gives 15 more, then file; the council must decide within 90 days (MSMED s.18(5)). */
export function actionPlan(c: CaseResult): PlanStep[] {
  const file = addDays(c.asOf, 30);
  const blockers = c.missing.filter((m) => m.severity === "critical").map((m) => m.invoiceNo);
  const steps: PlanStep[] = [
    { key: "tier1", date: c.asOf, tier: 1, blockers: [] },
    { key: "tier2", date: addDays(c.asOf, 15), tier: 2, blockers: [] },
    { key: "file", date: file, tier: 3, blockers },
    { key: "taxYearEnd", date: taxYearEnd(c.asOf), tier: null, blockers: [] },
    { key: "councilDecision", date: addDays(file, 90), tier: null, blockers: [] },
  ];
  return steps.sort((a, b) => a.date.localeCompare(b.date));
}
