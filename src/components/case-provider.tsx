"use client";

import * as React from "react";
import type { CaseResult, ProgressEvent } from "@/contracts";
import type { TraceableTarget } from "@/lib/targets";

export type WorkbenchTab = "plan" | "rebut" | "ledger" | "graph" | "dossier";

export interface LocalFileStatus {
  id: string;
  filename: string;
  bytes: number;
  sha256: string;
  status: "queued" | "reading" | "parsed" | "needs_review" | "failed";
}

interface CaseContextValue {
  caseResult: CaseResult | null;
  setCaseResult: React.Dispatch<React.SetStateAction<CaseResult | null>>;
  progressEvents: ProgressEvent[];
  setProgressEvents: React.Dispatch<React.SetStateAction<ProgressEvent[]>>;
  isProcessing: boolean;
  setIsProcessing: React.Dispatch<React.SetStateAction<boolean>>;
  streamError: string | null;
  setStreamError: React.Dispatch<React.SetStateAction<string | null>>;
  processingFiles: LocalFileStatus[];
  setProcessingFiles: React.Dispatch<React.SetStateAction<LocalFileStatus[]>>;
  activeTab: WorkbenchTab;
  setActiveTab: (tab: WorkbenchTab) => void;
  drawerTarget: TraceableTarget | null;
  openDrawer: (target: TraceableTarget, triggerEl?: HTMLElement | null) => void;
  closeDrawer: () => void;
  returnFocusToTrigger: () => void;
  checkedMissingIds: Record<string, boolean>;
  toggleMissingChecked: (id: string) => void;
  resetCase: () => void;
}

const CaseContext = React.createContext<CaseContextValue | null>(null);

export function CaseProvider({ children }: { children: React.ReactNode }) {
  const [caseResult, setCaseResult] = React.useState<CaseResult | null>(null);
  const [progressEvents, setProgressEvents] = React.useState<ProgressEvent[]>([]);
  const [isProcessing, setIsProcessing] = React.useState(false);
  const [streamError, setStreamError] = React.useState<string | null>(null);
  const [processingFiles, setProcessingFiles] = React.useState<LocalFileStatus[]>([]);
  const [activeTab, setActiveTab] = React.useState<WorkbenchTab>("plan");
  const [drawerTarget, setDrawerTarget] = React.useState<TraceableTarget | null>(null);
  const [checkedMissingIds, setCheckedMissingIds] = React.useState<Record<string, boolean>>({});

  const lastTriggerRef = React.useRef<HTMLElement | null>(null);

  const openDrawer = React.useCallback(
    (target: TraceableTarget, triggerEl?: HTMLElement | null) => {
      if (triggerEl) {
        lastTriggerRef.current = triggerEl;
      } else if (document.activeElement instanceof HTMLElement) {
        lastTriggerRef.current = document.activeElement;
      }
      setDrawerTarget(target);
    },
    []
  );

  const returnFocusToTrigger = React.useCallback(() => {
    const el = lastTriggerRef.current;
    if (el && el.isConnected) {
      requestAnimationFrame(() => {
        el.focus();
      });
    }
  }, []);

  const closeDrawer = React.useCallback(() => {
    setDrawerTarget(null);
    returnFocusToTrigger();
  }, [returnFocusToTrigger]);

  const toggleMissingChecked = React.useCallback((id: string) => {
    setCheckedMissingIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const resetCase = React.useCallback(() => {
    setCaseResult(null);
    setProgressEvents([]);
    setIsProcessing(false);
    setStreamError(null);
    setProcessingFiles([]);
    setDrawerTarget(null);
    setCheckedMissingIds({});
    setActiveTab("plan");
  }, []);

  const value = React.useMemo<CaseContextValue>(
    () => ({
      caseResult,
      setCaseResult,
      progressEvents,
      setProgressEvents,
      isProcessing,
      setIsProcessing,
      streamError,
      setStreamError,
      processingFiles,
      setProcessingFiles,
      activeTab,
      setActiveTab,
      drawerTarget,
      openDrawer,
      closeDrawer,
      returnFocusToTrigger,
      checkedMissingIds,
      toggleMissingChecked,
      resetCase,
    }),
    [
      caseResult,
      progressEvents,
      isProcessing,
      streamError,
      processingFiles,
      activeTab,
      drawerTarget,
      openDrawer,
      closeDrawer,
      returnFocusToTrigger,
      checkedMissingIds,
      toggleMissingChecked,
      resetCase,
    ]
  );

  return <CaseContext.Provider value={value}>{children}</CaseContext.Provider>;
}

export function useCase(): CaseContextValue {
  const ctx = React.useContext(CaseContext);
  if (!ctx) {
    throw new Error("useCase must be used inside CaseProvider");
  }
  return ctx;
}
