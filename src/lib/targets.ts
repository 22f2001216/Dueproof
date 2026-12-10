import type { ChainStep } from "@/contracts";

export type TraceableTarget =
  | { kind: "summary-eligibility" }
  | { kind: "summary-principal" }
  | { kind: "summary-interest" }
  | { kind: "summary-recoverable" }
  | { kind: "summary-evidence" }
  | { kind: "invoice-interest"; invoiceNo: string }
  | { kind: "invoice-outstanding"; invoiceNo: string }
  | { kind: "invoice-gross"; invoiceNo: string }
  | { kind: "invoice-total"; invoiceNo: string }
  | { kind: "invoice-status"; invoiceNo: string }
  | { kind: "invoice-due-date"; invoiceNo: string }
  | { kind: "invoice-acceptance-date"; invoiceNo: string }
  | { kind: "invoice-delivery-date"; invoiceNo: string }
  | { kind: "invoice-date"; invoiceNo: string }
  | { kind: "chain-step"; invoiceNo: string; step: ChainStep["step"] }
  | { kind: "check"; checkId: string; invoiceNo?: string }
  | { kind: "document"; docId: string }
  | { kind: "plan-claim"; payDate: string }
  | { kind: "plan-tax"; payDate: string };
