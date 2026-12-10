// Serves one synthetic demo-pack file so the demo export can include the originals. Only names in the recorded manifest.
import { readFileSync } from "node:fs";
import { join } from "node:path";

export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const root = process.cwd();
  const ex = JSON.parse(readFileSync(join(root, "fixtures", "extraction.demo.json"), "utf8"));
  const doc = ex.documents.find((d: { filename: string }) => d.filename === name);
  if (!doc) return new Response("Not a demo file.", { status: 404 });
  return new Response(readFileSync(join(root, "demo-pack", doc.filename)), {
    headers: { "content-type": doc.mime, "cache-control": "public, max-age=3600" },
  });
}
