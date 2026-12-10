// Upload -> hash check -> Stage A read per file -> excerpt verification -> engine. Emits StreamLine NDJSON objects.
import { createHash } from "node:crypto";
import type { DocType, DocumentArtifact, ExtractedEvent, ProgressStep, StreamLine } from "../contracts";
import { buildCase, parseBankCsv } from "../engine";
import type { StageAOutput } from "./schema";
import { documentText, locate, type DocText } from "./verify";

export type UploadedFile = { name: string; bytes: Uint8Array; clientSha256: string };
export type Reader = (file: UploadedFile, signal?: AbortSignal) => Promise<StageAOutput>;

const MIME: Record<string, string> = {
  pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
  csv: "text/csv", eml: "message/rfc822", txt: "text/plain",
};
export const mimeOf = (name: string) => MIME[name.toLowerCase().split(".").pop() ?? ""] ?? null;

const GROUP: Record<DocType, DocumentArtifact["group"]> = {
  udyam: "udyam", purchase_order: "orders", whatsapp_order: "orders", tax_invoice: "invoices",
  delivery_challan: "delivery", lorry_receipt: "delivery", bank_statement: "bank", email: "comms", whatsapp_chat: "comms",
};
// Event ids follow the chain (registration, orders, invoices, deliveries), then everything else by date.
const RANK: Partial<Record<ExtractedEvent["kind"], number>> = { udyam_registration: 0, order_placed: 1, invoice_issued: 2, goods_delivered: 3 };
const CONCURRENCY = 5;
const MARKER = "SYNTHETIC DEMO DOCUMENT";

export async function* runExtraction(files: UploadedFile[], read: Reader, asOf: string, signal?: AbortSignal): AsyncGenerator<StreamLine> {
  const sorted = [...files].sort((a, b) => a.name.localeCompare(b.name));
  const total = sorted.length * 2 + 7;
  let n = 0;
  const progress = (step: ProgressStep, message: string, docId: string | null = null): StreamLine =>
    ({ type: "progress", step, docId, message, pct: Math.round((100 * ++n) / total) });

  const docs: DocumentArtifact[] = [];
  const texts = new Map<string, DocText | null>();
  for (const [i, f] of sorted.entries()) {
    const id = `doc-${String(i + 1).padStart(2, "0")}`;
    const sha256 = createHash("sha256").update(f.bytes).digest("hex");
    if (sha256 !== f.clientSha256) {
      yield { type: "error", message: `${f.name} changed between your browser and the server (fingerprint mismatch). Upload it again.` };
      return;
    }
    const text = await documentText(f.name, f.bytes);
    texts.set(id, text);
    docs.push({ id, filename: f.name, mime: mimeOf(f.name) ?? "application/octet-stream", bytes: f.bytes.length, sha256,
      docType: "bank_statement", group: "bank", textLayer: text !== null, status: text ? "parsed" : "needs_review" });
    yield progress("hashing", `Fingerprinting ${f.name}`, id);
  }

  const raw: { doc: DocumentArtifact; ev: StageAOutput["events"][number] }[] = [];
  const statements = [];
  const failures: string[] = [];
  for (let i = 0; i < sorted.length; i += CONCURRENCY) {
    if (signal?.aborted) return; // client went away: start no more billed reads
    const batch = sorted.slice(i, i + CONCURRENCY).map((f, j) => ({ f, doc: docs[i + j] }));
    const outs = await Promise.all(batch.map(({ f, doc }) =>
      doc.mime === "text/csv" ? Promise.resolve(null) : read(f, signal).catch((e: unknown) => e instanceof Error ? e : new Error(String(e)))));
    for (const [j, { f, doc }] of batch.entries()) {
      const out = outs[j];
      if (out === null) { // bank CSV is parsed in code, never by the model
        try { statements.push(parseBankCsv(doc.id, new TextDecoder().decode(f.bytes))); }
        catch (e) { doc.status = "failed"; failures.push(`${f.name}: ${e instanceof Error ? e.message : e}`); }
      } else if (out instanceof Error) { doc.status = "failed"; failures.push(`${f.name}: ${out.message}`); }
      else {
        doc.docType = out.docType;
        doc.group = GROUP[out.docType];
        for (const ev of out.events) raw.push({ doc, ev });
      }
      yield progress("reading", doc.status === "failed" ? `Could not read ${f.name}` : `Read ${f.name}`, doc.id);
    }
  }

  if (docs.every((d) => d.status === "failed" || d.mime === "text/csv") && docs.some((d) => d.mime !== "text/csv")) {
    yield { type: "error", message: `No document could be read. ${failures[0]}` };
    return;
  }
  yield progress("verifying", "Checking every excerpt against its file");
  raw.sort((a, b) => (RANK[a.ev.kind] ?? 9) - (RANK[b.ev.kind] ?? 9) || (a.ev.date ?? "").localeCompare(b.ev.date ?? "") || a.doc.id.localeCompare(b.doc.id));
  const events: ExtractedEvent[] = raw.map(({ doc, ev }, i) => {
    const text = texts.get(doc.id);
    const found = text ? locate(text, ev.source.excerpt) : { page: ev.source.page, line: ev.source.line, verified: false };
    const fields = Object.fromEntries(Object.entries(ev.fields).filter((kv): kv is [string, string] => kv[1] !== null));
    return { id: `ev-${String(i + 1).padStart(2, "0")}`, kind: ev.kind, date: ev.date, amount: ev.amount, refs: ev.refs, fields,
      source: { docId: doc.id, page: found.page, line: found.line, excerpt: ev.source.excerpt, verified: found.verified } };
  });

  // Synthetic only when the files say so themselves.
  const synthetic = [...texts.values()].some((t) => t && ("pages" in t ? t.pages : t.lines).some((s) => s.includes(MARKER)));
  for (const [step, message] of [["linking", "Linking orders, invoices, deliveries and payments"], ["eligibility", "Running eligibility checks"],
    ["reconciling", "Reconciling payments and TDS"], ["interest", "Calculating Section 16 interest"], ["dossier", "Drafting the recovery pack"]] as const)
    yield progress(step, message);
  try {
    const result = buildCase({ asOf, synthetic, documents: docs, events, statements });
    yield progress("done", "Case ready");
    yield { type: "result", case: result };
  } catch (e) {
    yield { type: "error", message: e instanceof Error ? e.message : String(e) };
  }
}

export function ndjsonResponse(lines: AsyncIterable<StreamLine> | Iterable<StreamLine>): Response {
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(c) {
      for await (const l of lines) c.enqueue(enc.encode(JSON.stringify(l) + "\n"));
      c.close();
    },
  });
  return new Response(body, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } });
}
