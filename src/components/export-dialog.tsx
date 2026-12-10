"use client";

import * as React from "react";
import { CheckCircle2, Download, FileArchive, FileSpreadsheet, FileText } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useCase } from "@/components/case-provider";
import { exportRecoveryPackZip } from "@/export/bundle";

interface ExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onExportSuccess: () => void;
  uploadedFiles?: File[];
}

export function ExportDialog({
  open,
  onOpenChange,
  onExportSuccess,
  uploadedFiles = [],
}: ExportDialogProps) {
  const { caseResult } = useCase();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  if (!caseResult) return null;

  const handleDownload = async () => {
    setBusy(true);
    setError(null);
    try {
      await exportRecoveryPackZip(caseResult, uploadedFiles);
      onOpenChange(false);
      onExportSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate recovery pack zip.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px] bg-[var(--surface)] border border-[var(--hairline)] rounded-[var(--radius-m)]">
        <DialogHeader>
          <DialogTitle className="text-[18px] font-semibold text-[var(--ink)]">
            Export recovery pack
          </DialogTitle>
          <DialogDescription className="text-[14px] text-[var(--ink-muted)]">
            Client-side archive built directly from verified case totals and Section 63 BSA hashes.
          </DialogDescription>
        </DialogHeader>

        <ul className="space-y-2.5 py-2 text-[14px] text-[var(--ink)]">
          <li className="flex items-center gap-2.5">
            <FileText className="size-4 shrink-0 text-[var(--authority)]" aria-hidden="true" />
            <span>3 escalation letters as PDF (Tiers 1, 2 and 3)</span>
          </li>
          <li className="flex items-center gap-2.5">
            <FileSpreadsheet className="size-4 shrink-0 text-[var(--authority)]" aria-hidden="true" />
            <span>
              <span className="font-data">odr-worksheet.csv</span> ({caseResult.dossier.odrRows.length}{" "}
              overdue invoices)
            </span>
          </li>
          <li className="flex items-center gap-2.5">
            <CheckCircle2 className="size-4 shrink-0 text-[var(--authority)]" aria-hidden="true" />
            <span>
              <span className="font-data">evidence-manifest.pdf</span> (Section 63 BSA SHA-256 index)
            </span>
          </li>
          <li className="flex items-center gap-2.5">
            <FileArchive className="size-4 shrink-0 text-[var(--authority)]" aria-hidden="true" />
            <span>{caseResult.documents.length} original files &amp; hash index</span>
          </li>
        </ul>

        <p className="text-[12px] leading-4 text-[var(--ink-muted)] rounded-[var(--radius-s)] bg-[var(--attention-tint)] px-3 py-2">
          {caseResult.dossier.disclaimer}
        </p>

        {error ? (
          <p role="alert" className="text-[13px] text-[var(--overdue)]">
            {error}
          </p>
        ) : null}

        <DialogFooter className="bg-[var(--canvas)] border-t border-[var(--hairline)]">
          <Button
            type="button"
            disabled={busy}
            onClick={handleDownload}
            className="bg-[var(--authority)] text-white hover:bg-[var(--authority)]/90 rounded-[var(--radius-s)] w-full sm:w-auto cursor-pointer"
          >
            <Download className="size-4" aria-hidden="true" />
            {busy ? "Building zip..." : "Download zip"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
