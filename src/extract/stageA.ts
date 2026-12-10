// Stage A: Claude reads one document and returns printed facts. It never computes; the engine decides.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { mimeOf, type Reader } from "./pipeline";
import { StageAOutput } from "./schema";

const SYSTEM = `You read one business document from an Indian MSME supplier's payment dispute and return only facts printed in it.

Rules:
- Never compute, total, convert or infer a number. If a value is not printed, use null.
- source.excerpt: copy one line or phrase from the document character for character (Hinglish, spacing and punctuation as printed). It must contain the fact the event rests on: for an order with a written payment term, the payment terms line; for an invoice, the total invoice value line; otherwise the line with its date. Do not translate or tidy it.
- source.page: page number for PDFs and images, else null. source.line: 1-based line number for plain text files and emails, else null.
- Dates: printed dd/mm/yyyy or dd/mm/yy (Indian order) become YYYY-MM-DD.
- Money (amount, taxableValue, gst): digits with exactly two decimals and no commas or symbols, so "Rs 1,18,000.00" becomes "118000.00". Only rewrite the printed figure; never add parts together.
- paymentTermDays and qty: digits only ("60", "1200"); rate: a plain number ("125"). No units or words.
- Every key in refs and fields must be present; use null for anything that does not apply.

docType: udyam, purchase_order, whatsapp_order (an order placed in a chat screenshot), tax_invoice, delivery_challan, lorry_receipt, bank_statement, email, whatsapp_chat.

Events, one per fact, and what to fill:
- udyam_registration: date = date of Udyam registration; refs.udyamNo, refs.gstin if printed; fields enterpriseName, classification (Micro, Small or Medium), majorActivity, nic2, nic5.
- order_placed: date = order date; refs.poNo, refs.gstin (buyer); fields buyerName, buyerAddress, paymentTermDays (the number of days only, e.g. "60", null if no term is written), nature (a few words on what is supplied, e.g. "job work, customer-supplied castings"), itemCode, qty, rate.
- invoice_issued: date = invoice date; amount = the total invoice value as printed; refs.invoiceNo, refs.poNo, refs.gstin (buyer); fields taxableValue, gst (total tax printed), sac or HSN code, itemCode, qty, rate, supplierGstin, orderDate (YYYY-MM-DD, only if an order date is printed and there is no PO number).
- goods_delivered: date = date the buyer received the goods; refs.invoiceNo if the document names the invoice; fields itemCode, qty if printed.
- reminder_sent: a payment reminder or a reply to one; date; fields channel ("email" or "WhatsApp"), from (only when the buyer's side wrote it, e.g. "buyer accounts").
- acknowledgement_of_debt: the buyer admits the payment is due; fields strength ("clear" for a written admission of the amount, "possible" for a promise to pay without an amount).
- written_objection, objection_removed, written_acceptance, payment_received: date and the excerpt that shows it.
A document may hold several events (a chat can confirm a delivery and carry reminders). Return an empty list if it holds none.`;

type ImageType = "image/png" | "image/jpeg" | "image/webp";

export function claudeReader(client = new Anthropic()): Reader {
  return async (file, signal) => {
    const mime = mimeOf(file.name);
    const data = Buffer.from(file.bytes).toString("base64");
    const body = mime === "application/pdf"
      ? { type: "document" as const, source: { type: "base64" as const, media_type: "application/pdf" as const, data } }
      : mime?.startsWith("image/")
        ? { type: "image" as const, source: { type: "base64" as const, media_type: mime as ImageType, data } }
        : { type: "text" as const, text: new TextDecoder().decode(file.bytes) };
    const res = await client.beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      output_config: { effort: "medium", format: betaZodOutputFormat(StageAOutput) },
      messages: [{ role: "user", content: [{ type: "text", text: `File name: ${file.name}` }, body] }],
    }, { signal });
    if (res.stop_reason === "refusal") throw new Error("the model declined to read it");
    if (res.stop_reason === "max_tokens") throw new Error("the answer was cut off");
    if (!res.parsed_output) throw new Error("the answer did not match the expected format");
    return res.parsed_output;
  };
}
