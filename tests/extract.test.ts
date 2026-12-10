// Stage A plumbing, proven offline: the model is replaced by the recorded extraction, everything else is real.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { StreamLine } from "../src/contracts";
import { FIELD_KEYS, StageAOutput } from "../src/extract/schema";
import { documentText, locate } from "../src/extract/verify";
import { runExtraction, type Reader, type UploadedFile } from "../src/extract/pipeline";
import { GET } from "../src/app/api/demo/route";
import { GET as demoFile } from "../src/app/api/demo/files/[name]/route";

const root = (p: string) => new URL(`../${p}`, import.meta.url);
const ex = JSON.parse(readFileSync(root("fixtures/extraction.demo.json"), "utf8"));
const golden = JSON.parse(readFileSync(root("fixtures/case.demo.json"), "utf8"));
const docOf = (id: string) => ex.documents.find((d: any) => d.id === id);
const bytesOf = (filename: string) => new Uint8Array(readFileSync(root(`demo-pack/${filename}`)));

describe("Stage A schema", () => {
  it("names every field the engine reads, and every field the recording uses", () => {
    const engine = readdirSync(root("src/engine")).map((f) => readFileSync(root(`src/engine/${f}`), "utf8")).join("\n");
    const read = [...engine.matchAll(/fields\.([a-zA-Z]+)/g)].map((m) => m[1]);
    const recorded = ex.events.flatMap((e: any) => Object.keys(e.fields));
    expect(FIELD_KEYS).toEqual(expect.arrayContaining([...new Set([...read, ...recorded])]));
  });
  it("rejects values the engine would misread, so a bad read fails loudly", () => {
    const ev = (fields: Record<string, string | null>) => ({ docType: "tax_invoice", events: [{ kind: "invoice_issued", date: null, amount: null,
      refs: { poNo: null, invoiceNo: null, udyamNo: null, gstin: null },
      fields: { ...Object.fromEntries(FIELD_KEYS.map((k) => [k, null])), ...fields }, source: { page: 1, line: null, excerpt: "x" } }] });
    expect(StageAOutput.safeParse(ev({ paymentTermDays: "60", taxableValue: "100000.00", gst: "18000.00", qty: "800", rate: "125" })).success).toBe(true);
    for (const bad of [{ paymentTermDays: "60 days" }, { taxableValue: "1,00,000.00" }, { gst: "18000" }, { qty: "1200 pcs" }] as Record<string, string>[])
      expect(StageAOutput.safeParse(ev(bad)).success, JSON.stringify(bad)).toBe(false);
  });
});

describe("excerpt verifier on the real demo pack", () => {
  it.each(ex.events.filter((e: any) => docOf(e.source.docId).textLayer) as any[])("$id is found where recorded", async (e) => {
    const d = docOf(e.source.docId);
    const text = await documentText(d.filename, bytesOf(d.filename));
    expect(locate(text!, e.source.excerpt)).toEqual({ page: e.source.page, line: e.source.line, verified: true });
  });
  it("scans have no text layer, and a made-up excerpt does not verify", async () => {
    expect(await documentText("10_LR_for_INV-102_scan.jpg", bytesOf("10_LR_for_INV-102_scan.jpg"))).toBeNull();
    const inv = await documentText("06_INV_SGP-26-27-103.pdf", bytesOf("06_INV_SGP-26-27-103.pdf"));
    expect(locate(inv!, "Total Invoice Value 1,77,001.00").verified).toBe(false);
  });
});

// The recorded output, reshaped as the model returns it: no ids, no verification, all field keys present.
const fakeModel = async (file: UploadedFile): Promise<StageAOutput> => {
  const d = ex.documents.find((x: any) => x.filename === file.name);
  const scan = !d.textLayer;
  return {
    docType: d.docType,
    events: ex.events.filter((e: any) => e.source.docId === d.id).map((e: any) => ({
      kind: e.kind, date: e.date, amount: e.amount, refs: e.refs,
      fields: Object.fromEntries(FIELD_KEYS.map((k) => [k, e.fields[k] ?? null])),
      source: { page: scan ? e.source.page : null, line: scan ? e.source.line : null, excerpt: e.source.excerpt },
    })),
  } as StageAOutput;
};
const upload = (): UploadedFile[] => ex.documents.map((d: any) => ({ name: d.filename, bytes: bytesOf(d.filename), clientSha256: d.sha256 }));
const collect = async (it: AsyncIterable<StreamLine>) => { const out: StreamLine[] = []; for await (const l of it) out.push(StreamLine.parse(l)); return out; };

