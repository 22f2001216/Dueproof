import type {
  CaseResult,
  DocType,
  EventKind,
  IsoDate,
  Money,
  ReconciliationResult,
} from "@/contracts";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const inrIntFormatter = new Intl.NumberFormat("en-IN");

/**
 * Formats a Money string ("86000.00") as Indian Rupees with paise ("₹86,000.00").
 * Splits integer and fractional parts so no floating-point arithmetic occurs.
 */
export function formatINR(amount: Money | string): string {
  const trimmed = amount.trim();
  const match = /^(-)?(\d+)\.(\d{2})$/.exec(trimmed);
  if (!match) {
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? inrFormatter.format(parsed) : trimmed;
  }
  const [, sign, intPart, decPart] = match;
  const formattedInt = inrIntFormatter.format(BigInt(intPart));
  return `${sign ?? ""}₹${formattedInt}.${decPart}`;
}

/**
 * Formats an ISO date string ("2026-12-10") as "10 Dec 2026" without timezone drift.
 */
export function formatDate(iso: IsoDate | string | null | undefined): string {
  if (!iso) return "Not set";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return iso;
  const [, year, monthStr, dayStr] = match;
  const monthIdx = Number(monthStr) - 1;
  const monthName = MONTHS[monthIdx];
  if (!monthName) return iso;
  return `${Number(dayStr)} ${monthName} ${year}`;
}

/**
 * Short date for dense timeline labels ("10 Jul").
 */
export function formatShortDate(iso: IsoDate | string | null | undefined): string {
  if (!iso) return "Not set";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return iso;
  const [, , monthStr, dayStr] = match;
  const monthName = MONTHS[Number(monthStr) - 1];
  if (!monthName) return iso;
  return `${Number(dayStr)} ${monthName}`;
}

export function shortHash(sha256: string): string {
  return sha256.slice(0, 8);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function truncateMiddle(filename: string, maxLength = 26): string {
  if (filename.length <= maxLength) return filename;
  const dotIdx = filename.lastIndexOf(".");
  const ext = dotIdx > 0 ? filename.slice(dotIdx) : "";
  const available = maxLength - ext.length - 1;
  if (available < 8) {
    return `${filename.slice(0, maxLength - 1)}…`;
  }
  const head = Math.ceil(available * 0.62);
  const tail = available - head;
  const stem = dotIdx > 0 ? filename.slice(0, dotIdx) : filename;
  return `${stem.slice(0, head)}…${stem.slice(stem.length - tail)}${ext}`;
}

export function formatDocType(docType: DocType): string {
  const map: Record<DocType, string> = {
    udyam: "Udyam certificate",
    purchase_order: "Purchase order",
    whatsapp_order: "WhatsApp order screenshot",
    tax_invoice: "Tax invoice",
    delivery_challan: "Delivery challan",
    lorry_receipt: "Lorry receipt",
    bank_statement: "Bank statement",
    email: "Email thread",
    whatsapp_chat: "WhatsApp chat export",
  };
  return map[docType];
}

export function formatEventKind(kind: EventKind): string {
  const map: Record<EventKind, string> = {
    udyam_registration: "Udyam registration",
    order_placed: "Order placed",
    invoice_issued: "Invoice issued",
    goods_delivered: "Goods delivered",
    written_objection: "Written objection",
    objection_removed: "Objection removed",
    written_acceptance: "Written acceptance",
    payment_received: "Payment received",
    acknowledgement_of_debt: "Possible acknowledgement of debt",
    reminder_sent: "Payment reminder",
  };
  return map[kind];
}

/**
 * Reads the total claim for an invoice directly from CaseResult (dossier.odrRows)
 * without computing money in the UI.
 */
export function getInvoiceTotalClaim(
  caseResult: CaseResult,
  inv: ReconciliationResult
): string | null {
  const row = caseResult.dossier.odrRows.find((r) => r.invoiceNo === inv.invoiceNo);
  if (row?.totalClaim) return row.totalClaim;
  if (inv.outstanding === "0.00" && inv.interest === "0.00") return "0.00";
  if (inv.interest === "0.00") return inv.outstanding;
  if (inv.outstanding === "0.00") return inv.interest;
  return null;
}

export function getInvoiceSortValue(
  caseResult: CaseResult,
  inv: ReconciliationResult
): number {
  const claim = getInvoiceTotalClaim(caseResult, inv);
  if (claim !== null) return Number(claim);
  return Number(inv.outstanding);
}

