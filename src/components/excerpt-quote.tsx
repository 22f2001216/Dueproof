"use client";

import { AlertTriangle, CheckCircle2, FileText } from "lucide-react";
import type { DocumentArtifact, SourceRef } from "@/contracts";
import { useCase } from "@/components/case-provider";

interface ExcerptQuoteProps {
  source: SourceRef;
  documents: DocumentArtifact[];
}

export function ExcerptQuote({ source, documents }: ExcerptQuoteProps) {
  const { openDrawer } = useCase();
  const doc = documents.find((d) => d.id === source.docId);

  const locationParts: string[] = [];
  if (source.page !== null) locationParts.push(`Page ${source.page}`);
  if (source.line !== null) locationParts.push(`Line ${source.line}`);
  const locationLabel = locationParts.join(", ");

  return (
    <div className="rounded-[var(--radius-m)] border border-[var(--hairline)] bg-[var(--canvas)] p-3 space-y-2">
      <blockquote className="border-l-2 border-[var(--hairline-strong)] pl-3 text-[13px] leading-5 text-[var(--ink)] break-words">
        {source.excerpt}
      </blockquote>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] leading-4">
        <div className="flex items-center gap-1.5 text-[var(--ink-muted)] min-w-0">
          <FileText className="size-3.5 shrink-0 text-[var(--ink-faint)]" aria-hidden="true" />
          <button
            type="button"
            onClick={(e) => openDrawer({ kind: "document", docId: source.docId }, e.currentTarget)}
            className="font-medium text-[var(--authority)] hover:underline truncate cursor-pointer rounded-[var(--radius-s)]"
          >
            {doc ? doc.filename : source.docId}
          </button>
          {locationLabel ? (
            <span className="text-[var(--ink-faint)] shrink-0">({locationLabel})</span>
          ) : null}
        </div>

        {source.verified ? (
          <span className="inline-flex items-center gap-1 rounded-[var(--radius-s)] bg-[var(--cleared-tint)] px-2 py-0.5 text-[12px] font-medium text-[var(--cleared)]">
            <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
            Matched in file
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-[var(--radius-s)] bg-[var(--attention-tint)] px-2 py-0.5 text-[12px] font-medium text-[var(--attention)]">
            <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
            Read from image, check against original
          </span>
        )}
      </div>
    </div>
  );
}
