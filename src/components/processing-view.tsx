"use client";

import * as React from "react";
import { AlertTriangle, Check, FileText, Fingerprint, Loader2, X } from "lucide-react";
import type { DocumentArtifact, ProgressStep } from "@/contracts";
import { useCase } from "@/components/case-provider";
import { Button } from "@/components/ui/button";
import { shortHash, truncateMiddle } from "@/lib/format";

const ORDERED_STEPS: Array<{ key: ProgressStep; num: number; label: string }> = [
  { key: "hashing", num: 1, label: "Fingerprinting files" },
  { key: "reading", num: 2, label: "Reading documents" },
  { key: "verifying", num: 3, label: "Checking every excerpt" },
  { key: "linking", num: 4, label: "Linking orders, invoices, deliveries and payments" },
  { key: "eligibility", num: 5, label: "Eligibility checks" },
  { key: "reconciling", num: 6, label: "Reconciling payments and TDS" },
  { key: "interest", num: 7, label: "Section 16 interest" },
  { key: "dossier", num: 8, label: "Drafting the recovery pack" },
];

const STEP_RANK: Record<ProgressStep, number> = {
  hashing: 1,
  reading: 2,
  verifying: 3,
  linking: 4,
  eligibility: 5,
  reconciling: 6,
  interest: 7,
  dossier: 8,
  done: 9,
};

interface ProcessingDoc {
  id: string;
  filename: string;
  sha256: string;
  status: DocumentArtifact["status"];
}

interface ProcessingViewProps {
  docs: ProcessingDoc[];
  onCancel: () => void;
}

