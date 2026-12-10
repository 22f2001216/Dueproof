"use client";

import JSZip from "jszip";
import type { CaseResult, Letter } from "@/contracts";

const LETTER_FILENAMES: Record<1 | 2 | 3, string> = {
  1: "01-reconciliation-tax-note.pdf",
  2: "02-demand-notice.pdf",
  3: "03-odr-filing-pack.pdf",
};

function csvEscape(val: string): string {
  if (/[",\n\r]/.test(val)) {
    return `"${val.replaceAll('"', '""')}"`;
  }
  return val;
}

export function buildOdrCsv(caseResult: CaseResult): string {
  const rows = caseResult.dossier.odrRows;
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  const lines = [
    headers.map(csvEscape).join(","),
    ...rows.map((r) => headers.map((h) => csvEscape(r[h] ?? "")).join(",")),
  ];
  return lines.join("\r\n");
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadSingleLetterPdf(
  letter: Letter,
  caseResult: CaseResult
): Promise<void> {
  const { renderLetterPdfBlob } = await import("@/export/letters");
  const blob = await renderLetterPdfBlob(letter, caseResult);
  triggerBlobDownload(blob, LETTER_FILENAMES[letter.tier]);
}

export async function exportRecoveryPackZip(
  caseResult: CaseResult,
  uploadedFiles: File[] = []
): Promise<void> {
  const { renderLetterPdfBlob, renderManifestPdfBlob } = await import("@/export/letters");
  const zip = new JSZip();

  // 1. Three tier letter PDFs
  for (const letter of caseResult.dossier.letters) {
    const pdfBlob = await renderLetterPdfBlob(letter, caseResult);
    zip.file(LETTER_FILENAMES[letter.tier], pdfBlob);
  }

  // 2. ODR worksheet CSV
  zip.file("odr-worksheet.csv", buildOdrCsv(caseResult));

  // 3. Section 63 BSA evidence manifest PDF
  const manifestBlob = await renderManifestPdfBlob(caseResult);
  zip.file("evidence-manifest.pdf", manifestBlob);

  // 4. Originals (uploaded files if present, plus manifest index note)
  if (uploadedFiles.length > 0) {
    const originals = zip.folder("originals");
    for (const file of uploadedFiles) {
      originals?.file(file.name, file);
    }
  } else {
    if (caseResult.synthetic) {
      // Demo case: add the synthetic pack's originals, only where the bytes still match the manifest hash.
      for (const m of caseResult.dossier.manifest) {
        const res = await fetch(`/api/demo/files/${encodeURIComponent(m.filename)}`);
        if (!res.ok) continue;
        const bytes = await res.arrayBuffer();
        const hex = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (x) => x.toString(16).padStart(2, "0")).join("");
        if (hex === m.sha256) zip.file(`originals/${m.filename}`, bytes);
      }
    }
    const indexLines = [
      `Case: ${caseResult.supplier.name} vs ${caseResult.buyer.name}`,
      `As of: ${caseResult.asOf}`,
      "",
      "Original file inventory (attach original files matching these SHA-256 fingerprints when filing):",
      ...caseResult.dossier.manifest.map(
        (m) => `- ${m.filename} | SHA-256: ${m.sha256} | ${m.bytes} bytes`
      ),
      "",
      caseResult.dossier.disclaimer,
    ];
    zip.file("originals/MANIFEST-INDEX.txt", indexLines.join("\r\n"));
  }

  const zipBlob = await zip.generateAsync({ type: "blob" });
  const slug = caseResult.buyer.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  triggerBlobDownload(zipBlob, `dueproof-recovery-pack-${slug}-${caseResult.asOf}.zip`);
}
