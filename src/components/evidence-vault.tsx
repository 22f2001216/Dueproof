"use client";

import * as React from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  FileText,
  Fingerprint,
  Image as ImageIcon,
  Mail,
  MessageSquare,
  XCircle,
} from "lucide-react";
import type { DocumentArtifact } from "@/contracts";
import { useCase } from "@/components/case-provider";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { truncateMiddle } from "@/lib/format";

const GROUPS: Array<{ key: DocumentArtifact["group"]; label: string }> = [
  { key: "udyam", label: "Udyam" },
  { key: "orders", label: "Orders" },
  { key: "invoices", label: "Invoices" },
  { key: "delivery", label: "Delivery" },
  { key: "bank", label: "Bank" },
  { key: "comms", label: "Comms" },
];

function DocIcon({ docType }: { docType: DocumentArtifact["docType"] }) {
  const cls = "size-3.5 shrink-0 text-[var(--ink-faint)]";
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

function DocStatusChip({ status }: { status: DocumentArtifact["status"] }) {
  if (status === "parsed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-[var(--radius-s)] bg-[var(--cleared-tint)] px-1.5 py-0.5 text-[12px] font-medium text-[var(--cleared)] shrink-0">
        <CheckCircle2 className="size-3" aria-hidden="true" />
        Parsed
      </span>
    );
  }
  if (status === "needs_review") {
    return (
      <span className="inline-flex items-center gap-1 rounded-[var(--radius-s)] bg-[var(--attention-tint)] px-1.5 py-0.5 text-[12px] font-medium text-[var(--attention)] shrink-0">
        <AlertTriangle className="size-3" aria-hidden="true" />
        Needs review
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-[var(--radius-s)] bg-[var(--overdue-tint)] px-1.5 py-0.5 text-[12px] font-medium text-[var(--overdue)] shrink-0">
        <XCircle className="size-3" aria-hidden="true" />
        Failed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-[var(--radius-s)] bg-[var(--row-hover)] px-1.5 py-0.5 text-[12px] font-medium text-[var(--ink-muted)] shrink-0">
      {status === "reading" ? "Reading" : "Queued"}
    </span>
  );
}

function HashBadge({ sha256 }: { sha256: string }) {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(sha256);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={handleCopy}
          aria-label="Inspect and copy SHA-256 hash"
          className="p-1 rounded-[var(--radius-s)] text-[var(--ink-faint)] hover:text-[var(--authority)] hover:bg-[var(--row-hover)] cursor-pointer shrink-0"
        >
          {copied ? (
            <Check className="size-3.5 text-[var(--cleared)]" aria-hidden="true" />
          ) : (
            <Fingerprint className="size-3.5" aria-hidden="true" />
          )}
        </button>
      </TooltipTrigger>
      <TooltipContent
        side="right"
        className="max-w-[280px] bg-[var(--surface)] text-[var(--ink)] border border-[var(--hairline-strong)] shadow-sm p-2.5 space-y-1.5"
      >
        <div className="text-[12px] text-[var(--ink-faint)]">SHA-256 fingerprint</div>
        <div className="font-data text-[12px] leading-4 break-all text-[var(--ink)]">{sha256}</div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--authority)] hover:underline cursor-pointer"
        >
          <Copy className="size-3" aria-hidden="true" />
          {copied ? "Copied" : "Copy full hash"}
        </button>
      </TooltipContent>
    </Tooltip>
  );
}

