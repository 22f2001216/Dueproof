// Buyer-side leverage: what waiting costs the buyer. Expected tax figures worked by hand from PLAN section 5.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildCase, parseBankCsv } from "../src/engine";
import { actionPlan, projectClaim, taxYearEnd, buyerTaxHit } from "../src/engine/leverage";

const root = (p: string) => new URL(`../${p}`, import.meta.url);
const extraction = JSON.parse(readFileSync(root("fixtures/extraction.demo.json"), "utf8"));
const csv = readFileSync(root("demo-pack/12_Bank_Statement_01Jun-10Dec-2026.csv"), "utf8");
const c = buildCase({ ...extraction, statements: [parseBankCsv("doc-12", csv)] });

describe("projectClaim", () => {
  it("reproduces the header totals to the paisa on the as-of date", () => {
    const p = projectClaim(c, c.asOf);
    expect(p).toMatchObject({ principal: "652400.00", interest: "32196.70", recoverable: "684596.70", extraInterest: "0.00" });
  });

  it("never falls as the pay date moves later", () => {
    let prev = 0;
    for (let d = 0; d <= 200; d += 7) {
      const day = new Date(Date.parse(`${c.asOf}T00:00:00Z`) + d * 864e5).toISOString().slice(0, 10);
      const r = Number(projectClaim(c, day).recoverable);
      expect(r).toBeGreaterThanOrEqual(prev);
      prev = r;
    }
  });
});

describe("buyerTaxHit", () => {
  it("finds the April-March tax year end", () => {
    expect(taxYearEnd("2026-12-10")).toBe("2027-03-31");
    expect(taxYearEnd("2027-03-31")).toBe("2027-03-31");
    expect(taxYearEnd("2027-04-01")).toBe("2028-03-31");
  });

  it("is zero when paid by the tax year end", () => {
    const t = buyerTaxHit(c, "2027-03-31");
    expect(t.yearEnd).toBe("2027-03-31");
    expect(t.deferredDeduction).toBe("0.00");
    expect(t.extraTax).toBe("0.00");
  });

  it("defers the deduction on the taxable value only (GST is credited back, not expensed)", () => {
    const t = buyerTaxHit(c, "2027-04-01");
    // 86,000 x 2,00,000 / 2,36,000 + 1,50,000 + 2,50,000 + 80,000
    expect(t.deferredDeduction).toBe("552881.36");
    expect(t.rate).toBe("25.168");
    expect(t.extraTax).toBe("139149.18");
  });

  it("counts s.16 interest as never deductible (MSMED s.23)", () => {
    expect(buyerTaxHit(c, c.asOf).nonDeductibleInterest).toBe("32196.70");
  });
});

describe("actionPlan", () => {
  it("dates the three letters, the tax year end and the council deadline", () => {
    const plan = actionPlan(c);
    expect(plan.map((s) => [s.date, s.key])).toEqual([
      ["2026-12-10", "tier1"],
      ["2026-12-25", "tier2"],
      ["2027-01-09", "file"],
      ["2027-03-31", "taxYearEnd"],
      ["2027-04-09", "councilDecision"],
    ]);
    expect(plan.find((s) => s.key === "tier1")!.tier).toBe(1);
  });

  it("blocks filing on critical missing proof", () => {
    const file = actionPlan(c).find((s) => s.key === "file")!;
    expect(file.blockers).toEqual(c.missing.filter((m) => m.severity === "critical").map((m) => m.invoiceNo));
    expect(file.blockers.length).toBeGreaterThan(0);
  });
});

describe("letter 1", () => {
  it("puts the buyer's tax cost in rupees, as a deferral, with the rate labelled as an assumption", () => {
    const body = c.dossier.letters[0].bodyMarkdown;
    expect(body).toContain("31 Mar 2027");
    expect(body).toContain("₹5,52,881.36");
    expect(body).toContain("₹1,39,149.18");
    expect(body).toContain("25.168%");
  });
});

describe("working shown per invoice", () => {
  it("projection rows add up to the projected interest", () => {
    const p = projectClaim(c, "2027-04-01");
    expect(p.rows.length).toBeGreaterThan(0);
    const sum = p.rows.reduce((a, r) => a + Math.round(Number(r.interest) * 100), 0);
    expect((sum / 100).toFixed(2)).toBe(p.interest);
    expect(p.rows.every((r) => r.dueDate && r.outstanding !== "0.00")).toBe(true);
  });
  it("tax rows list the invoices in the tax year with their taxable share", () => {
    const t = buyerTaxHit(c, "2027-04-01");
    expect(t.rows.length).toBeGreaterThan(0);
    const sum = t.rows.reduce((a, r) => a + Math.round(Number(r.deferred) * 100), 0);
    expect(Math.abs(sum / 100 - Number(t.deferredDeduction))).toBeLessThanOrEqual(0.01 * t.rows.length);
    expect(buyerTaxHit(c, "2027-03-31").rows).toEqual([]);
  });
});
