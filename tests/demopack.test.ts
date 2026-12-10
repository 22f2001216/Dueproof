// The demo pack is evidence: every file must hash to its manifest entry, and every
// line-cited excerpt must sit on the cited line of the real file.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const root = (p: string) => new URL(`../${p}`, import.meta.url);
const ex = JSON.parse(readFileSync(root("fixtures/extraction.demo.json"), "utf8"));
const norm = (s: string) => s.replace(/\s+/g, " ").trim();

describe("demo pack matches the recorded extraction", () => {
  it.each(ex.documents as any[])("$id hash and size", (d) => {
    const buf = readFileSync(root(`demo-pack/${d.filename}`));
    expect([buf.length, createHash("sha256").update(buf).digest("hex")]).toEqual([d.bytes, d.sha256]);
  });

  it("line-cited excerpts are on that line", () => {
    const cited = ex.events.filter((e: any) => e.source.line !== null);
    expect(cited.length).toBeGreaterThan(0);
    for (const e of cited) {
      const doc = ex.documents.find((d: any) => d.id === e.source.docId);
      const line = readFileSync(root(`demo-pack/${doc.filename}`), "utf8").split(/\r?\n/)[e.source.line - 1];
      expect(norm(line ?? ""), e.id).toContain(norm(e.source.excerpt));
    }
  });
});
