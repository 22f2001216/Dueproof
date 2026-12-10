"use client";

import * as React from "react";
import { AlertCircle, Upload } from "lucide-react";
import { DISCLAIMER } from "@/contracts";
import { Button } from "@/components/ui/button";

interface EmptyStateProps {
  onLoadDemo: () => void;
  onUploadFiles: (files: File[]) => void;
  uploadNotice: string | null;
}

export function EmptyState({ onLoadDemo, onUploadFiles, uploadNotice }: EmptyStateProps) {
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = React.useState(false);

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    onUploadFiles(Array.from(fileList));
  };

  return (
    <main className="flex-1 bg-[var(--canvas)] px-4 sm:px-6 lg:px-10 py-10 lg:py-16">
      <div className="max-w-2xl space-y-6">
        <div className="space-y-2.5">
          <h1 className="text-[28px] sm:text-[32px] leading-[36px] sm:leading-[40px] font-semibold tracking-tight text-[var(--ink)]">
            Recover what your buyers owe you.
          </h1>
          <p className="text-[16px] leading-6 text-[var(--ink)] font-medium">
            Turn a supplier&apos;s invoices, POs and bank statement into a filed MSME
            delayed-payment claim, with every rupee traced to its source.
          </p>
          <p className="text-[14px] leading-5 text-[var(--ink-muted)]">
            Add your Udyam certificate, purchase orders, invoices, delivery proofs, bank statement
            and buyer chats. DueProof works out what is overdue, the interest the law adds, and what
            proof is missing.
          </p>
        </div>

        <div className="space-y-4">
          <div>
            <Button
              type="button"
              onClick={onLoadDemo}
              className="bg-[var(--authority)] text-white hover:bg-[var(--authority)]/90 rounded-[var(--radius-s)] h-11 px-5 text-[14px] font-semibold cursor-pointer"
            >
              Load demo case (15 documents)
            </Button>
          </div>

          <div className="hidden md:block pt-2 border-t border-[var(--hairline)] space-y-2.5">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-[13px] text-[var(--ink-muted)]">
                Or test with your own documents:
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

        {/* Drop zone */}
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
          className={`hidden md:flex items-center gap-3 rounded-[var(--radius-m)] border border-dashed px-5 py-6 cursor-pointer transition-colors ${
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

        {uploadNotice ? (
          <div
            role="status"
            className="rounded-[var(--radius-m)] border border-[var(--hairline)] bg-[var(--attention-tint)] px-4 py-3 flex items-start gap-2.5 text-[14px] leading-5 text-[var(--ink)]"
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
                Load demo case (15 documents)
              </Button>
            </div>
          </div>
        ) : null}

        <p className="text-[13px] leading-5 text-[var(--ink-faint)]">{DISCLAIMER}</p>
      </div>
    </main>
  );
}
