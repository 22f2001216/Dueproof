import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CaseResult, StreamLine } from "@/contracts";
import { WorkbenchShell } from "@/components/workbench-shell";

async function loadDemoFixtures(): Promise<{
  demoCase: CaseResult;
  demoLines: StreamLine[];
}> {
  "use cache";
  const root = process.cwd();
  const caseRaw = readFileSync(join(root, "fixtures", "case.demo.json"), "utf8");
  const progressRaw = readFileSync(join(root, "fixtures", "progress.demo.ndjson"), "utf8");

  const demoCase = CaseResult.parse(JSON.parse(caseRaw));
  const demoLines = progressRaw
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => StreamLine.parse(JSON.parse(line)));

  return { demoCase, demoLines };
}

export default async function WorkbenchPage() {
  const { demoCase, demoLines } = await loadDemoFixtures();
  return <WorkbenchShell demoCase={demoCase} demoLines={demoLines} />;
}
