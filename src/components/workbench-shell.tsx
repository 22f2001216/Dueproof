"use client";

import * as React from "react";
import { CheckCircle2, FolderOpen } from "lucide-react";
import type { CaseResult, Letter, StreamLine } from "@/contracts";
import { CaseProvider, useCase, type WorkbenchTab } from "@/components/case-provider";
import { AppHeader } from "@/components/app-header";
import { EmptyState } from "@/components/empty-state";
import { ProcessingView } from "@/components/processing-view";
import { SummaryStrip } from "@/components/summary-strip";
import { EvidenceVault } from "@/components/evidence-vault";
import { LedgerTimelineTab } from "@/components/ledger-timeline-tab";
import { EvidenceGraphTab } from "@/components/evidence-graph-tab";
import { DossierTab } from "@/components/dossier-tab";
import { ProvenanceDrawer } from "@/components/provenance-drawer";
import { ExportDialog } from "@/components/export-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RecoveryPlan } from "@/components/recovery-plan";
import { RebutTab } from "@/components/rebut-tab";
import { Button } from "@/components/ui/button";
import { downloadSingleLetterPdf } from "@/export/bundle";
import { shortHash } from "@/lib/format";
import { hashFilesInBrowser, replayDemoStream, streamLiveExtract } from "@/lib/stream";

interface WorkbenchInnerProps {
  demoCase: CaseResult;
  demoLines: StreamLine[];
}

