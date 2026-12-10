// Unit tests for the engine's edge cases the golden case does not exercise.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { addDays, addMonths, buildCase, classifyCredit, inr, parseBankCsv, sec16Interest } from "../src/engine";

describe("dates", () => {
  it("addMonths counts from the original day and clamps to month end", () => {
    expect(addMonths("2026-08-31", 1)).toBe("2026-09-30");
    expect(addMonths("2026-08-31", 2)).toBe("2026-10-31"); // not 30 Oct from stepping
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
  });
  it("addDays crosses month and year in UTC", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
});

describe("sec16Interest", () => {
  it("6 days at 18.75% on 1,00,000 within one rest period = 308.22", () => {
    expect(sec16Interest("100000.00", "2026-12-03", "2026-12-09").interest).toBe("308.22");
  });
  it("rest dates come from S + k months when S is a 31st", () => {
    const segs = sec16Interest("100000.00", "2026-07-30", "2026-11-05").segments.filter((s) => s.restAtEnd).map((s) => s.to);
    expect(segs).toEqual(["2026-08-30", "2026-09-29", "2026-10-30"]);
  });
  it("nothing accrues on or before the due date", () => {
    expect(sec16Interest("1000.00", "2026-12-10", "2026-12-10")).toMatchObject({ interest: "0.00", overdueDays: 0, segments: [] });
  });
  it("throws before the first rate row", () => {
    expect(() => sec16Interest("1000.00", "2025-01-01", "2025-02-01")).toThrow(/bank rate/);
  });
});

describe("classifyCredit", () => {
  const base = { gross: "118000.00", taxable: "100000.00", panFourth: "F", nature: "job work" };
  it("full payment", () => expect(classifyCredit({ ...base, credit: "118000.00" })).toEqual({ verdict: "full", tds: null }));
  it("2% TDS for a firm on job work", () =>
    expect(classifyCredit({ ...base, credit: "116000.00" }).tds).toEqual({ rate: "2", base: "100000.00", amount: "2000.00", section: "Sec 393 (formerly 194C)" }));
  it("1% only for an individual or HUF payee", () => {
    expect(classifyCredit({ ...base, credit: "117000.00" }).verdict).toBe("partial");
    expect(classifyCredit({ ...base, panFourth: "P", credit: "117000.00" }).tds?.rate).toBe("1");
  });
  it("tolerates a rupee of rounding", () => expect(classifyCredit({ ...base, credit: "116000.80" }).verdict).toBe("net_of_tds"));
  it("a shortfall that is no TDS rate is partial", () => expect(classifyCredit({ ...base, credit: "100000.00" }).verdict).toBe("partial"));
});

describe("parseBankCsv", () => {
  const csv = "date,narration,debit,credit,balance\n2026-06-01,Opening balance,,,10.00\n2026-06-02,NEFT CR A,,5.00,15.00\n2026-06-03,DR B,2.00,,13.00\n2026-06-30,Closing balance,,,13.00\n";
  it("reads coverage and credits only, with line numbers", () => {
    const s = parseBankCsv("doc-x", csv);
    expect([s.from, s.to, s.closing.line]).toEqual(["2026-06-01", "2026-06-30", 5]);
    expect(s.credits).toEqual([{ date: "2026-06-02", narration: "NEFT CR A", amount: "5.00",
      source: { docId: "doc-x", page: null, line: 3, excerpt: "2026-06-02,NEFT CR A,,5.00,15.00", verified: true } }]);
  });
});

describe("inr", () => {
  it("Indian grouping with paise and no hidden spaces", () => {
    expect(inr("652400")).toBe("₹6,52,400.00");
    expect(inr("4946.93")).toBe("₹4,946.93");
  });
});

describe("buildCase legal branches the golden case does not reach", () => {
  const ex = JSON.parse(readFileSync(new URL("../fixtures/extraction.demo.json", import.meta.url), "utf8"));
  const csv = readFileSync(new URL("../demo-pack/12_Bank_Statement_01Jun-10Dec-2026.csv", import.meta.url), "utf8");
  const run = (events = ex.events, text = csv) => buildCase({ ...ex, events, statements: [parseBankCsv("doc-12", text)] });
  const inv = (r: ReturnType<typeof run>, n: string) => r.invoices.find((i) => i.invoiceNo === `SGP/26-27/${n}`)!;

  it("a part payment after the due date warns and claims interest only on the outstanding part", () => {
    const r = inv(run(ex.events, csv.replace("2026-08-10,RTGS", "2026-08-20,RTGS")), "102");
    expect(r.checks.filter((c) => c.id.startsWith("late-102")).map((c) => c.result)).toEqual(["warn"]);
    expect([r.outstanding, r.interest]).toEqual(["86000.00", "4946.93"]);
  });

  it("an unresolved written objection makes the invoice disputed with no interest", () => {
    const objection = { ...ex.events[0], id: "ev-obj", kind: "written_objection", date: "2026-07-15", amount: null,
      refs: { poNo: null, invoiceNo: "SGP/26-27/103", udyamNo: null, gstin: null }, fields: {} };
    const r = inv(run([...ex.events, objection]), "103");
    expect([r.status, r.acceptanceBasis, r.dueDate, r.interest]).toEqual(["disputed", "disputed", null, "0.00"]);
  });
});
