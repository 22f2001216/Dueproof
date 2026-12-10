import type { ExtractedEvent } from "../contracts";
import type { BankCredit, BankStatement } from "./bank";
import { classifyCredit } from "./tds";

export type InvoiceLinks = {
  invoice: ExtractedEvent;
  order: ExtractedEvent | null;
  delivery: ExtractedEvent | null;
  acceptance: ExtractedEvent | null; // written acceptance
  objection: ExtractedEvent | null; // unresolved written objection
  credits: BankCredit[];
};

const tail = (invoiceNo: string) => invoiceNo.split(/[/-]/).pop()!.replace(/^0+/, "");
const onInvoice = (e: ExtractedEvent, inv: ExtractedEvent) => e.refs.invoiceNo === inv.refs.invoiceNo;

/** Credit narration names this invoice: full number, or "INV 102" style short number. */
function namesInvoice(narration: string, invoiceNo: string): boolean {
  if (narration.toUpperCase().includes(invoiceNo.toUpperCase())) return true;
  return [...narration.matchAll(/\bINV(?:OICE)?\.?\s*0*(\d+)\b/gi)].some((m) => m[1] === tail(invoiceNo));
}

/**
 * Join events into one chain per invoice (PLAN section 2, link.ts). Deliveries without an
 * invoice number match by item code and quantity; orders without a PO number match the
 * order date printed on the invoice. Bank credits count only when the narration names the buyer.
 */
export function linkInvoices(events: ExtractedEvent[], statements: BankStatement[], buyerWord: string, panFourth: string): InvoiceLinks[] {
  const invoices = events.filter((e) => e.kind === "invoice_issued" && e.refs.invoiceNo);
  const orders = events.filter((e) => e.kind === "order_placed");
  const deliveries = events.filter((e) => e.kind === "goods_delivered");
  // shortcut: buyer matched on the first word of its name in the narration; match on GSTIN or account number when real statements arrive.
  const buyerCredits = statements.flatMap((s) => s.credits).filter((c) => buyerWord && c.narration.toUpperCase().includes(buyerWord));

  const links = invoices.map((inv): InvoiceLinks => {
    const order = inv.refs.poNo
      ? orders.find((o) => o.refs.poNo === inv.refs.poNo) ?? null
      : orders.find((o) => !o.refs.poNo && o.date === inv.fields.orderDate) ?? null;
    const byItem = deliveries.filter((d) => !d.refs.invoiceNo && d.fields.itemCode === inv.fields.itemCode && d.fields.qty === inv.fields.qty && (d.date ?? "") >= (inv.date ?? ""));
    const delivery = deliveries.find((d) => onInvoice(d, inv)) ?? (byItem.length === 1 ? byItem[0] : null);
    const removed = events.some((e) => e.kind === "objection_removed" && onInvoice(e, inv));
    return {
      invoice: inv, order, delivery,
      acceptance: events.find((e) => e.kind === "written_acceptance" && onInvoice(e, inv)) ?? null,
      objection: removed ? null : events.find((e) => e.kind === "written_objection" && onInvoice(e, inv)) ?? null,
      credits: buyerCredits.filter((c) => namesInvoice(c.narration, inv.refs.invoiceNo!)),
    };
  });

  // A buyer credit naming no invoice: match by amount (gross, or gross less a TDS rate) to exactly one unpaid invoice.
  const used = new Set(links.flatMap((l) => l.credits));
  for (const c of buyerCredits.filter((c) => !used.has(c))) {
    const fits = links.filter((l) => !l.credits.length && l.invoice.amount &&
      classifyCredit({ gross: l.invoice.amount, taxable: l.invoice.fields.taxableValue ?? l.invoice.amount, credit: c.amount, panFourth, nature: "" }).verdict !== "partial");
    if (fits.length === 1) fits[0].credits.push(c);
  }
  return links;
}
