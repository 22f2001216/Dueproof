import type { CheckResult, ExtractedEvent, ReconciliationResult } from "../contracts";
import { addMonths, fmtDate } from "./dates";

/** PLAN 3.1 eligibility gate. */
export function eligibility(udyam: ExtractedEvent | null, orders: ExtractedEvent[], buyerOrder: ExtractedEvent | null,
  buyer: { name: string; gstin: string }, invoices: ReconciliationResult[], asOf: string): CheckResult[] {
  const f = udyam?.fields ?? {};
  const cls = f.classification ?? "";
  const trader = /trad/i.test(f.majorActivity ?? "") || ["45", "46", "47"].includes(f.nic2 ?? "");
  const firstOrder = orders.map((o) => o.date).filter(Boolean).sort()[0] as string | undefined;
  const oldestDue = invoices.filter((r) => r.outstanding !== "0.00" && r.dueDate).map((r) => r.dueDate!).sort()[0];
  const src = udyam ? [udyam.source] : [];
  return [
    { id: "elig-class", label: "Micro or small enterprise", result: /^(micro|small)$/i.test(cls) ? "pass" : "fail",
      detail: cls ? `Udyam classification: ${cls}.` : "No Udyam classification found.", citation: "MSMED Act, 2006, s.2(n) and Chapter V", sources: src },
    { id: "elig-activity", label: "Manufacturer or service provider, not a trader", result: udyam && !trader ? "pass" : "fail",
      detail: `Major activity ${f.majorActivity ?? "unknown"}, NIC ${f.nic5 ?? f.nic2 ?? "unknown"}.`,
      citation: "Udyam notification: traders registered only for priority-sector lending", sources: src },
    { id: "elig-timing", label: "Udyam registered before every order",
      result: udyam?.date && firstOrder && udyam.date <= firstOrder ? "pass" : "warn",
      detail: udyam?.date ? `Registered ${fmtDate(udyam.date)}; earliest order ${firstOrder ? fmtDate(firstOrder) : "not found"}.` : "No Udyam registration date found.",
      citation: "Silpi Industries (2021); referred to a larger bench in NBCC v. State of W.B. (2025)",
      sources: [...src, ...(buyerOrder ? [buyerOrder.source] : [])] },
    { id: "elig-limitation", label: "Within limitation", result: oldestDue && addMonths(oldestDue, 36) < asOf ? "warn" : "pass",
      detail: oldestDue ? `Oldest unpaid due date ${fmtDate(oldestDue)}.` : "Nothing outstanding.", citation: "Limitation Act, 1963", sources: [] },
    { id: "elig-buyer", label: "Buyer identified", result: buyer.name && buyer.gstin ? "pass" : "fail",
      detail: buyer.name && buyer.gstin ? `${buyer.name}, GSTIN ${buyer.gstin}.` : "Buyer name or GSTIN missing.",
      citation: "MSMED Act, 2006, s.2(d)", sources: buyerOrder ? [buyerOrder.source] : [] },
  ];
}
