import rates from "../../data/rbi-bank-rate.json";
import type { InterestSegment } from "../contracts";
import { addDays, addMonths, daysBetween } from "./dates";
import { D, type Dec, money } from "./money";

export function bankRate(day: string): string {
  let r: string | null = null;
  for (const row of rates) if (day >= row.effectiveFrom) r = row.bankRate;
  if (r === null) throw new Error(`No RBI bank rate for ${day}: add earlier rows to data/rbi-bank-rate.json`);
  return r;
}

export const annualRate = (bank: string): string => new D(bank).mul(3).toFixed(2);

/**
 * MSMED s.16: daily accrual at 3x bank rate / 365, capitalised at monthly rests counted
 * from S = due + 1. Port of reference/sec16_reference.py; keep the operation order.
 */
export function sec16Interest(principal: string, due: string, asOf: string) {
  const P = new D(principal), S = addDays(due, 1), segments: InterestSegment[] = [];
  let bal: Dec = P;
  const push = (from: string, to: string, bank: string, opening: Dec, acc: Dec, restAtEnd: boolean) =>
    segments.push({ from, to, days: daysBetween(from, to) + 1, bankRate: bank, annualRate: annualRate(bank),
      openingBalance: money(opening), interest: money(acc), restAtEnd });

  for (let k = 1, start = S; start <= asOf; k++) {
    const rest = addMonths(S, k), restEnd = addDays(rest, -1), end = restEnd < asOf ? restEnd : asOf;
    let acc = new D(0), slStart = start, slRate = bankRate(start), slAcc = new D(0);
    for (let d = start; d <= end; d = addDays(d, 1)) {
      const br = bankRate(d);
      if (br !== slRate) {
        push(slStart, addDays(d, -1), slRate, bal, slAcc, false);
        slStart = d; slRate = br; slAcc = new D(0);
      }
      const day = bal.mul(br).mul(3).div(100).div(365);
      acc = acc.add(day); slAcc = slAcc.add(day);
    }
    push(slStart, end, slRate, bal, slAcc, end === restEnd);
    bal = bal.add(acc);
    start = rest;
  }
  return { interest: money(bal.sub(P)), overdueDays: Math.max(0, daysBetween(due, asOf)), segments };
}
