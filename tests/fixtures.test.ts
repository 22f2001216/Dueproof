import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CaseResult, StreamLine } from "../src/contracts";

const read = (p: string) => readFileSync(new URL(`../fixtures/${p}`, import.meta.url), "utf8");
const paise = (m: string) => Math.round(Number(m) * 100); // exact for 2-decimal strings in this range

describe("demo fixtures", () => {
  const demo = CaseResult.parse(JSON.parse(read("case.demo.json")));

  it("matches the golden totals in PLAN.md section 5", () => {
    expect(demo.totals).toEqual({
      principal: "652400.00", interest: "32196.70", recoverable: "684596.70",
      currentAnnualRate: "18.75", evidenceCompleteness: 92,
    });
    expect(demo.documents).toHaveLength(15);
    expect(demo.missing).toHaveLength(2);
    expect(demo.invoices.map((i) => i.status)).toEqual(["cleared_net_of_tds", "partial", "unpaid", "unpaid", "unpaid"]);
  });

  it("totals equal the sum of invoice values", () => {
    const sum = (k: "outstanding" | "interest") => demo.invoices.reduce((a, i) => a + paise(i[k]), 0);
    expect(sum("outstanding")).toBe(paise(demo.totals.principal));
    expect(sum("interest")).toBe(paise(demo.totals.interest));
  });

  it("interest segments add up to each invoice's interest within a paisa per segment", () => {
    for (const inv of demo.invoices) {
      const segSum = inv.interestSegments.reduce((a, s) => a + paise(s.interest), 0);
      expect(Math.abs(segSum - paise(inv.interest))).toBeLessThanOrEqual(inv.interestSegments.length);
    }
  });

  it("every source points at a real document", () => {
    const ids = new Set(demo.documents.map((d) => d.id));
    for (const e of demo.events) expect(ids.has(e.source.docId)).toBe(true);
  });

  it("progress stream parses and ends at 100", () => {
    const lines = read("progress.demo.ndjson").trim().split("\n").map((l) => StreamLine.parse(JSON.parse(l)));
    const last = lines.at(-1);
    expect(last?.type === "progress" && last.step === "done" && last.pct === 100).toBe(true);
  });
});
