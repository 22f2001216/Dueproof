// Shared contracts between Workstream A (engine, extraction) and Workstream B (UI).
// Frozen after Phase 0: change only through Workstream A, announced to both. See PLAN.md section 4.
import { z } from "zod";

export const Money = z.string().regex(/^-?\d+\.\d{2}$/); // rupees, 2 decimals, never a float
export const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const DocType = z.enum([
  "udyam", "purchase_order", "whatsapp_order", "tax_invoice",
  "delivery_challan", "lorry_receipt", "bank_statement", "email", "whatsapp_chat",
]);

export const DocumentArtifact = z.object({
  id: z.string(),
  filename: z.string(),
  mime: z.string(),
  bytes: z.number().int(),
  sha256: z.string().length(64),
  docType: DocType,
  group: z.enum(["udyam", "orders", "invoices", "delivery", "bank", "comms"]),
  textLayer: z.boolean(), // false for scans: excerpts are vision-read
  status: z.enum(["queued", "reading", "parsed", "needs_review", "failed"]),
});

export const SourceRef = z.object({
  docId: z.string(),
  page: z.number().int().nullable(),
  line: z.number().int().nullable(),
  excerpt: z.string(), // verbatim from the document
  verified: z.boolean(), // engine string-matched the excerpt
});

export const EventKind = z.enum([
  "udyam_registration", "order_placed", "invoice_issued", "goods_delivered",
  "written_objection", "objection_removed", "written_acceptance",
  "payment_received", "acknowledgement_of_debt", "reminder_sent",
]);

export const ExtractedEvent = z.object({
  id: z.string(),
  kind: EventKind,
  date: IsoDate.nullable(),
  amount: Money.nullable(), // as printed, never computed
  refs: z.object({
    poNo: z.string().nullable(),
    invoiceNo: z.string().nullable(),
    udyamNo: z.string().nullable(),
    gstin: z.string().nullable(),
  }),
  fields: z.record(z.string(), z.string()),
  source: SourceRef,
});

export const CheckResult = z.object({
  id: z.string(),
  label: z.string(),
  result: z.enum(["pass", "warn", "fail"]),
  detail: z.string(),
  citation: z.string(),
  sources: z.array(SourceRef),
});

export const InterestSegment = z.object({
  from: IsoDate,
  to: IsoDate,
  days: z.number().int(),
  bankRate: z.string(),
  annualRate: z.string(),
  openingBalance: Money,
  interest: Money,
  restAtEnd: z.boolean(),
});

export const PaymentMatch = z.object({
  eventId: z.string(),
  date: IsoDate,
  credited: Money,
  verdict: z.enum(["full", "net_of_tds", "partial", "unmatched"]),
  tds: z.object({ rate: z.string(), base: Money, amount: Money, section: z.string() }).nullable(),
});

export const ChainStep = z.object({
  step: z.enum(["order", "invoice", "delivery", "acceptance", "payment"]),
  status: z.enum(["proven", "weak", "missing", "not_applicable"]),
  date: IsoDate.nullable(),
  label: z.string(),
  sources: z.array(SourceRef),
});

export const ReconciliationResult = z.object({
  invoiceNo: z.string(),
  poNo: z.string().nullable(),
  writtenAgreement: z.boolean(),
  agreedDays: z.number().int().nullable(),
  appliedDays: z.number().int(),
  invoiceDate: IsoDate,
  gross: Money,
  taxable: Money,
  deliveryDate: IsoDate.nullable(),
  acceptanceDate: IsoDate.nullable(),
  acceptanceBasis: z.enum(["written", "deemed_no_objection", "disputed", "unknown"]),
  dueDate: IsoDate.nullable(),
  payments: z.array(PaymentMatch),
  outstanding: Money,
  status: z.enum(["cleared", "cleared_net_of_tds", "partial", "unpaid", "disputed"]),
  overdueDays: z.number().int(),
  interest: Money,
  interestSegments: z.array(InterestSegment),
  chain: z.array(ChainStep).length(5), // order, invoice, delivery, acceptance, payment
  checks: z.array(CheckResult),
});

export const MissingEvidenceFlag = z.object({
  id: z.string(),
  invoiceNo: z.string(),
  missing: z.string(),
  impact: z.string(),
  remediation: z.string(),
  severity: z.enum(["attention", "critical"]),
});

export const Letter = z.object({
  tier: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  title: z.string(),
  to: z.string(),
  subject: z.string(),
  bodyMarkdown: z.string(),
});

export const RecoveryDossier = z.object({
  letters: z.array(Letter),
  odrRows: z.array(z.record(z.string(), z.string())),
  manifest: z.array(z.object({
    docId: z.string(),
    filename: z.string(),
    sha256: z.string(),
    bytes: z.number().int(),
    howToExport: z.string(),
  })),
  disclaimer: z.string(),
});

export const CaseResult = z.object({
  asOf: IsoDate,
  synthetic: z.boolean(), // true for the demo pack: UI shows "Synthetic demo data"
  supplier: z.object({ name: z.string(), udyamNo: z.string(), udyamDate: IsoDate, classification: z.string(), gstin: z.string() }),
  buyer: z.object({ name: z.string(), gstin: z.string(), address: z.string() }),
  documents: z.array(DocumentArtifact),
  events: z.array(ExtractedEvent),
  eligibility: z.array(CheckResult),
  invoices: z.array(ReconciliationResult),
  missing: z.array(MissingEvidenceFlag),
  totals: z.object({
    principal: Money,
    interest: Money,
    recoverable: Money,
    currentAnnualRate: z.string(),
    evidenceCompleteness: z.number().int(),
  }),
  dossier: RecoveryDossier,
});

export const ProgressStep = z.enum([
  "hashing", "reading", "verifying", "linking", "eligibility", "reconciling", "interest", "dossier", "done",
]);

export const ProgressEvent = z.object({
  type: z.literal("progress"),
  step: ProgressStep,
  docId: z.string().nullable(),
  message: z.string(),
  pct: z.number().int(),
});

// One NDJSON line of /api/demo and /api/extract.
export const StreamLine = z.discriminatedUnion("type", [
  ProgressEvent,
  z.object({ type: z.literal("result"), case: CaseResult }),
  z.object({ type: z.literal("error"), message: z.string() }),
]);

export type Money = z.infer<typeof Money>;
export type IsoDate = z.infer<typeof IsoDate>;
export type DocType = z.infer<typeof DocType>;
export type DocumentArtifact = z.infer<typeof DocumentArtifact>;
export type SourceRef = z.infer<typeof SourceRef>;
export type EventKind = z.infer<typeof EventKind>;
export type ExtractedEvent = z.infer<typeof ExtractedEvent>;
export type CheckResult = z.infer<typeof CheckResult>;
export type InterestSegment = z.infer<typeof InterestSegment>;
export type PaymentMatch = z.infer<typeof PaymentMatch>;
export type ChainStep = z.infer<typeof ChainStep>;
export type ReconciliationResult = z.infer<typeof ReconciliationResult>;
export type MissingEvidenceFlag = z.infer<typeof MissingEvidenceFlag>;
export type Letter = z.infer<typeof Letter>;
export type RecoveryDossier = z.infer<typeof RecoveryDossier>;
export type CaseResult = z.infer<typeof CaseResult>;
export type ProgressStep = z.infer<typeof ProgressStep>;
export type ProgressEvent = z.infer<typeof ProgressEvent>;
export type StreamLine = z.infer<typeof StreamLine>;

export const DISCLAIMER =
  "Evidence preparation and reconciliation tool. Review with your CA or advocate before sending or filing. Not legal advice.";
