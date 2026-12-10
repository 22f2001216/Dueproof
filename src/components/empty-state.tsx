"use client";

import * as React from "react";
import {
  AlertCircle,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Mail,
  MessageSquare,
  Upload,
} from "lucide-react";
import { DISCLAIMER, type DocumentArtifact, type Money } from "@/contracts";
import { Button } from "@/components/ui/button";
import { Traceable } from "@/components/traceable";
import { formatDocType, formatINR, truncateMiddle } from "@/lib/format";

interface EmptyStateProps {
  demoDocs: DocumentArtifact[];
  demoRecoverable: Money;
  onLoadDemo: () => void;
  onUploadFiles: (files: File[]) => void;
  uploadNotice: string | null;
}

function HeroDocIcon({ docType }: { docType: DocumentArtifact["docType"] }) {
  const cls = "size-3.5 shrink-0 text-[var(--authority)]";
  switch (docType) {
    case "bank_statement":
      return <FileSpreadsheet className={cls} aria-hidden="true" />;
    case "whatsapp_order":
    case "lorry_receipt":
      return <ImageIcon className={cls} aria-hidden="true" />;
    case "email":
      return <Mail className={cls} aria-hidden="true" />;
    case "whatsapp_chat":
      return <MessageSquare className={cls} aria-hidden="true" />;
    default:
      return <FileText className={cls} aria-hidden="true" />;
  }
}

const countUpFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function EmptyState({
  demoDocs,
  demoRecoverable,
  onLoadDemo,
  onUploadFiles,
  uploadNotice,
}: EmptyStateProps) {
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = React.useState(false);
  const targetDisplay = formatINR(demoRecoverable);
  const [displayAmount, setDisplayAmount] = React.useState(targetDisplay);

  React.useEffect(() => {
    if (
      typeof window === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setDisplayAmount(targetDisplay);
      return;
    }

    const numericTarget = Number(demoRecoverable);
    if (!Number.isFinite(numericTarget) || numericTarget <= 0) {
      setDisplayAmount(targetDisplay);
      return;
    }

    let raf = 0;
    const startDelay = 340;
    const countDuration = 520; // Total entrance finishes in 860 ms (< 900 ms)
    const mountedAt = performance.now();

    const tick = (now: number) => {
      const elapsed = now - mountedAt;
      if (elapsed < startDelay) {
        setDisplayAmount(countUpFormatter.format(0));
        raf = requestAnimationFrame(tick);
        return;
      }
      const p = Math.min(1, (elapsed - startDelay) / countDuration);
      if (p >= 1) {
        setDisplayAmount(targetDisplay);
        return;
      }
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplayAmount(countUpFormatter.format(numericTarget * eased));
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [demoRecoverable, targetDisplay]);

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    onUploadFiles(Array.from(fileList));
  };

  return (
    <main className="flex-1 bg-[var(--canvas)] px-4 sm:px-6 lg:px-10 py-8 xl:py-12 flex items-center">
      <div className="w-full max-w-[1320px] mx-auto grid grid-cols-1 xl:grid-cols-[minmax(0,1.06fr)_minmax(0,0.94fr)] gap-8 xl:gap-12 items-center">
        {/* Left column: headline, one-line explanation, primary demo CTA, secondary upload, disclaimer */}
        <div className="space-y-6">
          <div className="space-y-3">
            <h1 className="text-[36px] xl:text-[44px] leading-[42px] xl:leading-[52px] font-semibold tracking-tight text-[var(--ink)]">
              Your buyer owes you. Prove it in 20 seconds.
            </h1>
            <p className="text-[16px] leading-6 text-[var(--ink-muted)] max-w-xl">
              DueProof reads your invoices, POs, chats and bank statement, works out what the MSMED
              Act says you are owed, and traces every rupee to its source.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <Button
                type="button"
                onClick={onLoadDemo}
                className="bg-[var(--authority)] text-white hover:bg-[var(--authority)]/90 rounded-[var(--radius-s)] h-12 px-6 text-[15px] font-semibold cursor-pointer"
              >
                Load demo case ({demoDocs.length} documents)
              </Button>
            </div>

            <div className="hidden md:block pt-3 border-t border-[var(--hairline)] space-y-2.5">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-[13px] text-[var(--ink-muted)]">
                  Or upload your own folder:
                </span>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => inputRef.current?.click()}
                  className="border-[var(--hairline-strong)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--row-hover)] rounded-[var(--radius-s)] h-9 px-3.5 text-[13px] font-medium cursor-pointer"
                >
                  Upload documents
                </Button>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  handleFiles(e.dataTransfer.files);
                }}
                onClick={() => inputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    inputRef.current?.click();
                  }
                }}
                className={`flex items-center gap-3 rounded-[var(--radius-m)] border border-dashed px-4 py-4 cursor-pointer transition-colors max-w-xl ${
                  dragOver
                    ? "border-[var(--authority)] bg-[var(--authority-tint)]"
                    : "border-[var(--hairline-strong)] bg-[var(--surface)] hover:bg-[var(--row-hover)]"
                }`}
              >
                <Upload className="size-4 shrink-0 text-[var(--ink-faint)]" aria-hidden="true" />
                <span className="text-[14px] text-[var(--ink-muted)]">
                  Drop PDFs, images, .txt chat exports, .eml or bank .csv
                </span>
              </div>
            </div>

            <input
              ref={inputRef}
              type="file"
              multiple
              accept=".pdf,.png,.jpg,.jpeg,.txt,.eml,.csv"
              className="sr-only"
              aria-label="Upload case documents"
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </div>

          <p className="text-[14px] text-[var(--ink-muted)] md:hidden">
            Open on a laptop to upload and export.
          </p>

          {uploadNotice ? (
            <div
              role="status"
              className="rounded-[var(--radius-m)] border border-[var(--hairline)] bg-[var(--attention-tint)] px-4 py-3 flex items-start gap-2.5 text-[14px] leading-5 text-[var(--ink)] max-w-xl"
            >
              <AlertCircle
                className="size-4 shrink-0 text-[var(--attention)] mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-2">
                <p>{uploadNotice}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onLoadDemo}
                  className="bg-[var(--surface)] border-[var(--hairline-strong)] text-[var(--ink)] cursor-pointer"
                >
                  Load demo case ({demoDocs.length} documents)
                </Button>
              </div>
            </div>
          ) : null}

          <p className="text-[13px] leading-5 text-[var(--ink-faint)] max-w-xl">{DISCLAIMER}</p>
        </div>

        {/* Right column: stack of the 15 real demo file cards + recoverable headline figure */}
        <section
          aria-label="Sample 15-document recovery pack preview"
          className="rounded-[var(--radius-m)] border border-[var(--hairline)] bg-[var(--surface)] p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 text-[13px] text-[var(--ink-muted)]">
            <span className="font-medium text-[var(--ink)]">
              Sample case folder ({demoDocs.length} files)
            </span>
            <span>Synthetic demo data</span>
          </div>

          <ul className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {demoDocs.map((doc, idx) => (
              <li
                key={doc.id}
                style={{ animationDelay: `${idx * 22}ms` }}
                className="hero-card-settle rounded-[var(--radius-s)] border border-[var(--hairline)] bg-[var(--canvas)] px-2.5 py-2 flex items-start gap-2 min-w-0"
              >
                <HeroDocIcon docType={doc.docType} />
                <div className="min-w-0">
                  <div
                    title={doc.filename}
                    className="text-[12px] leading-4 font-medium text-[var(--ink)] truncate"
                  >
                    {truncateMiddle(doc.filename, 19)}
                  </div>
                  <div className="text-[12px] leading-4 text-[var(--ink-muted)] truncate">
                    {formatDocType(doc.docType)}
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <div className="pt-3 border-t border-[var(--hairline)] flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-[13px] text-[var(--ink-muted)]">
              Verified Section 16 claim
            </span>
            <Traceable
              target={{ kind: "summary-recoverable" }}
              aria-label={`Inspect ${targetDisplay} recoverable claim working`}
              className="px-2 py-1 inline-flex items-baseline gap-2"
            >
              <span className="font-data text-[30px] xl:text-[36px] leading-[36px] xl:leading-[42px] font-semibold text-[var(--ink)] tracking-tight">
                {displayAmount}
              </span>
              <span className="text-[14px] font-medium text-[var(--ink-muted)]">recoverable</span>
            </Traceable>
          </div>
        </section>
      </div>
    </main>
  );
}
