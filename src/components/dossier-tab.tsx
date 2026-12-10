"use client";

import * as React from "react";
import { Check, Copy, Download, Info } from "lucide-react";
import type { CaseResult, Letter } from "@/contracts";
import { useCase } from "@/components/case-provider";
import { Traceable } from "@/components/traceable";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatBytes, formatDate, formatINR, shortHash } from "@/lib/format";
import type { TraceableTarget } from "@/lib/targets";

const TIER_LABELS: Record<1 | 2 | 3, string> = {
  1: "1 Reconcile and tax note",
  2: "2 Demand notice",
  3: "3 ODR filing pack",
};

/**
 * Builds a lookup table from exact string tokens appearing in letters
 * to their ProvenanceDrawer TraceableTarget so every figure/date is clickable.
 */
function buildTokenMap(caseResult: CaseResult): Map<string, TraceableTarget> {
  const map = new Map<string, TraceableTarget>();

  map.set(formatINR(caseResult.totals.principal), { kind: "summary-principal" });
  map.set(formatINR(caseResult.totals.interest), { kind: "summary-interest" });
  map.set(formatINR(caseResult.totals.recoverable), { kind: "summary-recoverable" });
  map.set(`${caseResult.totals.currentAnnualRate}%`, { kind: "summary-interest" });
  map.set(caseResult.supplier.udyamNo, { kind: "summary-eligibility" });

  for (const inv of caseResult.invoices) {
    map.set(inv.invoiceNo, { kind: "invoice-total", invoiceNo: inv.invoiceNo });
    if (inv.dueDate) {
      map.set(formatDate(inv.dueDate), {
        kind: "invoice-due-date",
        invoiceNo: inv.invoiceNo,
      });
    }
    if (inv.outstanding !== "0.00") {
      map.set(formatINR(inv.outstanding), {
        kind: "invoice-outstanding",
        invoiceNo: inv.invoiceNo,
      });
    }
    if (inv.interest !== "0.00") {
      map.set(formatINR(inv.interest), {
        kind: "invoice-interest",
        invoiceNo: inv.invoiceNo,
      });
    }
    const row = caseResult.dossier.odrRows.find((r) => r.invoiceNo === inv.invoiceNo);
    if (row?.totalClaim) {
      map.set(formatINR(row.totalClaim), {
        kind: "invoice-total",
        invoiceNo: inv.invoiceNo,
      });
    }
    for (const pmt of inv.payments) {
      map.set(formatINR(pmt.credited), {
        kind: "invoice-status",
        invoiceNo: inv.invoiceNo,
      });
      if (pmt.tds) {
        map.set(formatINR(pmt.tds.amount), {
          kind: "invoice-status",
          invoiceNo: inv.invoiceNo,
        });
      }
    }
  }

  return map;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function LinkedProse({
  text,
  tokenMap,
  contextInvoiceNo,
}: {
  text: string;
  tokenMap: Map<string, TraceableTarget>;
  contextInvoiceNo?: string;
}) {
  // Strip markdown bold **...** cleanly while preserving token matching
  const cleanText = text.replace(/\*\*/g, "");
  const tokens = Array.from(tokenMap.keys()).sort((a, b) => b.length - a.length);
  if (tokens.length === 0) return <>{cleanText}</>;

  const regex = new RegExp(`(${tokens.map(escapeRegExp).join("|")})`, "g");
  const parts = cleanText.split(regex);

  return (
    <>
      {parts.map((part, idx) => {
        if (!part) return null;
        let target = tokenMap.get(part);
        if (!target) return <React.Fragment key={idx}>{part}</React.Fragment>;

        // If inside a table row with a known invoice, prefer invoice-specific target
        if (contextInvoiceNo && target.kind === "invoice-due-date") {
          target = { kind: "invoice-due-date", invoiceNo: contextInvoiceNo };
        }

        return (
          <Traceable
            key={idx}
            inline
            target={target}
            className="font-data text-[var(--authority)] font-medium"
          >
            {part}
          </Traceable>
        );
      })}
    </>
  );
}

function LetterBody({
  markdown,
  caseResult,
}: {
  markdown: string;
  caseResult: CaseResult;
}) {
  const tokenMap = React.useMemo(() => buildTokenMap(caseResult), [caseResult]);
  const blocks = markdown.split(/\n\n+/);

  return (
    <div className="space-y-4 text-[15px] leading-6 text-[var(--ink)]">
      {blocks.map((block, bIdx) => {
        const lines = block.trim().split("\n");
        const isTable = lines.length >= 2 && lines[0].trim().startsWith("|");

        if (isTable) {
          const parseRow = (line: string) =>
            line
              .trim()
              .replace(/^\|/, "")
              .replace(/\|$/, "")
              .split("|")
              .map((cell) => cell.trim());

          const headers = parseRow(lines[0]);
          const dataLines = lines.slice(2); // skip separator |---|---|

          return (
            <div
              key={bIdx}
              className="rounded-[var(--radius-m)] border border-[var(--hairline)] overflow-x-auto my-2"
            >
              <Table>
                <TableHeader>
                  <TableRow className="bg-[var(--canvas)] hover:bg-[var(--canvas)]">
                    {headers.map((h, hIdx) => (
                      <TableHead
                        key={hIdx}
                        className={`text-[12px] font-medium text-[var(--ink-muted)] h-8 px-3 ${
                          hIdx >= 2 ? "text-right" : ""
                        }`}
                      >
                        {h}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dataLines.map((rowLine, rIdx) => {
                    const cells = parseRow(rowLine);
                    const firstClean = cells[0]?.replace(/\*\*/g, "") ?? "";
                    const isTotal = firstClean.toLowerCase() === "total";
                    const rowInv = caseResult.invoices.find((i) => i.invoiceNo === firstClean);

                    return (
                      <TableRow
                        key={rIdx}
                        className={isTotal ? "bg-[var(--canvas)] font-semibold" : ""}
                      >
                        {cells.map((cell, cIdx) => (
                          <TableCell
                            key={cIdx}
                            className={`px-3 py-2 text-[13px] ${
                              cIdx >= 2 ? "text-right" : ""
                            }`}
                          >
                            <LinkedProse
                              text={cell}
                              tokenMap={tokenMap}
                              contextInvoiceNo={rowInv?.invoiceNo}
                            />
                          </TableCell>
                        ))}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          );
        }

        return (
          <p key={bIdx} className="whitespace-pre-line">
            <LinkedProse text={block} tokenMap={tokenMap} />
          </p>
        );
      })}
    </div>
  );
}

interface DossierTabProps {
  onDownloadLetterPdf: (letter: Letter) => Promise<void> | void;
}

export function DossierTab({ onDownloadLetterPdf }: DossierTabProps) {
  const { caseResult } = useCase();
  const [selectedTier, setSelectedTier] = React.useState<1 | 2 | 3>(1);
  const [copied, setCopied] = React.useState(false);
  const [downloadingPdf, setDownloadingPdf] = React.useState(false);

  if (!caseResult) return null;

  const activeLetter =
    caseResult.dossier.letters.find((l) => l.tier === selectedTier) ??
    caseResult.dossier.letters[0];

  if (!activeLetter) return null;

  const handleCopyText = async () => {
    const plain = `To: ${activeLetter.to}\nSubject: ${activeLetter.subject}\n\n${activeLetter.bodyMarkdown.replace(/\*\*/g, "")}`;
    try {
      await navigator.clipboard.writeText(plain);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      await onDownloadLetterPdf(activeLetter);
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Three-step escalation segmented control */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="radiogroup"
          aria-label="Recovery escalation tier"
          className="inline-flex flex-wrap rounded-[var(--radius-m)] border border-[var(--hairline)] bg-[var(--surface)] p-1 gap-1"
        >
          {([1, 2, 3] as const).map((tier) => {
            const active = selectedTier === tier;
            return (
              <button
                key={tier}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setSelectedTier(tier)}
                className={`px-3 py-1.5 rounded-[var(--radius-s)] text-[13px] font-medium transition-colors cursor-pointer ${
                  active
                    ? "bg-[var(--authority)] text-white"
                    : "text-[var(--ink-muted)] hover:bg-[var(--row-hover)] hover:text-[var(--ink)]"
                }`}
              >
                {TIER_LABELS[tier]}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleCopyText}
            className="border-[var(--hairline-strong)] bg-[var(--surface)] text-[var(--ink)] rounded-[var(--radius-s)] cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="size-3.5 text-[var(--cleared)]" aria-hidden="true" />
                Copied text
              </>
            ) : (
              <>
                <Copy className="size-3.5" aria-hidden="true" />
                Copy text
              </>
            )}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={downloadingPdf}
            onClick={handleDownloadPdf}
            className="border-[var(--hairline-strong)] bg-[var(--surface)] text-[var(--ink)] rounded-[var(--radius-s)] cursor-pointer"
          >
            <Download className="size-3.5" aria-hidden="true" />
            {downloadingPdf ? "Preparing PDF..." : "Download PDF"}
          </Button>
        </div>
      </div>

      {/* Letter preview on white, 72ch measure, disclaimer pinned above */}
      <div className="rounded-[var(--radius-m)] border border-[var(--hairline)] bg-[var(--surface)] overflow-hidden">
        <div className="bg-[var(--attention-tint)] border-b border-[var(--hairline)] px-5 py-2 flex items-center gap-2 text-[13px] text-[var(--ink-muted)]">
          <Info className="size-4 shrink-0 text-[var(--attention)]" aria-hidden="true" />
          <span>{caseResult.dossier.disclaimer}</span>
        </div>

        <article className="px-6 py-6 max-w-[72ch] space-y-5">
          <header className="space-y-1.5 border-b border-[var(--hairline)] pb-4">
            <h2 className="text-[20px] leading-7 font-semibold text-[var(--ink)]">
              {activeLetter.title}
            </h2>
            <div className="text-[13px] text-[var(--ink-muted)]">
              <span className="font-medium text-[var(--ink)]">To: </span>
              {activeLetter.to}
            </div>
            <div className="text-[13px] text-[var(--ink-muted)]">
              <span className="font-medium text-[var(--ink)]">Subject: </span>
              {activeLetter.subject}
            </div>
          </header>

          <LetterBody markdown={activeLetter.bodyMarkdown} caseResult={caseResult} />
        </article>
      </div>

      {/* Tier 3: ODR worksheet table and Section 63 BSA evidence manifest */}
      {selectedTier === 3 ? (
        <div className="space-y-6">
          <section className="space-y-2.5">
            <div>
              <h3 className="text-[16px] font-semibold text-[var(--ink)]">
                MSME ODR worksheet (odr-worksheet.csv)
              </h3>
              <p className="text-[13px] text-[var(--ink-muted)]">
                Worksheet values to enter on odr.msme.gov.in. Every figure links to its proof.
              </p>
            </div>
            <div className="rounded-[var(--radius-m)] border border-[var(--hairline)] bg-[var(--surface)] overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-[var(--canvas)] hover:bg-[var(--canvas)]">
                    <TableHead className="text-[12px] h-9 px-3">Invoice</TableHead>
                    <TableHead className="text-[12px] h-9 px-3">Invoice date</TableHead>
                    <TableHead className="text-[12px] h-9 px-3">Delivery</TableHead>
                    <TableHead className="text-[12px] h-9 px-3">Due date</TableHead>
                    <TableHead className="text-[12px] h-9 px-3 text-right">Paid</TableHead>
                    <TableHead className="text-[12px] h-9 px-3 text-right">Outstanding</TableHead>
                    <TableHead className="text-[12px] h-9 px-3 text-right">Interest</TableHead>
                    <TableHead className="text-[12px] h-9 px-3 text-right">Total claim</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {caseResult.dossier.odrRows.map((row) => (
                    <TableRow key={row.invoiceNo} className="hover:bg-[var(--row-hover)]">
                      <TableCell className="px-3 py-2 font-data text-[13px] font-medium">
                        <Traceable
                          target={{ kind: "invoice-total", invoiceNo: row.invoiceNo }}
                          className="px-1 py-0.5 text-[var(--authority)]"
                        >
                          {row.invoiceNo}
                        </Traceable>
                      </TableCell>
                      <TableCell className="px-3 py-2 font-data text-[12px] whitespace-nowrap">
                        {formatDate(row.invoiceDate)}
                      </TableCell>
                      <TableCell className="px-3 py-2 font-data text-[12px] whitespace-nowrap">
                        {formatDate(row.deliveryDate)}
                      </TableCell>
                      <TableCell className="px-3 py-2 font-data text-[12px] whitespace-nowrap">
                        <Traceable
                          target={{ kind: "invoice-due-date", invoiceNo: row.invoiceNo }}
                          className="px-1 py-0.5"
                        >
                          {formatDate(row.dueDate)}
                        </Traceable>
                      </TableCell>
                      <TableCell className="px-3 py-2 font-data text-[12px] text-right whitespace-nowrap">
                        {formatINR(row.amountPaid)}
                      </TableCell>
                      <TableCell className="px-3 py-2 font-data text-[12px] text-right whitespace-nowrap">
                        <Traceable
                          target={{ kind: "invoice-outstanding", invoiceNo: row.invoiceNo }}
                          className="px-1 py-0.5 ml-auto"
                        >
                          {formatINR(row.outstanding)}
                        </Traceable>
                      </TableCell>
                      <TableCell className="px-3 py-2 font-data text-[12px] text-right text-[var(--overdue)] whitespace-nowrap">
                        <Traceable
                          target={{ kind: "invoice-interest", invoiceNo: row.invoiceNo }}
                          className="px-1 py-0.5 ml-auto"
                        >
                          {formatINR(row.interest)}
                        </Traceable>
                      </TableCell>
                      <TableCell className="px-3 py-2 font-data text-[13px] font-semibold text-right whitespace-nowrap">
                        <Traceable
                          target={{ kind: "invoice-total", invoiceNo: row.invoiceNo }}
                          className="px-1 py-0.5 ml-auto"
                        >
                          {formatINR(row.totalClaim)}
                        </Traceable>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </section>

          <section className="space-y-2.5">
            <div>
              <h3 className="text-[16px] font-semibold text-[var(--ink)]">
                Section 63 BSA evidence manifest ({caseResult.dossier.manifest.length} files)
              </h3>
              <p className="text-[13px] text-[var(--ink-muted)]">
                SHA-256 fingerprints and preservation notes for electronic evidence certificates.
              </p>
            </div>
            <div className="rounded-[var(--radius-m)] border border-[var(--hairline)] bg-[var(--surface)] overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-[var(--canvas)] hover:bg-[var(--canvas)]">
                    <TableHead className="text-[12px] h-9 px-3">File</TableHead>
                    <TableHead className="text-[12px] h-9 px-3">SHA-256</TableHead>
                    <TableHead className="text-[12px] h-9 px-3 text-right">Size</TableHead>
                    <TableHead className="text-[12px] h-9 px-3">How to preserve original</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {caseResult.dossier.manifest.map((item) => (
                    <TableRow key={item.docId} className="hover:bg-[var(--row-hover)]">
                      <TableCell className="px-3 py-2 text-[13px] font-medium whitespace-nowrap">
                        <Traceable
                          target={{ kind: "document", docId: item.docId }}
                          className="px-1 py-0.5 text-[var(--authority)]"
                        >
                          {item.filename}
                        </Traceable>
                      </TableCell>
                      <TableCell className="px-3 py-2 font-data text-[12px] text-[var(--ink-muted)]">
                        {shortHash(item.sha256)}…
                      </TableCell>
                      <TableCell className="px-3 py-2 font-data text-[12px] text-right whitespace-nowrap">
                        {formatBytes(item.bytes)}
                      </TableCell>
                      <TableCell className="px-3 py-2 text-[12px] text-[var(--ink-muted)] whitespace-normal">
                        {item.howToExport}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
