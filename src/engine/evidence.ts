import type { ChainStep, CheckResult, DocumentArtifact, ExtractedEvent, MissingEvidenceFlag, ReconciliationResult, SourceRef } from "../contracts";
import type { BankStatement } from "./bank";
import { addMonths, fmtDate } from "./dates";
import { inr } from "./money";

// A step resting only on WhatsApp is secondary evidence: "weak", never counted as proven.
const WEAK = new Set(["whatsapp_chat", "whatsapp_order"]);
type Docs = Map<string, DocumentArtifact>;
const isWeak = (e: ExtractedEvent, docs: Docs) => WEAK.has(docs.get(e.source.docId)?.docType ?? "");

function deliveryLabel(e: ExtractedEvent, docs: Docs): string {
  const d = docs.get(e.source.docId);
  switch (d?.docType) {
    case "lorry_receipt": return d.textLayer ? "Lorry receipt, consignee stamp" : "Lorry receipt (scanned copy)";
    case "delivery_challan": return "Signed delivery challan";
    case "email": return "Buyer stores email";
    case "whatsapp_chat": return "WhatsApp message only";
    default: return "Delivery record";
  }
}

type Rec = Omit<ReconciliationResult, "chain" | "checks">;
export type ChainInput = { rec: Rec; invoice: ExtractedEvent; order: ExtractedEvent | null; delivery: ExtractedEvent | null;
  acceptance: ExtractedEvent | null; payments: ExtractedEvent[]; statement: BankStatement | null; asOf: string };

export function buildChain(x: ChainInput, docs: Docs): ChainStep[] {
  const { rec, order, delivery } = x;
  const s = (e: ExtractedEvent | null): SourceRef[] => (e ? [e.source] : []);
  const covers = x.statement && x.statement.to >= x.asOf;
  const payLabel = rec.status === "cleared_net_of_tds" ? `Paid ${fmtDate(rec.payments[0].date)}, net of ${rec.payments[0].tds!.rate}% TDS`
    : rec.status === "cleared" ? `Paid in full ${fmtDate(rec.payments[0].date)}`
    : rec.status === "partial" ? `Part-paid ${fmtDate(rec.payments[0].date)}, ${inr(rec.outstanding)} outstanding`
    : covers ? `Unpaid. Bank statement covers ${fmtDate(x.statement!.from)} to ${fmtDate(x.statement!.to)} with no credit for this invoice`
    : "Unpaid, but no bank statement covers the as-of date";
  const paySources = [...x.payments.map((p) => p.source), ...(rec.outstanding !== "0.00" && covers ? [x.statement!.closing] : [])];
  return [
    { step: "order", status: !order ? "missing" : isWeak(order, docs) ? "weak" : "proven", date: order?.date ?? null,
      label: !order ? "No order found" : order.fields.paymentTermDays ? `Written purchase order, ${order.fields.paymentTermDays}-day term`
        : isWeak(order, docs) ? "WhatsApp order screenshot only" : "Order without a payment term", sources: s(order) },
    { step: "invoice", status: "proven", date: x.invoice.date, label: `Tax invoice ${rec.invoiceNo}`, sources: s(x.invoice) },
    { step: "delivery", status: !delivery ? "missing" : isWeak(delivery, docs) ? "weak" : "proven", date: delivery?.date ?? null,
      label: delivery ? deliveryLabel(delivery, docs) : "No delivery proof found", sources: s(delivery) },
    { step: "acceptance", status: rec.acceptanceDate ? "proven" : "missing", date: rec.acceptanceDate,
      label: rec.acceptanceBasis === "written" ? "Written acceptance" : rec.acceptanceBasis === "deemed_no_objection"
        ? "Deemed accepted on delivery: no written objection within 15 days" : rec.acceptanceBasis === "disputed" ? "Disputed: written objection on record" : "Acceptance not established",
      sources: rec.acceptanceBasis === "written" ? s(x.acceptance) : s(delivery) },
    { step: "payment", status: x.payments.length || covers ? "proven" : "weak", date: rec.payments[0]?.date ?? null, label: payLabel, sources: paySources },
  ];
}