function formatElapsed(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function ProcessingView({ docs, onCancel }: ProcessingViewProps) {
  const { progressEvents, streamError } = useCase();
  const [elapsedSec, setElapsedSec] = React.useState(0);

  React.useEffect(() => {
    const startedAt = Date.now();
    const id = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const latest = progressEvents.at(-1);
  const currentPct = latest?.pct ?? 0;
  const currentStep = latest?.step ?? "hashing";
  const currentRank = STEP_RANK[currentStep];

  const hashedDocs = new Set(
    progressEvents.filter((e) => e.step === "hashing" && e.docId).map((e) => e.docId!)
  );
  const readingDocs = new Set(
    progressEvents.filter((e) => e.step === "reading" && e.docId).map((e) => e.docId!)
  );
  const readCount = currentRank > 2 ? docs.length : readingDocs.size;
  const lastReadingDocId = [...progressEvents]
    .reverse()
    .find((e) => e.step === "reading" && e.docId)?.docId;

  const docById = new Map(docs.map((d) => [d.id, d]));

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0">
      {/* Left rail filling in as files are fingerprinted and read */}
      <aside className="w-full lg:w-[280px] shrink-0 border-b lg:border-b-0 lg:border-r border-[var(--hairline)] bg-[var(--surface)] p-4 overflow-y-auto">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-[14px] font-semibold text-[var(--ink)]">Evidence vault</h2>
          <span className="font-data text-[12px] text-[var(--ink-faint)]">
            {hashedDocs.size} of {docs.length}
          </span>
        </div>

        <ul className="space-y-1.5">
          {docs.map((doc) => {
            const isHashed = hashedDocs.has(doc.id);
            if (!isHashed && currentRank < 2) return null;

            const isCurrentlyReading =
              currentStep === "reading" && lastReadingDocId === doc.id;
            const isParsed =
              currentRank > 2 || (readingDocs.has(doc.id) && !isCurrentlyReading);

            const statusLabel = isCurrentlyReading
              ? "Reading"
              : isParsed
                ? doc.status === "needs_review"
                  ? "Needs review"
                  : "Parsed"
                : "Queued";

            const statusClasses = isCurrentlyReading
              ? "bg-[var(--authority-tint)] text-[var(--authority)]"
              : isParsed
                ? doc.status === "needs_review"
                  ? "bg-[var(--attention-tint)] text-[var(--attention)]"
                  : "bg-[var(--cleared-tint)] text-[var(--cleared)]"
                : "bg-[var(--row-hover)] text-[var(--ink-muted)]";

            return (
              <li
                key={doc.id}
                className="flex items-center justify-between gap-2 rounded-[var(--radius-s)] px-2 py-1.5 text-[12px] border border-[var(--hairline)] bg-[var(--surface)]"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <FileText
                    className="size-3.5 shrink-0 text-[var(--ink-faint)]"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="truncate font-medium text-[var(--ink)]">
                      {truncateMiddle(doc.filename, 20)}
                    </div>
                    <div className="flex items-center gap-1 font-data text-[12px] text-[var(--ink-faint)]">
                      <Fingerprint className="size-3 shrink-0" aria-hidden="true" />
                      <span>{shortHash(doc.sha256)}</span>
                    </div>
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-[var(--radius-s)] px-1.5 py-0.5 text-[12px] font-medium ${statusClasses}`}
                >
                  {statusLabel}
                </span>
              </li>
            );
          })}
        </ul>
      </aside>

      {/* Main canvas with top authority bar and ordered step list */}
      <main className="flex-1 bg-[var(--canvas)] flex flex-col">
        <div
          className="h-1 w-full bg-[var(--hairline)]"
          role="progressbar"
          aria-valuenow={currentPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Case processing progress"
        >
          <div
            className="h-full bg-[var(--authority)] transition-[width] duration-150 ease-out"
            style={{ width: `${currentPct}%` }}
          />
        </div>

        <div className="p-6 lg:p-10 max-w-2xl space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-[20px] leading-7 font-semibold text-[var(--ink)]">
                Building verified case file
              </h1>
              <p className="text-[14px] text-[var(--ink-muted)] mt-1">
                Hashing originals, extracting verbatim excerpts, and running deterministic Section 16
                reconciliation.
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-5 text-[13px] text-[var(--ink-muted)]">
                <span>
                  <span className="font-data text-[var(--ink)]">{readCount}</span> of{" "}
                  <span className="font-data text-[var(--ink)]">{docs.length}</span> read
                </span>
                <span>
                  Elapsed <span className="font-data text-[var(--ink)]">{formatElapsed(elapsedSec)}</span>
                </span>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onCancel}
              aria-label="Cancel processing and return to start"
              className="border-[var(--hairline-strong)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--row-hover)] rounded-[var(--radius-s)] h-9 px-3 text-[14px] font-medium cursor-pointer shrink-0"
            >
              <X className="size-4" aria-hidden="true" />
              Cancel
            </Button>
          </div>

          {streamError ? (
            <div
              role="alert"
              className="rounded-[var(--radius-m)] border border-[var(--hairline)] bg-[var(--attention-tint)] p-3.5 flex items-start gap-2.5 text-[14px] text-[var(--ink)]"
            >
              <AlertTriangle
                className="size-4 shrink-0 text-[var(--attention)] mt-0.5"
                aria-hidden="true"
              />
              <span>{streamError}</span>
            </div>
          ) : null}

          <ol className="divide-y divide-[var(--hairline)] rounded-[var(--radius-m)] border border-[var(--hairline)] bg-[var(--surface)]">
            {ORDERED_STEPS.map((step) => {
              const isDone = currentRank > step.num;
              const isNow = currentRank === step.num;
              const nowEvent = isNow ? latest : undefined;

              let statusMeta = "";
              if (step.key === "hashing") {
                if (isDone) statusMeta = `${docs.length} of ${docs.length}`;
                else if (isNow) statusMeta = `${hashedDocs.size} of ${docs.length}`;
              } else if (step.key === "reading") {
                if (isDone) statusMeta = `${docs.length} of ${docs.length} read`;
                else if (isNow) {
                  const activeFile =
                    nowEvent?.docId && docById.get(nowEvent.docId)?.filename;
                  statusMeta = activeFile
                    ? `${readCount} of ${docs.length} read (${activeFile})`
                    : `${readCount} of ${docs.length} read`;
                }
              } else if (isNow && nowEvent) {
                statusMeta = nowEvent.message;
              }

              return (
                <li
                  key={step.key}
                  className="px-4 py-3 flex items-center justify-between gap-4 text-[14px]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-data text-[13px] text-[var(--ink-faint)] w-4 shrink-0">
                      {step.num}
                    </span>
                    <span
                      className={
                        isDone || isNow
                          ? "font-medium text-[var(--ink)]"
                          : "text-[var(--ink-faint)]"
                      }
                    >
                      {step.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0 text-[13px]">
                    {statusMeta ? (
                      <span className="text-[var(--ink-muted)] truncate max-w-[260px]">
                        {statusMeta}
                      </span>
                    ) : null}
                    {isDone ? (
                      <span className="inline-flex items-center gap-1 text-[var(--cleared)] font-medium">
                        <Check className="size-3.5" aria-hidden="true" />
                        done
                      </span>
                    ) : isNow ? (
                      <span className="inline-flex items-center gap-1 text-[var(--authority)] font-medium">
                        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                        now
                      </span>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </main>
    </div>
  );
}
