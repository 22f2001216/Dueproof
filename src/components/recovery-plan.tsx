"use client";

import * as React from "react";
import { Check, Copy } from "lucide-react";
import { useCase } from "@/components/case-provider";
import { Traceable } from "@/components/traceable";
import { addDays, daysBetween } from "@/engine/dates";
import { actionPlan, buyerTaxHit, projectClaim, type PlanStep } from "@/engine/leverage";
import { formatDate, formatINR, formatShortDate } from "@/lib/format";
import type { Lang } from "@/extract/rebut-check";

const STEP_LABEL: Record<PlanStep["key"], string> = {
  tier1: "Send letter 1: statement and tax note",
  tier2: "Send letter 2: demand notice",
  file: "File with the MSME council online (ODR portal)",
  taxYearEnd: "Buyer's tax year ends",
  councilDecision: "Council decision due",
};

const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function RecoveryPlan({ onOpenLetters, onOpenGraph }: { onOpenLetters: () => void; onOpenGraph: () => void }) {
  const { caseResult } = useCase();
  const c = caseResult!;
  const buyer = c.buyer.name || "The buyer";
  const plan = React.useMemo(() => actionPlan(c), [c]);
  const end = addDays(plan.at(-1)!.date, 21);
  const span = daysBetween(c.asOf, end);
  const yearEnd = plan.find((s) => s.key === "taxYearEnd")!.date;
  const cliff = daysBetween(c.asOf, yearEnd) + 1;

  // One projection per day, computed once: the scrubber then only indexes.
  const days = React.useMemo(
    () => Array.from({ length: span + 1 }, (_, d) => {
      const day = addDays(c.asOf, d);
      return { day, claim: projectClaim(c, day), tax: buyerTaxHit(c, day) };
    }),
    [c, span],
  );

  const [offset, setOffset] = React.useState(0);
  const [copiedWhatsapp, setCopiedWhatsapp] = React.useState(false);
  const [whatsappLang, setWhatsappLang] = React.useState<Lang>("en");
  const [showAllSteps, setShowAllSteps] = React.useState(false);
  const touched = React.useRef(false);
  const sweepRaf = React.useRef(0);
  React.useEffect(() => () => cancelAnimationFrame(sweepRaf.current), []);

  // The page's one orchestrated moment, on request: the pay date sweeps from today to the day after the tax year ends.
  const showTaxJump = () => {
    cancelAnimationFrame(sweepRaf.current);
    touched.current = false;
    if (reducedMotion()) { setOffset(cliff); return; }
    const start = performance.now(), ms = 1600;
    const tick = (t: number) => {
      if (touched.current) return;
      const p = Math.max(0, Math.min(1, (t - start) / ms)) /* rAF time can precede start */, eased = 1 - Math.pow(1 - p, 3);
      setOffset(Math.round(eased * cliff));
      if (p < 1) sweepRaf.current = requestAnimationFrame(tick);
    };
    sweepRaf.current = requestAnimationFrame(tick);
  };

  const now = days[Math.min(offset, span)];
  const afterCliff = now.tax.extraTax !== "0.00";
  const prevAfterCliffRef = React.useRef(false);
  const [taxJumpActive, setTaxJumpActive] = React.useState(false);

  React.useEffect(() => {
    if (afterCliff && !prevAfterCliffRef.current && !reducedMotion()) {
      setTaxJumpActive(true);
      const timer = window.setTimeout(() => setTaxJumpActive(false), 450);
      prevAfterCliffRef.current = afterCliff;
      return () => window.clearTimeout(timer);
    }
    prevAfterCliffRef.current = afterCliff;
  }, [afterCliff]);
  const taxYear = `${Number(yearEnd.slice(0, 4)) - 1}-${yearEnd.slice(2, 4)}`;
  const fullTax = days[Math.min(cliff, span)].tax;
  const pct = (d: number) => `${(100 * d) / span}%`;
  const bankRate = (Number(c.totals.currentAnnualRate) / 3).toFixed(2);
  const short = buyer.split(" ")[0];
  const payByDate = formatDate(addDays(c.asOf, 15));

  const handleCopyWhatsapp = async () => {
    const recoverableText = formatINR(c.totals.recoverable);
    const interestText = formatINR(c.totals.interest);
    const asOfText = formatDate(c.asOf);
    const yearEndText = formatDate(yearEnd);
    const deferredText = formatINR(fullTax.deferredDeduction);

    const message = (
      whatsappLang === "hi"
        ? [
            `नमस्ते ${buyer} टीम,`,
            `हमारे बकाया invoices का कुल payment ${recoverableText} है (जिसमें ${asOfText} तक Section 16 का ब्याज ${interestText} शामिल है)।`,
            `कृपया ${payByDate} तक payment कर दें। अगर ${yearEndText} तक payment नहीं हुआ, तो आपका Section 37(2)(g) deduction (${deferredText}) अगले साल के लिए टल जाएगा।`,
            `धन्यवाद, ${c.supplier.name}`,
          ]
        : [
            `Hi ${buyer} team,`,
            `Gentle reminder regarding our overdue invoices totalling ${recoverableText} (including ${interestText} Section 16 interest to ${asOfText}).`,
            `Please settle by ${payByDate}. If unpaid by ${yearEndText}, your Section 37(2)(g) deduction of ${deferredText} is deferred.`,
            `Thank you, ${c.supplier.name}`,
          ]
    ).join("\n\n");

    try {
      await navigator.clipboard.writeText(message);
      setCopiedWhatsapp(true);
      window.setTimeout(() => setCopiedWhatsapp(false), 2000);
    } catch {
      // Clipboard blocked in restricted browser contexts
    }
  };

  const detail = (s: PlanStep): React.ReactNode => {
    switch (s.key) {
      case "tier1": return `Asks for payment by ${payByDate} and puts the tax cost in writing.`;
      case "tier2": return "Gives 15 days and states Section 16 interest to date.";
      case "file": return s.blockers.length
        ? <>Fix proof first for <span className="font-data">{s.blockers.join(", ")}</span>.</>
        : "Attach the letters, the evidence manifest and the original files.";
      case "taxYearEnd": return <>Still unpaid after this, {short} pays about <Traceable inline target={{ kind: "plan-tax", payDate: days[Math.min(cliff, span)].day }} className="font-data">{formatINR(fullTax.extraTax)}</Traceable> more tax for {taxYear}.</>;
      case "councilDecision": return "The council has 90 days to decide once your case is referred (MSMED Act s.18(5)).";
    }
  };

  return (
    <div className="space-y-8">
      <section aria-labelledby="payby-heading" className="rounded-[var(--radius-m)] border border-[var(--hairline)] bg-[var(--surface)] p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 id="payby-heading" className="text-[20px] leading-[28px] font-semibold text-[var(--ink)] text-balance">
            If {buyer} pays on <span className="font-data">{formatDate(now.day)}</span>
          </h2>
          {offset === 0 ? (
            <button type="button" onClick={showTaxJump}
              className="min-h-9 inline-flex items-center rounded-[var(--radius-s)] border border-[var(--overdue)] bg-[var(--surface)] px-3 text-[13px] font-medium text-[var(--overdue)] hover:bg-[var(--overdue-tint)] focus-visible:outline-none focus-visible:shadow-[var(--focus)] cursor-pointer">
              Show the {formatShortDate(yearEnd)} tax jump
            </button>
          ) : (
            <button type="button" onClick={() => { touched.current = true; cancelAnimationFrame(sweepRaf.current); setOffset(0); }}
              className="min-h-9 inline-flex items-center rounded-[var(--radius-s)] px-3 text-[13px] font-medium text-[var(--authority)] hover:underline underline-offset-2 focus-visible:outline-none focus-visible:shadow-[var(--focus)] cursor-pointer">
              Back to today
            </button>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-end gap-x-12 gap-y-3">
          <div>
            <p className="text-[13px] leading-5 text-[var(--ink-muted)]">They owe you</p>
            <Traceable target={{ kind: "plan-claim", payDate: now.day }} aria-label={`How ${formatINR(now.claim.recoverable)} is worked out`} className="block font-data text-[32px] leading-10 font-semibold text-[var(--ink)]">{formatINR(now.claim.recoverable)}</Traceable>
            <p className="text-[14px] leading-5 text-[var(--ink-muted)]">
              {now.claim.extraInterest === "0.00" ? "Principal plus Section 16 interest to today." : <>
                <Traceable inline target={{ kind: "plan-claim", payDate: now.day }} className="font-data text-[var(--overdue)]">+{formatINR(now.claim.extraInterest)}</Traceable> more interest than today.</>}
            </p>
          </div>
          <div>
            <p className="text-[13px] leading-5 text-[var(--ink-muted)]">Extra tax {short} pays for {taxYear}</p>
            <Traceable target={{ kind: "plan-tax", payDate: now.day }} aria-label={`How the extra tax of ${formatINR(now.tax.extraTax)} is worked out`}
              className={`inline-block rounded-[var(--radius-s)] px-1 -mx-1 font-data text-[32px] leading-10 font-semibold ${afterCliff ? "text-[var(--overdue)]" : "text-[var(--ink-faint)]"} ${taxJumpActive ? "tax-cliff-pop" : ""}`}>
              {formatINR(now.tax.extraTax)}
            </Traceable>
            <p className="text-[14px] leading-5 text-[var(--ink-muted)]">
              {afterCliff ? <>Its deduction of <Traceable inline target={{ kind: "plan-tax", payDate: now.day }} className="font-data">{formatINR(now.tax.deferredDeduction)}</Traceable> moves to a later year.</> : `Nothing, if paid by ${formatDate(yearEnd)}.`}
            </p>
          </div>
        </div>

        {/* Day-scaled line from today to the council deadline; the tax year end is the cliff. */}
        <div className="relative mx-5 mt-6 h-16 rounded-[var(--radius-s)] focus-within:shadow-[var(--focus)]">
          <div aria-hidden="true" className="absolute top-6 h-1 rounded-full bg-[var(--hairline)]" style={{ left: 0, width: pct(cliff) }} />
          <div aria-hidden="true" className="absolute top-6 h-1 rounded-full bg-[var(--overdue-tint)]" style={{ left: pct(cliff), right: 0 }} />
          <div aria-hidden="true" className="absolute top-6 h-1 rounded-full bg-[var(--authority)]" style={{ left: 0, width: pct(Math.min(offset, span)) }} />
          <div aria-hidden="true" className="absolute top-2 bottom-2 w-px bg-[var(--overdue)]" style={{ left: pct(cliff) }} />
          {plan.map((s) => {
            const d = daysBetween(c.asOf, s.date), past = offset >= d, tax = s.key === "taxYearEnd";
            return (
              <div key={s.key} aria-hidden="true" className="absolute top-[18px] -translate-x-1/2 flex flex-col items-center" style={{ left: pct(d) }}>
                <span className={`block size-[14px] rounded-full border-2 ${tax ? "border-[var(--overdue)]" : "border-[var(--authority)]"} ${past ? (tax ? "bg-[var(--overdue)]" : "bg-[var(--authority)]") : "bg-[var(--surface)]"}`} />
                <span className="mt-1 whitespace-nowrap font-data text-[12px] leading-4 text-[var(--ink-faint)]">{formatShortDate(s.date)}</span>
              </div>
            );
          })}
          <span aria-hidden="true" className="pointer-events-none absolute top-[13px] z-10 -translate-x-1/2 size-[22px] rounded-full border-2 border-[var(--authority)] bg-[var(--surface)] shadow-[0_2px_6px_rgb(15_23_42/0.18)]" style={{ left: pct(Math.min(offset, span)) }} />
          <label htmlFor="payby" className="sr-only">Pay date</label>
          <input
            id="payby"
            type="range"
            min={0}
            max={span}
            step={1}
            value={Math.min(offset, span)}
            onChange={(e) => { touched.current = true; setOffset(Number(e.target.value)); }}
            aria-valuetext={`${formatDate(now.day)}: owes ${formatINR(now.claim.recoverable)}, extra tax ${formatINR(now.tax.extraTax)}`}
            className="absolute inset-x-0 top-2 h-8 w-full cursor-pointer opacity-0"
          />
        </div>

        <p className="mt-2 text-[13px] leading-5 text-[var(--ink-muted)] text-pretty">
          Drag the handle, or use the arrow keys, to pick a pay date. Assumes the RBI Bank Rate stays at <span className="font-data">{bankRate}%</span> and the buyer pays company tax at <span className="font-data">{fullTax.rate}%</span>.
        </p>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="cost-heading" className="rounded-[var(--radius-m)] border border-[var(--hairline)] bg-[var(--surface)] p-6">
          <h2 id="cost-heading" className="text-[16px] leading-6 font-semibold text-[var(--ink)]">What waiting costs {short}</h2>
          <dl className="mt-3 divide-y divide-[var(--hairline)]">
            {([
              [`Late-payment interest to ${formatShortDate(now.day)}`, now.claim.interest, "plan-claim", now.day, `Grows every month at ${c.totals.currentAnnualRate}% a year, three times the RBI Bank Rate. The buyer can never claim this interest as a business expense (MSMED Act s.23).`],
              [`Extra tax for ${taxYear}`, fullTax.extraTax, "plan-tax", days[Math.min(cliff, span)].day, `If still unpaid on ${formatDate(yearEnd)}, the buyer cannot deduct these invoices from this year's profit, so pays more tax now (Income-tax Act 2025 s.37(2)(g), earlier s.43B(h)).`],
            ] as const).map(([label, value, kind, payDate, note]) => (
              <div key={label} className="py-3 grid grid-cols-[1fr_auto] gap-x-4">
                <dt className="text-[14px] leading-5 font-medium text-[var(--ink)]">{label}</dt>
                <dd className="text-right"><Traceable inline target={{ kind, payDate }} className="font-data text-[14px] leading-5 text-[var(--ink)]">{formatINR(value)}</Traceable></dd>
                <dd className="col-span-2 mt-1 text-[13px] leading-5 text-[var(--ink-muted)] text-pretty">{note}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="steps-heading" className="rounded-[var(--radius-m)] border border-[var(--hairline)] bg-[var(--surface)] p-6">
          <h2 id="steps-heading" className="text-[16px] leading-6 font-semibold text-[var(--ink)]">Your next steps</h2>
          <ol className="mt-3 divide-y divide-[var(--hairline)]">
            {(showAllSteps ? plan : plan.slice(0, 1)).map((s) => (
              <li key={s.key} className="py-3 grid grid-cols-[72px_1fr] gap-x-3 items-start">
                <span className="font-data text-[13px] leading-5 text-[var(--ink-muted)]">{formatShortDate(s.date)}</span>
                <div>
                  <p className="text-[14px] leading-5 font-medium text-[var(--ink)]">{STEP_LABEL[s.key]}</p>
                  <p className={`mt-0.5 text-[13px] leading-5 text-pretty ${s.blockers.length ? "text-[var(--attention)]" : "text-[var(--ink-muted)]"}`}>{detail(s)}</p>
                </div>
                {s.tier ? (
                  <div className="col-start-2 mt-2 flex flex-wrap items-center gap-2">
                    <button type="button" onClick={s.blockers.length ? onOpenGraph : onOpenLetters}
                      className="min-h-[24px] text-[13px] leading-5 font-medium text-[var(--authority)] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:shadow-[var(--focus)] rounded-[var(--radius-s)] px-1 cursor-pointer">
                      {s.blockers.length ? "See missing proof" : s.tier === 3 ? "Open filing pack" : `Open letter ${s.tier}`}
                    </button>
                    {s.key === "tier1" ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <div
                          role="group"
                          aria-label="WhatsApp message language"
                          className="inline-flex rounded-[var(--radius-s)] border border-[var(--hairline-strong)] bg-[var(--canvas)] p-0.5"
                        >
                          {(["en", "hi"] as const).map((code) => (
                            <button
                              key={code}
                              type="button"
                              onClick={() => setWhatsappLang(code)}
                              aria-pressed={whatsappLang === code}
                              className={`min-h-[24px] rounded-[calc(var(--radius-s)-1px)] px-2 text-[12px] leading-4 font-medium cursor-pointer ${
                                whatsappLang === code
                                  ? "bg-[var(--surface)] text-[var(--ink)]"
                                  : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                              }`}
                            >
                              {code === "en" ? "English" : "हिन्दी"}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={handleCopyWhatsapp}
                          className="min-h-[28px] inline-flex items-center gap-1.5 rounded-[var(--radius-s)] border border-[var(--hairline-strong)] bg-[var(--surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--ink)] hover:bg-[var(--row-hover)] focus-visible:outline-none focus-visible:shadow-[var(--focus)] cursor-pointer whitespace-nowrap"
                        >
                          {copiedWhatsapp ? (
                            <>
                              <Check className="size-3.5 text-[var(--cleared)]" aria-hidden="true" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="size-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
                              Copy WhatsApp message
                            </>
                          )}
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </li>
            ))}
          </ol>
          <button type="button" onClick={() => setShowAllSteps((v) => !v)} aria-expanded={showAllSteps}
            className="mt-1 min-h-9 text-[13px] font-medium text-[var(--authority)] hover:underline underline-offset-2 focus-visible:outline-none focus-visible:shadow-[var(--focus)] rounded-[var(--radius-s)] px-1 cursor-pointer">
            {showAllSteps ? "Show only the next step" : `See all ${plan.length} steps`}
          </button>
        </section>
      </div>
    </div>
  );
}
