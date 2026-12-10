import type { DocumentArtifact, ProgressEvent, ProgressStep } from "../contracts";

/** The progress lines /api/demo replays: one hash and one read per document, then the engine stages. */
export function demoProgress(documents: DocumentArtifact[]): ProgressEvent[] {
  const steps: [ProgressStep, string, string | null][] = [
    ...documents.map((d): [ProgressStep, string, string] => ["hashing", `Fingerprinting ${d.filename}`, d.id]),
    ...documents.map((d): [ProgressStep, string, string] => ["reading", `Reading ${d.filename}`, d.id]),
    ["verifying", "Checking every excerpt against its file", null],
    ["linking", "Linking orders, invoices, deliveries and payments", null],
    ["eligibility", "Running eligibility checks", null],
    ["reconciling", "Reconciling payments and TDS", null],
    ["interest", "Calculating Section 16 interest", null],
    ["dossier", "Drafting the recovery pack", null],
    ["done", "Case ready", null],
  ];
  return steps.map(([step, message, docId], n) => ({ type: "progress", step, docId, message, pct: Math.round((100 * (n + 1)) / steps.length) }));
}
