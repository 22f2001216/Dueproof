import { StreamLine, type CaseResult } from "@/contracts";
import type { LocalFileStatus } from "@/components/case-provider";

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true }
    );
  });
}

/**
 * Replays recorded NDJSON ProgressEvent lines with realistic step pacing,
 * then emits the validated CaseResult fixture.
 */
export async function replayDemoStream(
  lines: StreamLine[],
  demoCase: CaseResult,
  onLine: (line: StreamLine) => void,
  signal?: AbortSignal
): Promise<void> {
  for (const line of lines) {
    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
    onLine(line);
    const delay =
      line.type === "progress" && (line.step === "hashing" || line.step === "reading")
        ? 45
        : 150;
    await sleep(delay, signal);
  }
  onLine({ type: "result", case: demoCase });
}

export async function sha256Hex(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const digest = await window.crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function hashFilesInBrowser(files: File[]): Promise<LocalFileStatus[]> {
  const results: LocalFileStatus[] = [];
  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    const hash = await sha256Hex(file);
    results.push({
      id: `upload-${i + 1}`,
      filename: file.name,
      bytes: file.size,
      sha256: hash,
      status: "queued",
    });
  }
  return results;
}

/**
 * Streams NDJSON lines from POST /api/extract (used once Workstream A's API route is wired).
 */
export async function streamLiveExtract(
  files: File[],
  hashes: Record<string, string>,
  onLine: (line: StreamLine) => void,
  signal?: AbortSignal
): Promise<void> {
  const form = new FormData();
  for (const file of files) {
    form.append("files", file);
  }
  form.append("hashes", JSON.stringify(hashes));

  const res = await fetch("/api/extract", {
    method: "POST",
    body: form,
    signal,
  });

  if (!res.ok || !res.body) {
    throw new Error(
      res.status === 404
        ? "Live extraction endpoint (/api/extract) is not connected yet. Use Load demo case (15 documents) to inspect the verified case."
        : `Extraction request failed (${res.status}). Check your files and try again.`
    );
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n");
    buffer = parts.pop() ?? "";
    for (const raw of parts) {
      const trimmed = raw.trim();
      if (!trimmed) continue;
      const parsed = StreamLine.parse(JSON.parse(trimmed));
      onLine(parsed);
    }
  }

  if (buffer.trim()) {
    const parsed = StreamLine.parse(JSON.parse(buffer.trim()));
    onLine(parsed);
  }
}