function WorkbenchInner({ demoCase, demoLines }: WorkbenchInnerProps) {
  const {
    caseResult,
    setCaseResult,
    setProgressEvents,
    isProcessing,
    setIsProcessing,
    setStreamError,
    processingFiles,
    setProcessingFiles,
    activeTab,
    setActiveTab,
    drawerTarget,
    resetCase,
  } = useCase();

  const [exportOpen, setExportOpen] = React.useState(false);
  const [vaultSheetOpen, setVaultSheetOpen] = React.useState(false);
  const [uploadNotice, setUploadNotice] = React.useState<string | null>(null);
  const [uploadedFiles, setUploadedFiles] = React.useState<File[]>([]);
  const [toastMessage, setToastMessage] = React.useState<string | null>(null);
  const abortRef = React.useRef<AbortController | null>(null);

  React.useEffect(() => {
    if (drawerTarget && !caseResult && !isProcessing) {
      setCaseResult(demoCase);
    }
  }, [drawerTarget, caseResult, isProcessing, demoCase, setCaseResult]);

  React.useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const showToast = React.useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 4000);
  }, []);

  const handleCancelProcessing = React.useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    resetCase();
    setUploadedFiles([]);
    setUploadNotice(null);
  }, [resetCase]);

  const handleLoadDemo = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    resetCase();
    setUploadedFiles([]);
    setUploadNotice(null);
    setIsProcessing(true);

    try {
      await replayDemoStream(
        demoLines,
        demoCase,
        (line) => {
          if (line.type === "progress") {
            setProgressEvents((prev) => [...prev, line]);
          } else if (line.type === "error") {
            setStreamError(line.message);
            setUploadNotice(line.message);
            setIsProcessing(false);
          } else if (line.type === "result") {
            setCaseResult(line.case);
            setIsProcessing(false);
          }
        },
        controller.signal
      );
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        const msg = err instanceof Error ? err.message : "Could not load demo case.";
        setStreamError(msg);
        setUploadNotice(msg);
        setIsProcessing(false);
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsProcessing(false);
      }
    }
  };

  const handleUploadFiles = async (files: File[]) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    resetCase();
    setUploadedFiles(files);
    setUploadNotice(null);
    const hashed = await hashFilesInBrowser(files);
    const hashMap: Record<string, string> = {};
    for (const h of hashed) {
      hashMap[h.filename] = h.sha256;
    }

    try {
      setProcessingFiles(hashed);
      setIsProcessing(true);
      await streamLiveExtract(
        files,
        hashMap,
        (line) => {
          if (line.type === "progress") {
            setProgressEvents((prev) => [...prev, line]);
          } else if (line.type === "error") {
            setStreamError(line.message);
            setUploadNotice(line.message);
            setIsProcessing(false);
          } else if (line.type === "result") {
            setCaseResult(line.case);
            setIsProcessing(false);
          }
        },
        controller.signal
      );
    } catch (err) {
      setIsProcessing(false);
      if ((err as Error).name !== "AbortError") {
        const firstHash = hashed[0] ? shortHash(hashed[0].sha256) : "";
        const baseMsg =
          err instanceof Error ? err.message : "Upload extraction is currently unavailable.";
        setUploadNotice(
          `Hashed ${files.length} file${files.length === 1 ? "" : "s"} in your browser${
            firstHash ? ` (${firstHash}…)` : ""
          }. ${baseMsg}`
        );
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsProcessing(false);
      }
    }
  };

  const handleDownloadLetterPdf = async (letter: Letter) => {
    if (!caseResult) return;
    await downloadSingleLetterPdf(letter, caseResult);
    showToast("Letter PDF downloaded");
  };

  const activeProcessingDocs =
    processingFiles.length > 0 ? processingFiles : demoCase.documents;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--canvas)]">
      <AppHeader onOpenExport={() => setExportOpen(true)} />

      {!caseResult && !isProcessing ? (
        <EmptyState
          demoDocs={demoCase.documents}
          demoRecoverable={demoCase.totals.recoverable}
          onLoadDemo={handleLoadDemo}
          onUploadFiles={handleUploadFiles}
          uploadNotice={uploadNotice}
        />
      ) : null}

      {isProcessing ? (
        <ProcessingView docs={activeProcessingDocs} onCancel={handleCancelProcessing} />
      ) : null}

      {caseResult && !isProcessing ? (
        <div className="flex-1 flex flex-col min-h-0">
          <SummaryStrip />

          <div className="flex-1 flex min-h-0">
            <EvidenceVault
              mobileOpen={vaultSheetOpen}
              onMobileOpenChange={setVaultSheetOpen}
            />

            <main className="flex-1 min-w-0 bg-[var(--canvas)] px-4 sm:px-6 py-4 overflow-y-auto">
              <Tabs
                value={activeTab}
                onValueChange={(v) => setActiveTab(v as WorkbenchTab)}
                className="gap-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hairline)] pb-1">
                  <TabsList
                    variant="line"
                    className="gap-4 p-0 min-h-9 h-auto bg-transparent flex-wrap"
                  >
                    <TabsTrigger
                      value="plan"
                      className="px-1 pb-2 text-[14px] font-medium text-[var(--ink-muted)] data-active:text-[var(--ink)] after:bg-[var(--authority)] cursor-pointer"
                    >
                      Recovery plan
                    </TabsTrigger>
                    <TabsTrigger
                      value="rebut"
                      className="px-1 pb-2 text-[14px] font-medium text-[var(--ink-muted)] data-active:text-[var(--ink)] after:bg-[var(--authority)] cursor-pointer"
                    >
                      Answer an excuse
                    </TabsTrigger>
                    <TabsTrigger
                      value="ledger"
                      className="px-1 pb-2 text-[14px] font-medium text-[var(--ink-muted)] data-active:text-[var(--ink)] after:bg-[var(--authority)] cursor-pointer"
                    >
                      Ledger and timeline
                    </TabsTrigger>
                    <TabsTrigger
                      value="graph"
                      className="px-1 pb-2 text-[14px] font-medium text-[var(--ink-muted)] data-active:text-[var(--ink)] after:bg-[var(--authority)] cursor-pointer"
                    >
                      Evidence graph
                    </TabsTrigger>
                    <TabsTrigger
                      value="dossier"
                      className="px-1 pb-2 text-[14px] font-medium text-[var(--ink-muted)] data-active:text-[var(--ink)] after:bg-[var(--authority)] cursor-pointer"
                    >
                      Recovery dossier
                    </TabsTrigger>
                  </TabsList>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setVaultSheetOpen(true)}
                    className="lg:hidden border-[var(--hairline-strong)] bg-[var(--surface)] text-[var(--ink)] rounded-[var(--radius-s)] h-8 px-2.5 text-[13px] cursor-pointer"
                  >
                    <FolderOpen className="size-3.5" aria-hidden="true" />
                    Documents ({caseResult.documents.length})
                  </Button>
                </div>

                <TabsContent value="plan" className="mt-0">
                  <RecoveryPlan onOpenLetters={() => setActiveTab("dossier")} onOpenGraph={() => setActiveTab("graph")} />
                </TabsContent>

                <TabsContent value="rebut" className="mt-0">
                  <RebutTab />
                </TabsContent>

                <TabsContent value="ledger" className="mt-0">
                  <LedgerTimelineTab />
                </TabsContent>

                <TabsContent value="graph" className="mt-0">
                  <EvidenceGraphTab />
                </TabsContent>

                <TabsContent value="dossier" className="mt-0">
                  <DossierTab onDownloadLetterPdf={handleDownloadLetterPdf} />
                </TabsContent>
              </Tabs>
            </main>
          </div>
        </div>
      ) : null}

      <ProvenanceDrawer />
      <ExportDialog
        open={exportOpen}
        onOpenChange={setExportOpen}
        onExportSuccess={() => showToast("Recovery pack downloaded")}
        uploadedFiles={uploadedFiles}
      />

      {toastMessage ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-[var(--radius-m)] border border-[var(--hairline-strong)] bg-[var(--surface)] px-4 py-2.5 text-[14px] font-medium text-[var(--ink)] shadow-[0_8px_24px_rgb(15_23_42/0.12)]"
        >
          <CheckCircle2 className="size-4 text-[var(--cleared)] shrink-0" aria-hidden="true" />
          <span>{toastMessage}</span>
        </div>
      ) : null}
    </div>
  );
}

export function WorkbenchShell({ demoCase, demoLines }: WorkbenchInnerProps) {
  return (
    <CaseProvider>
      <WorkbenchInner demoCase={demoCase} demoLines={demoLines} />
    </CaseProvider>
  );
}
