// Live extraction for uploaded files. Request shape is fixed by src/lib/stream.ts: FormData `files` + `hashes` (JSON filename -> sha256).
import { mimeOf, ndjsonResponse, runExtraction } from "../../../extract/pipeline";
import { claudeReader } from "../../../extract/stageA";

export const maxDuration = 300; // 15 documents at 5 at a time can take minutes

const MAX_FILES = 40;
const MAX_BYTES = 20 * 1024 * 1024;
const bad = (message: string) => new Response(message, { status: 400 });

export async function POST(request: Request) {
  let form: FormData;
  let hashes: Record<string, string>;
  try {
    form = await request.formData();
    hashes = JSON.parse(String(form.get("hashes") ?? "{}"));
  } catch {
    return bad("Expected multipart form data with files and hashes.");
  }
  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  if (!files.length || files.length > MAX_FILES) return bad(`Send between 1 and ${MAX_FILES} files.`);
  if (new Set(files.map((f) => f.name)).size !== files.length) return bad("Two files share a name.");
  for (const f of files) {
    if (f.size > MAX_BYTES) return bad(`${f.name} is larger than 20 MB.`);
    if (!mimeOf(f.name)) return bad(`${f.name} is not a PDF, image, CSV, email or text file.`);
  }
  const uploads = await Promise.all(files.map(async (f) =>
    ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()), clientSha256: String(hashes[f.name] ?? "") })));
  const asOf = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }); // YYYY-MM-DD, Indian date
  return ndjsonResponse(runExtraction(uploads, claudeReader(), asOf, request.signal));
}
