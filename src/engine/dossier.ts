import { DISCLAIMER, type CaseResult, type DocumentArtifact, type RecoveryDossier } from "../contracts";
import { addDays, fmtDate } from "./dates";
import { buyerTaxHit, taxYearEnd as taxYearEndOf } from "./leverage";
import { D, inr, money } from "./money";

const HOW: Record<string, string> = {
  whatsapp_chat: "WhatsApp > chat > More > Export chat > Without media. Keep the phone; do not delete the chat.",
  whatsapp_order: "Export the original chat as text; a screenshot alone is secondary evidence.",
  email: "Open the email, Download message (.eml) with full headers.",
  bank_statement: "Download from net banking as CSV or PDF; keep the bank's email if it was sent to you.",
};

/** PLAN 3.5: letters and the ODR worksheet are filled only from computed values. */
export function buildDossier(c: Omit<CaseResult, "dossier">, documents: DocumentArtifact[]): RecoveryDossier {
  const { supplier, buyer, totals, asOf } = c;
  const unpaid = c.invoices.filter((v) => v.outstanding !== "0.00");
  const table = `| Invoice | Due date | Outstanding | Interest to ${fmtDate(asOf)} | Total |\n|---|---|---|---|---|\n`
    + unpaid.map((v) => `| ${v.invoiceNo} | ${v.dueDate ? fmtDate(v.dueDate) : "-"} | ${inr(v.outstanding)} | ${inr(v.interest)} | ${inr(new D(v.outstanding).add(v.interest))} |`).join("\n")
    + `\n| **Total** | | **${inr(totals.principal)}** | **${inr(totals.interest)}** | **${inr(totals.recoverable)}** |`;
  const settled = c.invoices.filter((v) => v.status === "cleared_net_of_tds").map((v) => {
    const p = v.payments[0];
    return `Invoice ${v.invoiceNo} is settled (received ${inr(p.credited)} after ${p.tds!.rate}% TDS of ${inr(p.tds!.amount)}; we will confirm the credit in Form 26AS).`;
  }).join(" ");
  const tax = buyerTaxHit(c, addDays(taxYearEndOf(c.asOf), 1));
  const taxLine = tax.deferredDeduction === "0.00" ? "" : ` If these invoices are still unpaid on ${fmtDate(tax.yearEnd)}, ${inr(tax.deferredDeduction)} of your expenses (taxable value, excluding GST) cannot be deducted for this tax year: about ${inr(tax.extraTax)} of extra tax for this year at the ${tax.rate}% company rate, if that is your regime. The deduction returns only in the year you pay.`;
  const to = `Accounts Head, ${buyer.name}, ${buyer.address}`;
  const letters: RecoveryDossier["letters"] = [
    { tier: 1, title: "Reconciliation and tax-impact note", to, subject: `Statement of account and MSME payment position as on ${fmtDate(asOf)}`,
      bodyMarkdown: `Dear Sir,\n\nPlease find our statement of account.${settled ? ` ${settled}` : ""}\n\n${table}\n\nAs a ${supplier.classification} enterprise (Udyam ${supplier.udyamNo}), payments to us fall under the 45-day limit in Section 15 of the MSMED Act, 2006. Under Section 37(2)(g) of the Income-tax Act, 2025 (Section 43B(h) for earlier years), your expense deduction for these invoices waits until actual payment.${taxLine} The interest under Section 16 is not deductible under Section 23 of the MSMED Act. Your tax auditor will also report this interest.\n\nWe value our relationship and request settlement by ${fmtDate(addDays(asOf, 15))}.\n\n${DISCLAIMER}` },
    { tier: 2, title: "Demand notice under Sections 15 and 16, MSMED Act", to, subject: `Demand for ${inr(totals.recoverable)} including Section 16 interest`,
      bodyMarkdown: `Dear Sir,\n\nThe following amounts are overdue beyond the period allowed by Section 15 of the MSMED Act, 2006. Interest under Section 16 is compounded with monthly rests at three times the RBI Bank Rate (currently ${totals.currentAnnualRate}% p.a.).\n\n${table}\n\nPlease pay within 15 days of this notice. Interest continues to accrue daily. Failing payment, we will refer the matter to the Micro and Small Enterprises Facilitation Council through the MSME ODR portal under Section 18.\n\n${DISCLAIMER}` },
    { tier: 3, title: "ODR filing pack", to: "Micro and Small Enterprises Facilitation Council (via odr.msme.gov.in)",
      subject: `Reference under Section 18, MSMED Act: ${supplier.name} v. ${buyer.name}`,
      bodyMarkdown: `Filing worksheet for the MSME ODR portal. Type these values into the portal; attach the letters, the evidence manifest and the original files.\n\n${table}\n\nCheck the field list against the live portal form before filing.\n\n${DISCLAIMER}` },
  ];
  const basis = { written: "Written acceptance", deemed_no_objection: "Deemed (no objection within 15 days)", disputed: "Disputed", unknown: "Not established" };
  return {
    letters,
    odrRows: unpaid.map((v) => ({
      buyerName: buyer.name, buyerGstin: buyer.gstin, buyerAddress: buyer.address, invoiceNo: v.invoiceNo, invoiceDate: v.invoiceDate,
      invoiceAmount: v.gross, deliveryDate: v.deliveryDate ?? "", acceptanceBasis: basis[v.acceptanceBasis], dueDate: v.dueDate ?? "",
      amountPaid: money(new D(v.gross).sub(v.outstanding)), outstanding: v.outstanding, interest: v.interest,
      totalClaim: money(new D(v.outstanding).add(v.interest)),
    })),
    manifest: documents.map((d) => ({ docId: d.id, filename: d.filename, sha256: d.sha256, bytes: d.bytes,
      howToExport: HOW[d.docType] ?? "Keep the original file or signed paper copy; scan at 300 dpi." })),
    disclaimer: DISCLAIMER,
  };
}
