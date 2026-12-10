// Live answer to a buyer's excuse. Body: { excuse, lang: "en" | "hi", case: CaseResult }. Demo presets never reach here.
import { z } from "zod";
import { CaseResult } from "../../../contracts";
import { answerExcuse, Lang } from "../../../extract/rebut";

export const maxDuration = 120;

const Body = z.object({ excuse: z.string().trim().min(3).max(2000), lang: Lang, case: CaseResult });

export async function POST(request: Request) {
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await request.json());
  } catch {
    return new Response("Send the buyer's excuse (3 to 2000 characters), a language (en or hi) and the case.", { status: 400 });
  }
  try {
    return Response.json(await answerExcuse(body.case, body.excuse, body.lang, undefined, request.signal));
  } catch (e) {
    return new Response(e instanceof Error ? e.message : String(e), { status: 502 });
  }
}
