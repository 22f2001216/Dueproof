import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CaseResult } from "../src/contracts";
import { checkRebuttal, RebutAnswer, PRESET_EXCUSES } from "../src/extract/rebut";
import { POST } from "../src/app/api/rebut/route";

const demo = CaseResult.parse(JSON.parse(readFileSync(new URL("../fixtures/case.demo.json", import.meta.url), "utf8")));
const answer = (over: Partial<RebutAnswer> = {}): RebutAnswer => ({
  verdict: "answerable",
  reply: "Your own team confirmed receipt in writing [1], and the lorry receipt is signed [2].",
  points: [
    { text: "Receipt was confirmed on WhatsApp.", eventIds: ["ev-11"] },
    { text: "The transporter's receipt is signed by your stores.", eventIds: ["ev-09"] },
  ],
  ...over,
});

describe("excuse rebuttal", () => {
  it("attaches the case's own excerpt to every cited point", () => {
    const r = checkRebuttal(demo, answer());
    expect(r.points[0].evidence[0].excerpt).toBe(demo.events.find((e) => e.id === "ev-11")!.source.excerpt);
    expect(r.points[0].evidence[0].filename).toBe(demo.documents.find((d) => d.id === "doc-15")!.filename);
  });

  it("rejects a figure written by the model, in any script", () => {
    expect(() => checkRebuttal(demo, answer({ reply: "You owe Rs 6,52,400 [1] [2]" }))).toThrow(/number/);
    expect(() => checkRebuttal(demo, answer({ reply: "आपको ६ लाख देने हैं [1] [2]" }))).toThrow(/number/);
    expect(() => checkRebuttal(demo, answer({ points: [{ text: "Paid on 12 Aug", eventIds: ["ev-11"] }], reply: "See [1]." }))).toThrow(/number/);
  });

  it("rejects evidence the case does not hold", () => {
    expect(() => checkRebuttal(demo, answer({ points: [{ text: "Signed.", eventIds: ["ev-99"] }], reply: "See [1]." }))).toThrow(/ev-99/);
    expect(() => checkRebuttal(demo, answer({ points: [{ text: "Signed.", eventIds: [] }], reply: "See [1]." }))).toThrow(/evidence/);
  });

  it("rejects a citation marker with no point behind it", () => {
    expect(() => checkRebuttal(demo, answer({ reply: "See [3]." }))).toThrow(/\[3\]/);
  });

  it("ships a checked answer in English and Hindi for every preset excuse", () => {
    const saved = JSON.parse(readFileSync(new URL("../fixtures/rebuttals.demo.json", import.meta.url), "utf8"));
    for (const p of PRESET_EXCUSES) for (const lang of ["en", "hi"] as const) {
      const r = checkRebuttal(demo, RebutAnswer.parse(saved[p.id][lang]));
      expect(r.points.length).toBeGreaterThan(0);
    }
  });

  it("refuses a request without an excuse or a case", async () => {
    const res = await POST(new Request("http://x/api/rebut", { method: "POST", body: JSON.stringify({ excuse: "", lang: "en" }) }));
    expect(res.status).toBe(400);
  });
});
