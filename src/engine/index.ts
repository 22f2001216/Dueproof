// Stage B: pure, deterministic. Events in, CaseResult out. The model never decides anything here.
import type { CaseResult, DocumentArtifact, ExtractedEvent, PaymentMatch, ReconciliationResult } from "../contracts";
import type { BankStatement } from "./bank";
import { addDays } from "./dates";
import { buildDossier } from "./dossier";
import { eligibility } from "./eligibility";
import { buildChain, invoiceChecks, missingFlags } from "./evidence";
import { annualRate, bankRate, sec16Interest } from "./interest";
import { linkInvoices } from "./link";
import { D, money } from "./money";
import { classifyCredit } from "./tds";

export { parseBankCsv, type BankStatement } from "./bank";
export { addDays, addMonths } from "./dates";
export { sec16Interest } from "./interest";
export { inr } from "./money";
export { demoProgress } from "./progress";
export { classifyCredit } from "./tds";

export type CaseInput = { asOf: string; synthetic: boolean; documents: DocumentArtifact[]; events: ExtractedEvent[]; statements: BankStatement[] };

export function buildCase({ asOf, synthetic, documents, events, statements }: CaseInput): CaseResult {
  const docs = new Map(documents.map((d) => [d.id, d]));
  const udyam = events.find((e) => e.kind === "udyam_registration") ?? null;
  if (!udyam?.date) throw new Error("No Udyam certificate with a registration date was found. Upload the Udyam certificate.");
  const buyerOrder = events.find((e) => e.kind === "order_placed" && e.fields.buyerName) ?? null;
  const firstInvoice = events.find((e) => e.kind === "invoice_issued");
  const supplier = { name: udyam.fields.enterpriseName ?? "", udyamNo: udyam.refs.udyamNo ?? "", udyamDate: udyam.date,
    classification: udyam.fields.classification ?? "", gstin: udyam.refs.gstin ?? firstInvoice?.fields.supplierGstin ?? "" };
  const buyer = { name: buyerOrder?.fields.buyerName ?? "", gstin: buyerOrder?.refs.gstin ?? firstInvoice?.refs.gstin ?? "",
    address: buyerOrder?.fields.buyerAddress ?? "" };
  const panFourth = supplier.gstin[5] ?? ""; // GSTIN = 2-digit state code + PAN, so PAN's 4th char is index 5
  const statement = [...statements].sort((a, b) => b.to.localeCompare(a.to))[0] ?? null;
  const ack = events.find((e) => e.kind === "acknowledgement_of_debt") ?? null;

  const payEvents: ExtractedEvent[] = [];
  const invoices = linkInvoices(events, statements, buyer.name.split(/\s+/)[0]?.toUpperCase() ?? "", panFourth).map((l): ReconciliationResult => {
    const { invoice: inv, order, delivery, acceptance, objection, credits } = l;
    const gross = inv.amount ?? "0.00", taxable = inv.fields.taxableValue ?? gross;
    const written = !!order?.fields.paymentTermDays;
    const agreedDays = written ? Number(order!.fields.paymentTermDays) : null;
    const appliedDays = agreedDays === null ? 15 : Math.min(agreedDays, 45); // s.15 caps an agreed term at 45 days
    const acceptanceBasis = objection ? "disputed" : acceptance ? "written" : delivery ? "deemed_no_objection" : "unknown";
    const acceptanceDate = acceptanceBasis === "written" ? acceptance!.date : acceptanceBasis === "deemed_no_objection" ? delivery!.date : null;
    const dueDate = acceptanceDate ? addDays(acceptanceDate, appliedDays) : null;

    const total = credits.reduce((a, c) => a.add(c.amount), new D(0));
    const cls = credits.length ? classifyCredit({ gross, taxable, credit: total.toFixed(2), panFourth, nature: order?.fields.nature ?? "" }) : null;
    const outstanding = !cls ? new D(gross) : cls.verdict === "partial" ? new D(gross).sub(total) : new D(0);
    const status = acceptanceBasis === "disputed" ? "disputed" : !cls ? "unpaid"
      : cls.verdict === "full" ? "cleared" : cls.verdict === "net_of_tds" ? "cleared_net_of_tds" : "partial";
    const payments: PaymentMatch[] = credits.map((c, i) => {
      const ev: ExtractedEvent = { id: `pay-${c.source.docId}-L${c.source.line}`, kind: "payment_received", date: c.date, amount: c.amount,
        refs: { poNo: null, invoiceNo: inv.refs.invoiceNo, udyamNo: null, gstin: null }, fields: { narration: c.narration }, source: c.source };
      payEvents.push(ev);
      return { eventId: ev.id, date: c.date, credited: c.amount, verdict: cls!.verdict, tds: i === credits.length - 1 ? cls!.tds : null };
    });
    const accrues = status !== "disputed" && dueDate && outstanding.gt(0);
    const si = accrues ? sec16Interest(money(outstanding), dueDate, asOf) : { interest: "0.00", overdueDays: 0, segments: [] };

    const rec = { invoiceNo: inv.refs.invoiceNo!, poNo: inv.refs.poNo, writtenAgreement: written, agreedDays, appliedDays,
      invoiceDate: inv.date ?? asOf, gross: money(gross), taxable: money(taxable), deliveryDate: delivery?.date ?? null,
      acceptanceDate, acceptanceBasis, dueDate, payments, outstanding: money(outstanding), status, overdueDays: si.overdueDays,
      interest: si.interest, interestSegments: si.segments } as const;
    const pays = payEvents.filter((p) => payments.some((m) => m.eventId === p.id));
    return { ...rec, chain: buildChain({ rec, invoice: inv, order, delivery, acceptance, payments: pays, statement, asOf }, docs),
      checks: invoiceChecks(rec, order, udyam, ack, docs, asOf) };
  });

  const principal = invoices.reduce((a, r) => a.add(r.outstanding), new D(0));
  const interest = invoices.reduce((a, r) => a.add(r.interest), new D(0));
  const proven = invoices.flatMap((r) => r.chain).filter((c) => c.status === "proven").length;
  const base = {
    asOf, synthetic, supplier, buyer, documents, events: [...events, ...payEvents],
    eligibility: eligibility(udyam, events.filter((e) => e.kind === "order_placed"), buyerOrder, buyer, invoices, asOf),
    invoices, missing: missingFlags(invoices),
    totals: { principal: money(principal), interest: money(interest), recoverable: money(principal.add(interest)),
      currentAnnualRate: annualRate(bankRate(asOf)), evidenceCompleteness: invoices.length ? Math.round((100 * proven) / (5 * invoices.length)) : 0 },
  };
  return { ...base, dossier: buildDossier(base, documents) };
}
