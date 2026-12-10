// What Claude returns per document. Field names are fixed to the keys the engine reads, so a
// renamed key cannot silently fall back to a default rule (tests/extract.test.ts checks this).
import { z } from "zod";
import { DocType, EventKind, IsoDate, Money } from "../contracts";

export const FIELD_KEYS = [
  "enterpriseName", "classification", "majorActivity", "nic2", "nic5",
  "buyerName", "buyerAddress", "paymentTermDays", "nature", "orderDate",
  "itemCode", "qty", "rate", "taxableValue", "gst", "sac", "supplierGstin",
  "channel", "from", "strength",
] as const;
type FieldKey = (typeof FIELD_KEYS)[number];

const str = z.string().nullable();
const digits = z.string().regex(/^\d+$/).nullable();
// Values the engine does arithmetic or exact matching on get a strict format; everything else is free text.
const FORMAT: Partial<Record<FieldKey, z.ZodType<string | null>>> = {
  paymentTermDays: digits, qty: digits, rate: z.string().regex(/^\d+(\.\d+)?$/).nullable(),
  taxableValue: Money.nullable(), gst: Money.nullable(),
};

export const StageAEvent = z.object({
  kind: EventKind,
  date: IsoDate.nullable(),
  amount: Money.nullable(),
  refs: z.object({ poNo: str, invoiceNo: str, udyamNo: str, gstin: str }),
  fields: z.object(Object.fromEntries(FIELD_KEYS.map((k) => [k, FORMAT[k] ?? str])) as Record<FieldKey, typeof str>),
  source: z.object({ page: z.number().int().nullable(), line: z.number().int().nullable(), excerpt: z.string() }),
});

export const StageAOutput = z.object({ docType: DocType, events: z.array(StageAEvent) });
export type StageAOutput = z.infer<typeof StageAOutput>;