describe("extraction pipeline", () => {
  it("turns the recorded model output for the 15 files into the golden case", async () => {
    const lines = await collect(runExtraction(upload(), fakeModel, "2026-12-10"));
    expect(lines.filter((l) => l.type === "error")).toEqual([]);
    const last = lines.at(-1)!;
    expect(last.type).toBe("result");
    expect(last.type === "result" && last.case).toEqual(golden);
  });
  it("stops with an error line when the bytes are not the bytes the browser hashed", async () => {
    const files = upload();
    files[3].clientSha256 = "0".repeat(64);
    const lines = await collect(runExtraction(files, fakeModel, "2026-12-10"));
    expect(lines.at(-1)).toMatchObject({ type: "error" });
    expect(lines.some((l) => l.type === "result")).toBe(false);
  });
  it("says why reading failed when no document could be read", async () => {
    const broken = async (): Promise<StageAOutput> => { throw new Error("Could not resolve authentication method"); };
    const lines = await collect(runExtraction(upload(), broken, "2026-12-10"));
    expect(lines.at(-1)).toMatchObject({ type: "error", message: expect.stringContaining("authentication") });
  });
  it("marks an unreadable CSV as failed instead of breaking the stream", async () => {
    const files = [...upload(), { name: "99_notes.csv", bytes: new TextEncoder().encode("hello"), clientSha256: "" }];
    files[15].clientSha256 = (await import("node:crypto")).createHash("sha256").update(files[15].bytes).digest("hex");
    const last = (await collect(runExtraction(files, fakeModel, "2026-12-10"))).at(-1)!;
    expect(last.type === "result" && last.case.documents.find((d) => d.filename === "99_notes.csv")?.status).toBe("failed");
  });
  it("reports a missing Udyam certificate as an error line, not a crash", async () => {
    const lines = await collect(runExtraction(upload().slice(1), fakeModel, "2026-12-10"));
    expect(lines.at(-1)).toMatchObject({ type: "error", message: expect.stringContaining("Udyam") });
  });
});

describe("/api/demo", () => {
  it("streams valid NDJSON ending in the golden case", async () => {
    const res = await GET();
    expect(res.headers.get("content-type")).toContain("application/x-ndjson");
    const lines = (await res.text()).trim().split("\n").map((l) => StreamLine.parse(JSON.parse(l)));
    expect(lines.at(-1)).toEqual({ type: "result", case: golden });
    expect(lines.filter((l) => l.type === "progress").length).toBeGreaterThan(15);
  });
});

describe("cancel", () => {
  it("stops starting model reads once the request is aborted, and passes the signal to each read", async () => {
    const ctl = new AbortController();
    const seen: (AbortSignal | undefined)[] = [];
    const reader: Reader = async (f, signal) => {
      seen.push(signal);
      ctl.abort();
      return fakeModel(f);
    };
    const lines = await collect(runExtraction(upload(), reader, "2026-12-10", ctl.signal));
    expect(seen.length).toBe(5); // the first batch was already in flight
    expect(seen.every((s) => s === ctl.signal)).toBe(true);
    expect(lines.some((l) => l.type === "result")).toBe(false);
  });
});

describe("demo originals route", () => {
  const get = (name: string) => demoFile(new Request("http://x"), { params: Promise.resolve({ name }) });
  it("serves a demo-pack file whose bytes match the manifest hash", async () => {
    const doc = ex.documents.find((d: any) => d.filename === "05_INV_SGP-26-27-102.pdf");
    const res = await get(doc.filename);
    expect(res.status).toBe(200);
    const hash = (await import("node:crypto")).createHash("sha256").update(new Uint8Array(await res.arrayBuffer())).digest("hex");
    expect(hash).toBe(doc.sha256);
  });
  it("refuses anything not in the demo manifest", async () => {
    expect((await get("../package.json")).status).toBe(404);
    expect((await get("..%2Ffixtures%2Fextraction.demo.json")).status).toBe(404);
    expect((await get("nope.pdf")).status).toBe(404);
  });
});
