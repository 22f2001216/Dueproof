"use client";

import { Document, Page, StyleSheet, Text, View, pdf } from "@react-pdf/renderer";
import type { CaseResult, Letter } from "@/contracts";
import { formatBytes, formatDate } from "@/lib/format";

function pdfSafe(text: string): string {
  return text.replaceAll("₹", "Rs. ").replace(/\*\*/g, "");
}

const styles = StyleSheet.create({
  page: {
    paddingTop: 42,
    paddingBottom: 48,
    paddingHorizontal: 46,
    fontFamily: "Helvetica",
    fontSize: 10,
    lineHeight: 1.45,
    color: "#0F172A",
  },
  header: {
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    paddingBottom: 10,
    marginBottom: 14,
  },
  brand: {
    fontSize: 9,
    color: "#1E3A8A",
    fontFamily: "Helvetica-Bold",
    marginBottom: 4,
  },
  title: {
    fontSize: 15,
    fontFamily: "Helvetica-Bold",
    color: "#0F172A",
    marginBottom: 6,
  },
  metaRow: {
    fontSize: 9.5,
    color: "#475569",
    marginBottom: 2,
  },
  metaLabel: {
    fontFamily: "Helvetica-Bold",
    color: "#0F172A",
  },
  paragraph: {
    marginBottom: 9,
    fontSize: 10,
    color: "#0F172A",
  },
  table: {
    borderWidth: 1,
    borderColor: "#CBD5E1",
    marginVertical: 10,
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  tableHeaderRow: {
    flexDirection: "row",
    backgroundColor: "#F8FAFC",
    borderBottomWidth: 1,
    borderBottomColor: "#CBD5E1",
  },
  tableTotalRow: {
    flexDirection: "row",
    backgroundColor: "#F8FAFC",
  },
  cell: {
    flex: 1,
    paddingVertical: 5,
    paddingHorizontal: 6,
    fontSize: 8.5,
  },
  cellRight: {
    flex: 1,
    paddingVertical: 5,
    paddingHorizontal: 6,
    fontSize: 8.5,
    textAlign: "right",
  },
  cellBold: {
    fontFamily: "Helvetica-Bold",
  },
  disclaimerBox: {
    marginTop: 14,
    padding: 8,
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    fontSize: 8.5,
    color: "#475569",
  },
});

function LetterDocument({ letter, caseResult }: { letter: Letter; caseResult: CaseResult }) {
  const blocks = letter.bodyMarkdown.split(/\n\n+/);

  return (
    <Document title={letter.title} author="DueProof">
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.brand}>
            DueProof · {pdfSafe(caseResult.supplier.name)} · As of {formatDate(caseResult.asOf)}
          </Text>
          <Text style={styles.title}>{pdfSafe(letter.title)}</Text>
          <Text style={styles.metaRow}>
            <Text style={styles.metaLabel}>To: </Text>
            {pdfSafe(letter.to)}
          </Text>
          <Text style={styles.metaRow}>
            <Text style={styles.metaLabel}>Subject: </Text>
            {pdfSafe(letter.subject)}
          </Text>
        </View>

        {blocks.map((block, bIdx) => {
          const lines = block.trim().split("\n");
          const isTable = lines.length >= 2 && lines[0].trim().startsWith("|");

          if (isTable) {
            const parseRow = (line: string) =>
              line
                .trim()
                .replace(/^\|/, "")
                .replace(/\|$/, "")
                .split("|")
                .map((c) => pdfSafe(c.trim()));

            const headers = parseRow(lines[0]);
            const rows = lines.slice(2).map(parseRow);

            return (
              <View key={bIdx} style={styles.table}>
                <View style={styles.tableHeaderRow}>
                  {headers.map((h, i) => (
                    <Text
                      key={i}
                      style={[i >= 2 ? styles.cellRight : styles.cell, styles.cellBold]}
                    >
                      {h}
                    </Text>
                  ))}
                </View>
                {rows.map((cells, rIdx) => {
                  const isTotal = (cells[0] ?? "").toLowerCase() === "total";
                  return (
                    <View
                      key={rIdx}
                      style={isTotal ? styles.tableTotalRow : styles.tableRow}
                    >
                      {cells.map((cell, cIdx) => (
                        <Text
                          key={cIdx}
                          style={[
                            cIdx >= 2 ? styles.cellRight : styles.cell,
                            isTotal ? styles.cellBold : {},
                          ]}
                        >
                          {cell}
                        </Text>
                      ))}
                    </View>
                  );
                })}
              </View>
            );
          }

          return (
            <Text key={bIdx} style={styles.paragraph}>
              {pdfSafe(block)}
            </Text>
          );
        })}

        <View style={styles.disclaimerBox}>
          <Text>{pdfSafe(caseResult.dossier.disclaimer)}</Text>
        </View>
      </Page>
    </Document>
  );
}

function ManifestDocument({ caseResult }: { caseResult: CaseResult }) {
  return (
    <Document title="Section 63 BSA Evidence Manifest" author="DueProof">
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.brand}>
            DueProof · Section 63(4) BSA Evidence Manifest · As of {formatDate(caseResult.asOf)}
          </Text>
          <Text style={styles.title}>Electronic Evidence &amp; Hash Manifest</Text>
          <Text style={styles.metaRow}>
            <Text style={styles.metaLabel}>Supplier: </Text>
            {pdfSafe(caseResult.supplier.name)} ({caseResult.supplier.udyamNo})
          </Text>
          <Text style={styles.metaRow}>
            <Text style={styles.metaLabel}>Buyer: </Text>
            {pdfSafe(caseResult.buyer.name)} (GSTIN {caseResult.buyer.gstin})
          </Text>
        </View>

        <View style={styles.table}>
          <View style={styles.tableHeaderRow}>
            <Text style={[styles.cell, styles.cellBold, { flex: 1.3 }]}>Filename</Text>
            <Text style={[styles.cell, styles.cellBold, { flex: 1.6 }]}>SHA-256</Text>
            <Text style={[styles.cellRight, styles.cellBold, { flex: 0.6 }]}>Size</Text>
            <Text style={[styles.cell, styles.cellBold, { flex: 1.6 }]}>How to export original</Text>
          </View>
          {caseResult.dossier.manifest.map((m) => (
            <View key={m.docId} style={styles.tableRow}>
              <Text style={[styles.cell, { flex: 1.3 }]}>{pdfSafe(m.filename)}</Text>
              <Text style={[styles.cell, { flex: 1.6, fontSize: 7.5 }]}>{m.sha256}</Text>
              <Text style={[styles.cellRight, { flex: 0.6 }]}>{formatBytes(m.bytes)}</Text>
              <Text style={[styles.cell, { flex: 1.6 }]}>{pdfSafe(m.howToExport)}</Text>
            </View>
          ))}
        </View>

        <View style={styles.disclaimerBox}>
          <Text>{pdfSafe(caseResult.dossier.disclaimer)}</Text>
        </View>
      </Page>
    </Document>
  );
}

export async function renderLetterPdfBlob(
  letter: Letter,
  caseResult: CaseResult
): Promise<Blob> {
  return pdf(<LetterDocument letter={letter} caseResult={caseResult} />).toBlob();
}

export async function renderManifestPdfBlob(caseResult: CaseResult): Promise<Blob> {
  return pdf(<ManifestDocument caseResult={caseResult} />).toBlob();
}
