// Answer a buyer's excuse with the case's own evidence. Claude picks evidence by event id and writes the
// words; code attaches the excerpts and refuses any number Claude writes, so figures still come only from the engine.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { CaseResult } from "../contracts";
import { checkRebuttal, RebutAnswer, type Lang, type Rebuttal } from "./rebut-check";

export * from "./rebut-check";

const SYSTEM = `You help a small Indian supplier (an MSME) answer a buyer's excuse for not paying. You get the excuse and the evidence already read from the supplier's documents, each with an id and a verbatim excerpt.

Rules:
- Use only the evidence given. Never invent a document, date, quote or fact.
- Write no numbers at all, in digits or words: no amounts, dates, days, percentages, invoice or section numbers. Refer to evidence instead; the app shows each excerpt, with its dates and figures, next to your point.
- points: two to four short points, each answering the excuse and citing the evidence ids that prove it. Order them strongest first.
- reply: a firm, polite message to the buyer's accounts team that a busy owner can send on WhatsApp, at most about ninety words. Cite points as [1], [2] in the order of points. No threats, no legal advice, no greeting by name.
- verdict: "answerable" if the evidence fully answers the excuse, "partly" if only in part, "not_answerable" if it does not (then say plainly what proof is missing, with no points that overclaim).
- Language: write points and reply in the language asked for. For Hindi use simple everyday Hindi in Devanagari, the way a shop owner writes on WhatsApp; common English business words (invoice, payment, MSME) may stay in English.`;


export async function answerExcuse(c: CaseResult, excuse: string, lang: Lang, client = new Anthropic(), signal?: AbortSignal): Promise<Rebuttal> {
  return checkRebuttal(c, await askClaude(c, excuse, lang, client, signal));
}

// Raw model answer, before the checks; exported so the demo recording stores exactly what Claude said.
export async function askClaude(c: CaseResult, excuse: string, lang: Lang, client = new Anthropic(), signal?: AbortSignal): Promise<RebutAnswer> {
  const docs = new Map(c.documents.map((d) => [d.id, d]));
  const evidence = c.events.map((e) => ({ id: e.id, kind: e.kind, document: docs.get(e.source.docId)?.docType, excerpt: e.source.excerpt }));
  const facts = { supplier: c.supplier.name, buyer: c.buyer.name, eligibility: c.eligibility.map((x) => `${x.label}: ${x.result}`) };
  const res = await client.beta.messages.parse({
    model: "claude-opus-5-5",
    max_tokens: 8000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: SYSTEM,
    output_config: { effort: "medium", format: betaZodOutputFormat(RebutAnswer) },
    messages: [{ role: "user", content: `Language: ${lang === "hi" ? "Hindi" : "English"}\nThe buyer's excuse: ${excuse}\n\nCase facts: ${JSON.stringify(facts)}\n\nEvidence: ${JSON.stringify(evidence)}` }],
  }, { signal });
  if (res.stop_reason === "refusal") throw new Error("The model declined to answer.");
  if (!res.parsed_output) throw new Error("The answer did not match the expected format.");
  return res.parsed_output;
}