const FLAG: Record<string, Omit<MissingEvidenceFlag, "id" | "invoiceNo">> = {
  "delivery weak": { missing: "Signed delivery challan or lorry receipt", impact: "Delivery and the 45-day clock rest on a single WhatsApp message.",
    remediation: "Ask the transporter for the LR copy or the buyer for its goods receipt note. Keep the original chat export and prepare a Section 63 BSA certificate.", severity: "critical" },
  "order weak": { missing: "Written order or agreement", impact: "The 15-day rule applies, which helps you, but the rate and quantity rest on a screenshot.",
    remediation: "Export the original WhatsApp chat (not a screenshot) and ask the buyer to confirm the rate by email.", severity: "attention" },
  "payment weak": { missing: "Bank statement up to today", impact: "Non-payment is not proven without a statement covering the as-of date.",
    remediation: "Download the statement from net banking for the full period up to today.", severity: "attention" },
};

export function missingFlags(invoices: ReconciliationResult[]): MissingEvidenceFlag[] {
  return invoices.flatMap((r) => r.chain.filter((c) => c.status === "weak" || c.status === "missing").map((c) => ({ invoiceNo: r.invoiceNo,
    ...(FLAG[`${c.step} ${c.status}`] ?? { missing: `${c.step[0].toUpperCase()}${c.step.slice(1)} evidence`, impact: `No document proves the ${c.step} step.`,
      remediation: `Find and upload the ${c.step} document for this invoice.`, severity: "critical" as const }) })))
    .map((f, i) => ({ id: `miss-${i + 1}`, ...f }));
}

/** Per-invoice checks: registration timing, limitation, late payment. */
export function invoiceChecks(rec: Rec, order: ExtractedEvent | null, udyam: ExtractedEvent | null, ack: ExtractedEvent | null, docs: Docs, asOf: string): CheckResult[] {
  const k = rec.invoiceNo.split(/[/-]/).pop();
  const orderDate = order?.date ?? rec.invoiceDate;
  const regOk = !!udyam?.date && udyam.date <= orderDate;
  const ackNote = ack ? ` A ${docs.get(ack.source.docId)?.docType === "email" ? "email" : "WhatsApp message"} of ${fmtDate(ack.date!)} may be an acknowledgement of debt; confirm with your advocate.` : "";
  const time = !rec.dueDate ? null : addMonths(rec.dueDate, 36) < asOf;
  const checks: CheckResult[] = [
    { id: `reg-${k}`, label: "Udyam registered before the order", result: regOk ? "pass" : "warn",
      detail: udyam?.date ? `Udyam registered ${fmtDate(udyam.date)}, order dated ${fmtDate(orderDate)}.` : "No Udyam certificate found.",
      citation: "Silpi Industries v. KSRTC (2021); question referred to a larger bench in NBCC v. State of W.B. (2025)", sources: udyam ? [udyam.source] : [] },
    { id: `lim-${k}`, label: "Within limitation", result: time ? "warn" : "pass",
      detail: !rec.dueDate ? "No due date yet." : `Due ${fmtDate(rec.dueDate)}, ${time ? "more than 3 years ago" : "well inside 3 years"}.${ackNote}`,
      citation: "Limitation Act, 1963, Art. 137 and s.18", sources: ack ? [ack.source] : [] },
  ];
  for (const p of rec.payments.filter((p) => rec.dueDate && p.date > rec.dueDate))
    checks.push({ id: `late-${k}-${p.eventId}`, label: "Payment made after the due date", result: "warn",
      detail: `${inr(p.credited)} arrived ${fmtDate(p.date)}, after the due date. Interest for those late days on the paid part is not included here; add it with your CA.`,
      citation: "MSMED Act, 2006, s.16", sources: [] });
  return checks;
}
