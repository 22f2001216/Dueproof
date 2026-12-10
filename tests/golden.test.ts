// Golden case: PLAN.md section 5, values typed in by hand (not read from case.demo.json).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CaseResult, StreamLine } from "../src/contracts";
import { buildCase, demoProgress, parseBankCsv } from "../src/engine";

const root = (p: string) => new URL(`../${p}`, import.meta.url);
const extraction = JSON.parse(readFileSync(root("fixtures/extraction.demo.json"), "utf8"));
const csv = readFileSync(root("demo-pack/12_Bank_Statement_01Jun-10Dec-2026.csv"), "utf8");
const result = buildCase({ ...extraction, statements: [parseBankCsv("doc-12", csv)] });
const inv = (n: string) => result.invoices.find((i) => i.invoiceNo === `SGP/26-27/${n}`)!;

describe("golden case (PLAN.md section 5)", () => {
  it("is a valid CaseResult", () => {
    expect(() => CaseResult.parse(result)).not.toThrow();
  });

  it("totals", () => {
    expect(result.totals).toEqual({
      principal: "652400.00", interest: "32196.70", recoverable: "684596.70",
      currentAnnualRate: "18.75", evidenceCompleteness: 92,
    });
  });

  it.each([
    ["101", true, 60, 45, "2026-06-12", "2026-07-27", "cleared_net_of_tds", "0.00", 0, "0.00"],
    ["102", true, 60, 45, "2026-06-27", "2026-08-11", "partial", "86000.00", 121, "4946.93"],
    ["103", true, 60, 45, "2026-07-10", "2026-08-24", "unpaid", "177000.00", 108, "9096.35"],
    ["104", true, 60, 45, "2026-07-24", "2026-09-07", "unpaid", "295000.00", 94, "13212.98"],
    ["105", false, null, 15, "2026-08-07", "2026-08-22", "unpaid", "94400.00", 110, "4940.44"],
  ])("invoice %s", (n, written, agreed, applied, accepted, due, status, outstanding, overdue, interest) => {
    const r = inv(n);
    expect(r.writtenAgreement).toBe(written);
    expect(r.agreedDays).toBe(agreed);
    expect(r.appliedDays).toBe(applied);
    expect(r.acceptanceDate).toBe(accepted);
    expect(r.acceptanceBasis).toBe("deemed_no_objection");
    expect(r.dueDate).toBe(due);
    expect(r.status).toBe(status);
    expect(r.outstanding).toBe(outstanding);
    expect(r.overdueDays).toBe(overdue);
    expect(r.interest).toBe(interest);
  });

  it("101 is net of 2% TDS on the taxable value, 102 is a genuine partial", () => {
    expect(inv("101").payments).toEqual([{ eventId: expect.any(String), date: "2026-07-20", credited: "116000.00", verdict: "net_of_tds",
      tds: { rate: "2", base: "100000.00", amount: "2000.00", section: "Sec 393 (formerly 194C)" } }]);
    expect(inv("102").payments.map((p) => [p.date, p.credited, p.verdict])).toEqual([["2026-08-10", "150000.00", "partial"]]);
  });

  const SEGMENTS: Record<string, string[]> = { // from|to|days|bank|annual|opening|interest|rest
    "102": ["2026-08-12|2026-09-11|31|5.50|16.50|86000.00|1205.18|y", "2026-09-12|2026-10-06|25|5.50|16.50|87205.18|985.54|n",
      "2026-10-07|2026-10-11|5|5.75|17.25|87205.18|206.07|y", "2026-10-12|2026-11-11|31|5.75|17.25|88396.78|1295.07|y",
      "2026-11-12|2026-12-03|22|5.75|17.25|89691.86|932.55|n", "2026-12-04|2026-12-10|7|6.25|18.75|89691.86|322.52|n"],
    "103": ["2026-08-25|2026-09-24|31|5.50|16.50|177000.00|2480.42|y", "2026-09-25|2026-10-06|12|5.50|16.50|179480.42|973.62|n",
      "2026-10-07|2026-10-24|18|5.75|17.25|179480.42|1526.81|y", "2026-10-25|2026-11-24|31|5.75|17.25|181980.86|2666.14|y",
      "2026-11-25|2026-12-03|9|5.75|17.25|184647.00|785.38|n", "2026-12-04|2026-12-10|7|6.25|18.75|184647.00|663.97|n"],
    "104": ["2026-09-08|2026-10-06|29|5.50|16.50|295000.00|3867.33|n", "2026-10-07|2026-10-07|1|5.75|17.25|295000.00|139.42|y",
      "2026-10-08|2026-11-07|31|5.75|17.25|299006.75|4380.65|y", "2026-11-08|2026-12-03|26|5.75|17.25|303387.40|3727.92|n",
      "2026-12-04|2026-12-07|4|6.25|18.75|303387.40|623.40|y", "2026-12-08|2026-12-10|3|6.25|18.75|307738.72|474.25|n"],
    "105": ["2026-08-23|2026-09-22|31|5.50|16.50|94400.00|1322.89|y", "2026-09-23|2026-10-06|14|5.50|16.50|95722.89|605.81|n",
      "2026-10-07|2026-10-22|16|5.75|17.25|95722.89|723.82|y", "2026-10-23|2026-11-22|31|5.75|17.25|97052.52|1421.89|y",
      "2026-11-23|2026-12-03|11|5.75|17.25|98474.41|511.93|n", "2026-12-04|2026-12-10|7|6.25|18.75|98474.41|354.10|n"],
  };
  it.each(Object.keys(SEGMENTS))("interest segments for %s match to the paisa", (n) => {
    const got = inv(n).interestSegments.map((s) =>
      [s.from, s.to, s.days, s.bankRate, s.annualRate, s.openingBalance, s.interest, s.restAtEnd ? "y" : "n"].join("|"));
    expect(got).toEqual(SEGMENTS[n]);
  });

  it("chain: only 103 delivery and 105 order are weak", () => {
    const weak = result.invoices.flatMap((r) => r.chain.filter((c) => c.status !== "proven").map((c) => `${r.invoiceNo} ${c.step} ${c.status}`));
    expect(weak).toEqual(["SGP/26-27/103 delivery weak", "SGP/26-27/105 order weak"]);
  });

  it("exactly two missing-evidence flags", () => {
    expect(result.missing.map((m) => [m.invoiceNo, m.severity])).toEqual([["SGP/26-27/103", "critical"], ["SGP/26-27/105", "attention"]]);
  });

  it("eligibility all passes and parties come from the documents", () => {
    expect(result.eligibility.map((c) => c.result)).toEqual(["pass", "pass", "pass", "pass", "pass"]);
    expect(result.supplier).toEqual({ name: "Shree Ganesh Precision Works", udyamNo: "UDYAM-MH-26-0048213", udyamDate: "2024-03-12",
      classification: "Micro", gstin: "27AAFFS4821M1ZQ" });
    expect(result.buyer).toEqual({ name: "Vardhan Auto Systems Pvt Ltd", gstin: "27AAACV7710R1Z5", address: "Chakan, Pune, Maharashtra" });
  });

  it("other customers' credits attach to nothing and stay out of events", () => {
    const narrations = result.events.filter((e) => e.kind === "payment_received").map((e) => e.fields.narration);
    expect(narrations).toEqual(["NEFT CR VARDHAN AUTO SYSTEMS SGP/26-27/101", "RTGS CR VARDHAN AUTO SYSTEMS PART PMT INV 102"]);
  });

  it("demand letter carries the total and the disclaimer", () => {
    const t2 = result.dossier.letters.find((l) => l.tier === 2)!;
    expect(t2.subject).toContain("₹6,84,596.70");
    for (const l of result.dossier.letters) expect(l.bodyMarkdown).toContain(result.dossier.disclaimer);
    expect(result.dossier.odrRows.map((r) => r.totalClaim)).toEqual(["90946.93", "186096.35", "308212.98", "99340.44"]);
  });

  // The UI's fixtures are snapshots of engine output: `npm test -- -u` regenerates them.
  it("fixtures/case.demo.json is current engine output", async () => {
    await expect(JSON.stringify(result, null, 2) + "\n").toMatchFileSnapshot("../fixtures/case.demo.json");
  });

  it("fixtures/progress.demo.ndjson is current and valid", async () => {
    const lines = demoProgress(result.documents);
    lines.forEach((l) => StreamLine.parse(l));
    expect(lines.at(-1)).toMatchObject({ step: "done", pct: 100 });
    await expect(lines.map((l) => JSON.stringify(l)).join("\n") + "\n").toMatchFileSnapshot("../fixtures/progress.demo.ndjson");
  });
});