function VaultList({ onSelectDoc }: { onSelectDoc?: () => void }) {
  const { caseResult, openDrawer } = useCase();
  if (!caseResult) return null;

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3 pr-12 xl:pr-4 border-b border-[var(--hairline)] flex items-center gap-2">
        <h2 className="text-[14px] font-semibold text-[var(--ink)]">Evidence vault</h2>
        <span className="font-data text-[12px] rounded-[var(--radius-s)] bg-[var(--row-hover)] px-1.5 py-0.5 text-[var(--ink-muted)]">
          {caseResult.documents.length}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        {GROUPS.map((grp) => {
          const docs = caseResult.documents.filter((d) => d.group === grp.key);
          if (docs.length === 0) return null;

          return (
            <section key={grp.key} className="space-y-1">
              <div className="px-1.5 flex items-center justify-between text-[12px] font-medium text-[var(--ink-muted)]">
                <span>{grp.label}</span>
                <span className="font-data text-[var(--ink-faint)]">{docs.length}</span>
              </div>

              <ul className="space-y-0.5">
                {docs.map((doc) => (
                  <li
                    key={doc.id}
                    className="flex items-center gap-1 rounded-[var(--radius-s)] hover:bg-[var(--row-hover)] pr-1 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        openDrawer({ kind: "document", docId: doc.id }, e.currentTarget);
                        onSelectDoc?.();
                      }}
                      title={doc.filename}
                      className="flex-1 min-w-0 flex items-center gap-2 px-1.5 py-1.5 text-left cursor-pointer rounded-[var(--radius-s)]"
                    >
                      <DocIcon docType={doc.docType} />
                      <span className="text-[13px] text-[var(--ink)] truncate">
                        {truncateMiddle(doc.filename, 20)}
                      </span>
                    </button>
                    <DocStatusChip status={doc.status} />
                    <HashBadge sha256={doc.sha256} />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      <div className="px-4 py-2.5 border-t border-[var(--hairline)] text-[12px] text-[var(--ink-faint)] flex items-center gap-1.5">
        <Fingerprint className="size-3.5 shrink-0" aria-hidden="true" />
        <span>
          <span className="font-data text-[var(--ink-muted)]">{caseResult.documents.length}</span>{" "}
          files hashed
        </span>
      </div>
    </div>
  );
}

interface EvidenceVaultProps {
  mobileOpen: boolean;
  onMobileOpenChange: (open: boolean) => void;
}

export function EvidenceVault({ mobileOpen, onMobileOpenChange }: EvidenceVaultProps) {
  const { caseResult } = useCase();
  if (!caseResult) return null;

  return (
    <>
      {/* 1280 and up: 280px fixed left rail */}
      <aside
        aria-label="Evidence vault"
        className="hidden xl:flex xl:w-[280px] shrink-0 flex-col border-r border-[var(--hairline)] bg-[var(--surface)]"
      >
        <VaultList />
      </aside>

      {/* 1024-1279: collapsed 64px strip with group counts; click opens overlay sheet */}
      <aside
        aria-label="Evidence vault summary"
        className="hidden lg:flex xl:hidden w-16 shrink-0 flex-col items-center border-r border-[var(--hairline)] bg-[var(--surface)] py-3 gap-2"
      >
        {GROUPS.map((grp) => {
          const count = caseResult.documents.filter((d) => d.group === grp.key).length;
          return (
            <button
              key={grp.key}
              type="button"
              onClick={() => onMobileOpenChange(true)}
              title={`${grp.label} (${count})`}
              className="w-12 py-1.5 rounded-[var(--radius-s)] hover:bg-[var(--row-hover)] flex flex-col items-center gap-0.5 cursor-pointer"
            >
              <span className="font-data text-[13px] font-semibold text-[var(--ink)]">
                {count}
              </span>
              <span className="text-[12px] text-[var(--ink-faint)] truncate max-w-full px-1">
                {grp.label}
              </span>
            </button>
          );
        })}
      </aside>

      {/* Overlay Sheet for <1280 */}
      <Sheet open={mobileOpen} onOpenChange={onMobileOpenChange}>
        <SheetContent
          side="left"
          className="w-[300px] sm:max-w-[300px] p-0 bg-[var(--surface)] border-r border-[var(--hairline)]"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Evidence vault</SheetTitle>
          </SheetHeader>
          <VaultList onSelectDoc={() => onMobileOpenChange(false)} />
        </SheetContent>
      </Sheet>
    </>
  );
}
