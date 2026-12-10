// Server-side replay of the recorded demo extraction through the real engine. No model call.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { StreamLine } from "../../../contracts";
import { buildCase, demoProgress, parseBankCsv } from "../../../engine";
import { ndjsonResponse } from "../../../extract/pipeline";

export async function GET() {
  const root = process.cwd();
  const ex = JSON.parse(readFileSync(join(root, "fixtures", "extraction.demo.json"), "utf8"));
  const csvDoc = ex.documents.find((d: { mime: string }) => d.mime === "text/csv");
  const csv = readFileSync(join(root, "demo-pack", csvDoc.filename), "utf8");
  const lines: StreamLine[] = [
    ...demoProgress(ex.documents),
    { type: "result", case: buildCase({ ...ex, statements: [parseBankCsv(csvDoc.id, csv)] }) },
  ];
  return ndjsonResponse(lines);
}
