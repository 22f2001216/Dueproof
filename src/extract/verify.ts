// "LLM reads, code decides": an excerpt counts only if it is literally in the file.
import { extractText, getDocumentProxy } from "unpdf";

export type DocText = { pages: string[] } | { lines: string[] };

// null = no text layer (photo, scan, or a PDF with no extractable text): excerpts stay unverified.
export async function documentText(filename: string, bytes: Uint8Array): Promise<DocText | null> {
  const ext = filename.toLowerCase().split(".").pop();
  if (ext === "pdf") {
    const { text } = await extractText(await getDocumentProxy(new Uint8Array(bytes)));
    return text.some((p) => p.trim()) ? { pages: text } : null;
  }
  if (ext === "txt" || ext === "eml" || ext === "csv") return { lines: new TextDecoder().decode(bytes).split(/\r?\n/) };
  return null;
}

const norm = (s: string) => s.replace(/\s+/g, " ").trim();

export function locate(text: DocText, excerpt: string): { page: number | null; line: number | null; verified: boolean } {
  const want = norm(excerpt);
  if (want) {
    if ("pages" in text) {
      const i = text.pages.findIndex((p) => norm(p).includes(want));
      if (i >= 0) return { page: i + 1, line: null, verified: true };
    } else {
      const i = text.lines.findIndex((l) => norm(l).includes(want));
      if (i >= 0) return { page: null, line: i + 1, verified: true };
    }
  }
  return { page: null, line: null, verified: false };
}
