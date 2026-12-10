import type { SourceRef } from "../contracts";
import { money } from "./money";

export type BankCredit = { date: string; narration: string; amount: string; source: SourceRef };
export type BankStatement = { docId: string; from: string; to: string; closing: SourceRef; credits: BankCredit[] };

/**
 * Bank CSV (date, narration, debit, credit, balance) is parsed by code, not the model.
 * Opening and closing balance rows give the covered period, which proves non-payment.
 * shortcut: plain comma split, no quoted fields; switch to a CSV parser for real bank exports.
 */
export function parseBankCsv(docId: string, text: string): BankStatement {
  const rows = text.split(/\r?\n/).map((raw, i) => ({ raw, line: i + 1, c: raw.split(",") })).slice(1).filter((r) => r.raw.trim());
  if (!rows.length) throw new Error(`Bank statement ${docId} has no rows`);
  const ref = (r: (typeof rows)[number]): SourceRef => ({ docId, page: null, line: r.line, excerpt: r.raw, verified: true });
  const opening = rows.find((r) => /opening balance/i.test(r.c[1])) ?? rows[0];
  const closing = rows.find((r) => /closing balance/i.test(r.c[1])) ?? rows[rows.length - 1];
  return {
    docId, from: opening.c[0].trim(), to: closing.c[0].trim(), closing: ref(closing),
    credits: rows.filter((r) => r.c[3]?.trim()).map((r) => ({ date: r.c[0].trim(), narration: r.c[1].trim(), amount: money(r.c[3].trim()), source: ref(r) })),
  };
}
