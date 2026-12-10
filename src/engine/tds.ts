import type { PaymentMatch } from "../contracts";
import { D, money } from "./money";

// PLAN 3.4. 1% (ex-194C) applies only when the payee PAN's 4th character is P or H.
const RATES = ["0.1", "1", "2", "10"];

function section(rate: string, nature: string): string {
  if (rate === "0.1") return "Sec 393 (formerly 194Q)";
  if (rate === "10") return "Sec 393 (formerly 194J)";
  if (rate === "1" || /job work|contract/i.test(nature)) return "Sec 393 (formerly 194C)";
  return "Sec 393 (formerly 194C or 194J); confirm with your CA";
}

/** Classify the total credited against an invoice. Taxable = GST-exclusive TDS base. */
export function classifyCredit(a: { gross: string; taxable: string; credit: string; panFourth: string; nature: string }):
  Pick<PaymentMatch, "verdict" | "tds"> {
  const short = new D(a.gross).sub(a.credit);
  if (short.lte(0)) return { verdict: "full", tds: null };
  for (const rate of RATES) {
    if (rate === "1" && !"PH".includes(a.panFourth)) continue;
    const amount = new D(a.taxable).mul(rate).div(100);
    if (short.sub(amount).abs().lte(1))
      return { verdict: "net_of_tds", tds: { rate, base: money(a.taxable), amount: money(amount), section: section(rate, a.nature) } };
  }
  return { verdict: "partial", tds: null };
}
