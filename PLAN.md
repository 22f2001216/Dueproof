# DueProof: Master Build Plan

DueProof turns a messy folder of MSE trade documents into a checked, cited recovery pack: what is owed, since when, with how much Section 16 interest, what proof is missing, and three escalating letters.

Rule one of the whole build: **the model reads, the code decides.** Claude extracts facts with verbatim excerpts. Every date, rupee amount, interest figure, TDS verdict and eligibility verdict is computed by plain TypeScript with unit tests.

Companion file: `DESIGN.md` (UI spec). Work split and kickoff prompts are in section 9.

---

## 0. Research corrections to the original brief

Verified on 10 Dec 2026. Where the brief and the sources differ, the plan follows the sources.

| Brief said | What the sources say | What we do |
|---|---|---|
| "31.8% of Samadhaan applications rejected" | Not found. Economic Survey 2024-25: 60,714 of 2,20,704 applications rejected (about 27.5%). | Pitch says "more than 1 in 4 applications rejected" and cites the Survey. |
| Udyam must pre-date the contract (*Silpi Industries*) is settled law | *Silpi* (2021) is still applied, but the Supreme Court referred the question to a three-judge bench in *NBCC v. State of W.B.* (Jan 2025). | Eligibility gate shows this as a **warning with the citation**, not a hard block. |
| Bank Rate 5.75% from 7 Oct 2026 | The 7 Oct 2026 repo hike to 5.50% is confirmed. Bank Rate = MSF = repo + 0.25%, so 5.75% is derived, not read from a 2026 RBI release. The 4 Dec 2026 Bank Rate of 6.25% is reported directly. | Rate table ships with a `source` field per row; verify the Oct row on rbi.org.in before the demo. |
| Use `claude-sonnet` | Current default is Claude Opus 5.5 (`claude-opus-5-5`). | Opus 5.5 at effort `medium` for extraction. Swap to `claude-sonnet-5-5` only if cost matters. |
| Citations everywhere via the API | The API's citations feature cannot be combined with structured outputs (returns 400). | Model returns `excerpt` + `page`/`line` inside the JSON; the engine string-matches every excerpt against the document text. Unmatched excerpt = amber "unverified" chip. |
| WhatsApp "haan ji next week release kar denge" resets limitation | Limitation Act s.18 needs a signed written acknowledgement; a WhatsApp message is arguable, not certain. | Shown as "possible acknowledgement, confirm with advocate". |

Confirmed as stated in the brief: Samadhaan closed to new filings on 15 Oct 2025 and new cases go to `odr.msme.gov.in`; Section 43B(h) is now Section 37(2)(g) of the Income-tax Act, 2025 (in force 1 Apr 2026, applies from tax year 2026-27; older invoices still cite 43B(h)); TDS is consolidated in Section 393; Section 63(4) BSA certificates carry a hash (SHA-256 accepted; upheld in *Pune Bar Association v. UoI*, 2026); ₹8.1 lakh crore estimate (Economic Survey 2025-26); 2,56,892 cases / ₹55,244.26 crore filed, ₹22,096.62 crore outstanding (Rajya Sabha reply, March 2026, per KNN). The parliament figure rests on press coverage, not the reply PDF.

---

## 1. Tech stack (one repo, one language, one deploy)

| Layer | Choice | Why |
|---|---|---|
| App | Next.js (App Router, latest via `create-next-app@latest`) + TypeScript | UI and API in one process, deploys to Vercel with zero config |
| UI | Tailwind CSS + shadcn/ui (`npx shadcn@latest init`) | Sheet (drawer), Tabs, Table, Badge, Tooltip out of the box |
| Contracts | `zod` | One schema = runtime validation + TS types + Claude structured output format |
| LLM | `@anthropic-ai/sdk`, `client.messages.parse` with `output_config.format: zodOutputFormat(Schema)` from `@anthropic-ai/sdk/helpers/zod`, model `claude-opus-5-5`, `output_config.effort: "medium"` | Schema-valid JSON, native PDF and image input |
| Money math | `decimal.js` | No float drift in compounding |
| PDF text | `unpdf` | Text layer for excerpt verification |
| Hashing | Web Crypto `crypto.subtle.digest("SHA-256")` in the browser, recomputed with Node `crypto` on the server | Hash before upload; server confirms the bytes it read are the bytes the user hashed |
| Export | `@react-pdf/renderer` for letters and manifest, `jszip` for the ODR bundle | Deterministic PDFs, runs client-side |
| Tests | `vitest` | Fast, TS-native |
| Demo pack generator | Playwright (HTML templates to PDF/PNG) | Realistic-looking docs; the scanned LR gets CSS rotate + blur + grayscale, screenshot to JPG |

No Python service, no database. Case state lives in memory on the client; a refresh reloads from the uploaded files or the demo fixture.

**Demo safety:** "Load 15-document case pack" replays a recorded extraction (`fixtures/extraction.demo.json`) through the real engine, with the real step timings. A second button, "Run live extraction", calls Claude on the same files. The stage demo never depends on Wi-Fi; the live button proves it is not faked.

---

## 2. Architecture

```
Browser                                   Server (Next.js route handlers)
-------                                   -------------------------------
files --SHA-256--> POST /api/extract ---> Stage A: per-document extraction (parallel, 15 calls)
                    (multipart)             Claude: document -> ExtractedEvent[] with excerpts
                                          > excerpt verifier (string match vs unpdf/plain text)
                                          Stage B: engine.buildCase(artifacts, events, asOf)
                   <-- NDJSON stream ----   ProgressEvent ... ProgressEvent, then {type:"result", case}
CaseResult --> Workbench UI --> Export (react-pdf + jszip, client-side)
```

Stage A (model) only fills `ExtractedEvent`s. It never computes due dates, interest, TDS, or verdicts.

Stage B (engine, pure functions in `src/engine/`):
1. `link.ts` joins events into invoice chains by document numbers (PO no., invoice no.) found in excerpts; bank lines link by invoice number in the narration, else by amount match (gross, or gross minus a TDS rate).
2. `eligibility.ts` runs the gate (section 3.1).
3. `dates.ts` computes acceptance, due date, appointed day (section 3.2).
4. `tds.ts` classifies each payment (section 3.4).
5. `interest.ts` computes Section 16 interest with rate segments (section 3.3).
6. `evidence.ts` builds the per-invoice evidence chain and missing-proof flags.
7. `dossier.ts` fills the three letter templates and the ODR worksheet from computed values only.

### Folder layout

```
dueproof/
  src/
    contracts/            # zod schemas (section 4) - Phase 0, frozen after
    engine/               # Stage B, pure, no I/O        - Claude
    extract/              # Stage A prompts + verifier   - Claude
    app/api/extract/      # route handler, NDJSON        - Claude
    app/api/demo/         # replays recorded extraction  - Claude
    app/(workbench)/      # UI                           - Antigravity
    components/           # UI                           - Antigravity
    export/               # react-pdf + zip              - Antigravity
  data/rbi-bank-rate.json # rate table with sources
  demo-pack/              # the 15 files + templates     - Claude
  fixtures/
    case.demo.json        # CaseResult for the demo      - Phase 0 (hand-written), later engine output
    progress.demo.ndjson  # recorded progress stream     - Phase 0
    extraction.demo.json  # recorded Stage A output      - Claude, Phase 2
  tests/
```

---

## 3. Domain rules the engine implements

### 3.1 Eligibility gate (each check = pass / warn / fail, with citation)

| Check | Rule | Fail or warn |
|---|---|---|
| Enterprise class | Udyam classification is Micro or Small | Medium: fail (Chapter V covers MSEs only) |
| Activity | Major activity not Trading; NIC 2-digit not 45/46/47 | Trader: fail (Udyam registration for traders is for priority-sector lending only) |
| Registration timing | Udyam date <= PO/contract date for each invoice | Warn, per invoice, citing *Silpi Industries* (2021) and the pending *NBCC* reference |
| Limitation | Days since due date > 3 years | Warn; show any acknowledgement found, labelled "possible acknowledgement, confirm with advocate" |
| Buyer identity | Buyer name and GSTIN present | Fail if missing |

### 3.2 Dates (MSMED Act ss. 2(b), 15)

- **Acceptance date** = date of written acceptance if found; else **deemed acceptance** = delivery date when there is no written objection within 15 days of delivery (s.2(b) Explanation). If an objection exists, acceptance = date the objection was removed (needs an `objection_removed` event, else the invoice is marked "disputed").
- **Written agreement present** (PO with payment term): due date = min(acceptance + agreed days, acceptance + 45). The UI shows "Agreed 60 days, capped at 45 by s.15".
- **No written agreement:** due date = acceptance + 15; the appointed day is the day after.
- Interest runs from the day after the due date through the as-of date inclusive. Overdue days = asOf minus dueDate.
- Payments are applied to the principal of the invoice they name. A payment made after the due date reduces principal from its date onward (declared assumption, shown in the drawer).

### 3.3 Section 16 interest (deterministic)

- Annual rate on day d = 3 x RBI Bank Rate in force on day d (`data/rbi-bank-rate.json`).
- Monthly rests: rest dates are S + 1 month, S + 2 months, ... where S = first interest day (month-end clamped). Within a rest period, accrue daily simple interest `balance x rate(d) / 365`; at each rest add the accrued amount to the balance. The final partial period accrues without a rest.
- Keep full `decimal.js` precision; round to paise (half-up) only for display and totals.
- Output `InterestSegment[]`, one row per (rest period x rate) slice, so the drawer can show `₹86,000.00 x 16.50% x 31 days = ₹1,205.18` (the first INV-102 slice). Segment interest values are rounded independently for display; the invoice total is computed at full precision and is authoritative (it can differ from the sum of displayed slices by a paisa).
- Reference implementation: `reference/sec16_reference.py` (run `python reference/sec16_reference.py`). It prints the golden tables in section 5 and asserts the 6-day sanity check. Any change to a rate row means rerunning it and updating section 5 and `tests/golden.test.ts`.
- Section 23 MSMED: this interest is not deductible for the buyer. The Tier 1 letter says so.

Rate table (ships in `data/rbi-bank-rate.json`):

| Effective from | Bank Rate | 3x | Source |
|---|---|---|---|
| 2025-12-05 | 5.50% | 16.50% | RBI MPC resolution, 5 Dec 2025 (direct) |
| 2026-10-07 | 5.75% | 17.25% | Derived: repo 5.50% + 0.25% (verify on rbi.org.in) |
| 2026-12-04 | 6.25% | 18.75% | RBI MPC, 4 Dec 2026 (reported in press; secondary sources conflicted during research, so verify on rbi.org.in. This row drives the headline 18.75%) |

Earlier rows (2025 and before) must be added before real users upload older invoices; the demo does not need them. The engine throws if asked for a date before the first row.

### 3.4 TDS-aware reconciliation

For a credit linked to an invoice with gross G and taxable value T (GST shown separately, so TDS is on T):
- credit = G: **Paid in full**.
- G minus credit = round(T x r) within ₹1, for r in {0.1% (s.393, ex-194Q), 1% (ex-194C, payee PAN 4th char P or H), 2% (ex-194C others, ex-194J technical), 10% (ex-194J professional)}: **Paid net of r% TDS: verify in Form 26AS / AIS**. Status = cleared, never "partial".
- otherwise credit < G: **Partial payment**, outstanding = G minus credit.
- TDS on GST-exclusive value follows CBDT Circular 23/2017 (19 Jul 2017): no TDS on the GST component of a payment for services when GST is shown separately on the invoice. Job work is a service, so it applies cleanly; for composite contracts commentary differs, so the drawer says "verify with your CA". If GST is not shown separately, the TDS base is the gross amount.
- Section choice matters: ex-194C "work" covers manufacturing to the customer's spec only when the customer supplies the material; manufacturing with material bought elsewhere is a sale of goods (ex-194Q, 0.1%, only for buyers above the turnover threshold). The engine tries every rate; it does not need to know the section to match. The drawer names the section from the matched rate plus the PO's nature.

### 3.5 Recovery ladder (letters filled only from engine values)

- **Tier 1, reconciliation and tax-impact note:** a friendly statement of account. It explains that under s.37(2)(g) of the Income-tax Act, 2025 (s.43B(h) for tax years before 2026-27) the buyer's expense deduction waits until actual payment when an MSE is paid past the 15/45-day limit, that the tax audit report discloses MSMED interest (Form 3CD clause 22; verify the clause number in the current form), and that s.23 MSMED interest is never deductible.
- **Tier 2, demand notice under ss.15-16:** invoice table, due dates, interest to date, a 15-day payment window, reference to filing before the MSEFC.
- **Tier 3, ODR filing bundle:** `odr-worksheet.csv` (one row per invoice: buyer name, GSTIN, address, invoice no., date, amount, delivery date, acceptance basis, due date, paid, outstanding, interest, total) + all letters + `evidence-manifest.pdf` (Section 63 BSA helper: filename, type, SHA-256, size, source app, and how to export the original). Check the field list against the live ODR form once before the demo; the CSV is a worksheet for typing in, not an upload format.
- Every letter and the bundle carry: *"Evidence preparation and reconciliation tool. Review with your CA or advocate before sending or filing. Not legal advice."*

---

## 4. Data contracts (`src/contracts/index.ts`, frozen at end of Phase 0)

The file itself is the source of truth. Phase 0 added three things beyond the sketch below: `CaseResult.synthetic` (boolean, the UI shows "Synthetic demo data" when true), a `StreamLine` union for the NDJSON lines, and a `DISCLAIMER` constant. `chain` is enforced at length 5. Engine input is `fixtures/extraction.demo.json` (recorded Stage A output) plus the bank CSV in `demo-pack/`. `fixtures/case.demo.json` and `fixtures/progress.demo.ndjson` are snapshots of engine output, written by `tests/golden.test.ts`: run `npm test -- -u` after an engine change and review the diff. `reference/sec16_reference.py` stays as the independent interest check. The demo-pack files are built by `python reference/make_demo_pack.py`, which also writes their hashes and cited line numbers into the extraction fixture; `tests/demopack.test.ts` checks both.

Dates are ISO `YYYY-MM-DD` strings. Money is a **string of rupees with 2 decimals** (`"86000.00"`) so no float ever crosses the boundary; the UI formats with `Intl.NumberFormat("en-IN")`.

```ts
import { z } from "zod";

export const Money = z.string().regex(/^-?\d+\.\d{2}$/);
export const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const DocType = z.enum([
  "udyam", "purchase_order", "whatsapp_order", "tax_invoice",
  "delivery_challan", "lorry_receipt", "bank_statement", "email", "whatsapp_chat",
]);

export const DocumentArtifact = z.object({
  id: z.string(),                       // "doc-07"
  filename: z.string(),
  mime: z.string(),
  bytes: z.number().int(),
  sha256: z.string().length(64),
  docType: DocType,
  group: z.enum(["udyam", "orders", "invoices", "delivery", "bank", "comms"]),
  textLayer: z.boolean(),               // false for scans: excerpts are vision-read
  status: z.enum(["queued", "reading", "parsed", "needs_review", "failed"]),
});

export const SourceRef = z.object({
  docId: z.string(),
  page: z.number().int().nullable(),    // PDFs
  line: z.number().int().nullable(),    // txt / csv / eml
  excerpt: z.string(),                  // verbatim from the document
  verified: z.boolean(),                // engine string-matched the excerpt
});

export const EventKind = z.enum([
  "udyam_registration", "order_placed", "invoice_issued", "goods_delivered",
  "written_objection", "objection_removed", "written_acceptance",
  "payment_received", "acknowledgement_of_debt", "reminder_sent",
]);

// What Claude returns per document (Stage A). The same schema drives output_config.format.
export const ExtractedEvent = z.object({
  id: z.string(),
  kind: EventKind,
  date: IsoDate.nullable(),
  amount: Money.nullable(),             // as printed, never computed
  refs: z.object({                      // identifiers seen in the excerpt
    poNo: z.string().nullable(),
    invoiceNo: z.string().nullable(),
    udyamNo: z.string().nullable(),
    gstin: z.string().nullable(),
  }),
  fields: z.record(z.string(), z.string()), // paymentTermDays, taxableValue, gst, classification, nic2, majorActivity, narration, pan
  source: SourceRef,
});

export const CheckResult = z.object({
  id: z.string(), label: z.string(),
  result: z.enum(["pass", "warn", "fail"]),
  detail: z.string(), citation: z.string(), sources: z.array(SourceRef),
});

export const InterestSegment = z.object({
  from: IsoDate, to: IsoDate, days: z.number().int(),
  bankRate: z.string(),                 // "5.75"
  annualRate: z.string(),               // "17.25"
  openingBalance: Money, interest: Money,
  restAtEnd: z.boolean(),               // true if compounded at the end of this slice
});

export const PaymentMatch = z.object({
  eventId: z.string(), date: IsoDate, credited: Money,
  verdict: z.enum(["full", "net_of_tds", "partial", "unmatched"]),
  tds: z.object({ rate: z.string(), base: Money, amount: Money, section: z.string() }).nullable(),
});

export const ChainStep = z.object({
  step: z.enum(["order", "invoice", "delivery", "acceptance", "payment"]),
  status: z.enum(["proven", "weak", "missing", "not_applicable"]),
  date: IsoDate.nullable(), label: z.string(), sources: z.array(SourceRef),
});

export const ReconciliationResult = z.object({
  invoiceNo: z.string(),
  poNo: z.string().nullable(),
  writtenAgreement: z.boolean(),
  agreedDays: z.number().int().nullable(),
  appliedDays: z.number().int(),        // 45 cap or 15
  invoiceDate: IsoDate, gross: Money, taxable: Money,
  deliveryDate: IsoDate.nullable(),
  acceptanceDate: IsoDate.nullable(),
  acceptanceBasis: z.enum(["written", "deemed_no_objection", "disputed", "unknown"]),
  dueDate: IsoDate.nullable(),
  payments: z.array(PaymentMatch),
  outstanding: Money,
  status: z.enum(["cleared", "cleared_net_of_tds", "partial", "unpaid", "disputed"]),
  overdueDays: z.number().int(),
  interest: Money,
  interestSegments: z.array(InterestSegment),
  chain: z.array(ChainStep),            // exactly 5 steps, in order
  checks: z.array(CheckResult),         // per-invoice checks (registration timing, limitation)
});

export const MissingEvidenceFlag = z.object({
  id: z.string(), invoiceNo: z.string(),
  missing: z.string(),                  // "Signed delivery challan or LR"
  impact: z.string(),                   // what it weakens
  remediation: z.string(),              // what to do this week
  severity: z.enum(["attention", "critical"]),
});

export const Letter = z.object({
  tier: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  title: z.string(), to: z.string(), subject: z.string(),
  bodyMarkdown: z.string(),             // filled template, numbers from engine only
});

export const RecoveryDossier = z.object({
  letters: z.array(Letter),
  odrRows: z.array(z.record(z.string(), z.string())),
  manifest: z.array(z.object({
    docId: z.string(), filename: z.string(), sha256: z.string(),
    bytes: z.number().int(), howToExport: z.string(),
  })),
  disclaimer: z.string(),
});

export const CaseResult = z.object({
  asOf: IsoDate,
  supplier: z.object({ name: z.string(), udyamNo: z.string(), udyamDate: IsoDate, classification: z.string(), gstin: z.string() }),
  buyer: z.object({ name: z.string(), gstin: z.string(), address: z.string() }),
  documents: z.array(DocumentArtifact),
  events: z.array(ExtractedEvent),
  eligibility: z.array(CheckResult),
  invoices: z.array(ReconciliationResult),
  missing: z.array(MissingEvidenceFlag),
  totals: z.object({
    principal: Money, interest: Money, recoverable: Money,
    currentAnnualRate: z.string(),      // "18.75"
    evidenceCompleteness: z.number().int(), // percent
  }),
  dossier: RecoveryDossier,
});

export const ProgressEvent = z.object({
  type: z.literal("progress"),
  step: z.enum(["hashing", "reading", "verifying", "linking", "eligibility", "reconciling", "interest", "dossier", "done"]),
  docId: z.string().nullable(),
  message: z.string(),                  // "Reading 06_INV_SGP-26-27-103.pdf"
  pct: z.number().int(),
});
// Stream = ProgressEvent lines, then one line {"type":"result","case":CaseResult},
// or {"type":"error","message":string}.
```

Evidence completeness = proven chain links / all chain links (5 per invoice: order, invoice, delivery, acceptance, payment status; `not_applicable` leaves the denominator, but the demo has none). Payment status is `proven` when either a linked credit exists, or the bank statement covers through the as-of date and has no credit matching the invoice (proof of non-payment); it is `missing` when the statement ends before the as-of date and no credit matches. Acceptance is `proven` when written, or when it is deemed and the delivery link is proven or weak and no objection exists. (`weak` = only secondary evidence such as a chat line or screenshot, and does not count as proven; every `weak` link also raises a `MissingEvidenceFlag`). Demo: INV-103 delivery and INV-105 order are `weak`, so 23 of 25 = **92%**. A scanned primary document (the 102 LR) is `proven`; only its excerpt carries the amber "read from image" chip.

---

## 5. The 15-document demo pack

All parties are fictional; the UI labels it "Synthetic demo data". As-of date pinned to **2026-12-10**.

**Supplier:** Shree Ganesh Precision Works (partnership firm), Bhosari MIDC, Pune. GSTIN `27AAFFS4821M1ZQ` (PAN 4th char F = firm, so the 194C rate is 2%). Udyam `UDYAM-MH-26-0048213`, registered 2024-03-12, Micro, Manufacturing, NIC 25920. GSTINs are format-valid only; the engine checks the pattern, not the checksum.
**Buyer:** Vardhan Auto Systems Pvt Ltd, Chakan, Pune. GSTIN `27AAACV7710R1Z5`. Contacts: Rakesh Sharma (purchase), stores@ and accounts@ at the fictional domain `vardhan-auto.example`.

| # | File | Type | Key content |
|---|---|---|---|
| 1 | `01_Udyam_Certificate.pdf` | udyam | Number above, date of registration 12/03/2024, Micro, Manufacturing, NIC 25920 |
| 2 | `02_PO_VAS-PO-2026-0412.pdf` | purchase_order | Dated 02/06/2026. Blanket **job-work order**: CNC machining of FL-40 flange and MH-7 housing castings **supplied by Vardhan** (free-issue material). "Payment terms: 60 days from date of delivery." Signed |
| 3 | `03_PO-B_WhatsApp_Order.png` | whatsapp_order | Screenshot, 01/08/2026 from Rakesh Sharma to Ganesh Patil: "Ganesh ji, BRK-22 ke 500 castings bhej rahe hain, machining karke urgent wapas bhejo. Rate wahi 160 + GST" |
| 4 | `04_INV_SGP-26-27-101.pdf` | tax_invoice | 10/06/2026, PO 0412, taxable 1,00,000.00 + GST 18% 18,000.00 = **1,18,000.00** |
| 5 | `05_INV_SGP-26-27-102.pdf` | tax_invoice | 25/06/2026, PO 0412, 2,00,000.00 + 36,000.00 = **2,36,000.00** |
| 6 | `06_INV_SGP-26-27-103.pdf` | tax_invoice | 08/07/2026, PO 0412, machining charges 1,200 FL-40 @ 125 = 1,50,000.00 + 27,000.00 = **1,77,000.00** |
| 7 | `07_INV_SGP-26-27-104.pdf` | tax_invoice | 22/07/2026, PO 0412, 2,50,000.00 + 45,000.00 = **2,95,000.00** |
| 8 | `08_INV_SGP-26-27-105.pdf` | tax_invoice | 05/08/2026, "Ref: WhatsApp order dt 01/08/2026", machining charges 500 BRK-22 @ 160 = 80,000.00 + 14,400.00 = **94,400.00** |

All five invoices say "Job work charges (SAC 9988), material supplied by customer" and show GST as a separate line, which is what makes 2% (ex-194C) on taxable value the right TDS for INV-101.
| 9 | `09_LR_for_INV-101.pdf` | lorry_receipt | Clean. Delivered 12/06/2026, consignee stamp and signature |
| 10 | `10_LR_for_INV-102_scan.jpg` | lorry_receipt | Messy scan (rotated 1.5 degrees, grayscale, blur). Delivered 27/06/2026, "Received" stamp. No text layer |
| 11 | `11_DC_for_INV-104.pdf` | delivery_challan | Signed challan, received 24/07/2026 |
| 12 | `12_Bank_Statement_01Jun-10Dec-2026.csv` | bank_statement | Covers 2026-06-01 to 2026-12-10 (the as-of date), so it proves non-payment. See below |
| 13 | `13_Email_Stores_Receipt_INV-105.eml` | email | 07/08/2026 from stores@: "Received 500 pcs BRK-22 against invoice SGP/26-27/105 in good condition." |
| 14 | `14_Email_Reminder_Thread.eml` | email | 12/09/2026 supplier reminder listing the 102 balance, 103, 104, 105. 15/09/2026 reply from accounts@: "Noted, will check with accounts and revert." No objection to the goods anywhere |
| 15 | `15_WhatsApp_Chat_Vardhan_Purchase.txt` | whatsapp_chat | Export format `dd/mm/yy, h:mm am - Name: text`. Key lines below |

WhatsApp export key lines (pad with 15-20 realistic filler lines between them):
```
10/07/26, 4:12 pm - Rakesh Sharma (Vardhan): Maal mil gaya, 1200 pcs FL-40 receive ho gaye. Thanks
02/09/26, 11:05 am - Ganesh Patil: Sir 102 ka balance aur 103, 104 pending hai, please check
18/09/26, 6:41 pm - Rakesh Sharma (Vardhan): Haan ji, next week release kar denge. Thoda fund issue hai abhi
03/10/26, 10:20 am - Ganesh Patil: Sir payment kab tak aayega?
```

Bank statement (CSV columns: date, narration, debit, credit, balance). Credits from other customers and all debits are noise the engine must ignore:
```
2026-07-20, NEFT CR VARDHAN AUTO SYSTEMS SGP/26-27/101, , 116000.00
2026-08-10, RTGS CR VARDHAN AUTO SYSTEMS PART PMT INV 102, , 150000.00
2026-08-14, NEFT CR KOTHARI ENGG INV 0991, , 54280.00
2026-09-03, IMPS CR SAI FABRICATORS, , 23600.00
2026-12-08, NEFT CR KOTHARI ENGG INV 1042, , 41300.00
```
Include an opening-balance row dated 2026-06-01 and a closing-balance row dated 2026-12-10 so the covered period is explicit.

### Expected engine output (golden test, must match to the paisa)

| Invoice | Agreement | Delivery / acceptance | Due date | Paid | Status | Outstanding | Overdue days | Interest to 10 Dec 2026 |
|---|---|---|---|---|---|---|---|---|
| 101 | Written, 60 capped to 45 | LR 12 Jun, deemed | 2026-07-27 | 1,16,000 on 20 Jul | **Cleared net of 2% TDS** (2,000 on taxable 1,00,000; verify 26AS) | 0.00 | 0 | 0.00 |
| 102 | Written, 60 capped to 45 | Scanned LR 27 Jun, deemed | 2026-08-11 | 1,50,000 on 10 Aug | **Partial** | 86,000.00 | 121 | 4,946.93 |
| 103 | Written, 60 capped to 45 | WhatsApp 10 Jul, deemed | 2026-08-24 | none | **Unpaid** | 1,77,000.00 | 108 | 9,096.35 |
| 104 | Written, 60 capped to 45 | DC 24 Jul, deemed | 2026-09-07 | none | **Unpaid** | 2,95,000.00 | 94 | 13,212.98 |
| 105 | None (WhatsApp order), 15 days | Email 7 Aug, deemed | 2026-08-22 | none | **Unpaid** | 94,400.00 | 110 | 4,940.44 |

On 102: its 2% TDS would be 4,000 and the shortfall is 86,000, so it is a genuine partial. That contrast with 101 is the moment the demo shows.

**Totals:** principal ₹6,52,400.00, Section 16 interest ₹32,196.70, recoverable ₹6,84,596.70, current rate 18.75% p.a., evidence completeness 92%. These figures come from `reference/sec16_reference.py` (Decimal maths, daily accrual, monthly rests, rate looked up per day); the TS engine must reproduce them exactly, segment by segment.

Golden interest segments (copy into `fixtures/case.demo.json` as `interestSegments`; `bankRate` x 3 = `annualRate`):

INV-102 (₹86,000.00, due 2026-08-11, total ₹4,946.93)
| from | to | days | bank | annual | opening balance | interest | rest at end |
|---|---|---|---|---|---|---|---|
| 2026-08-12 | 2026-09-11 | 31 | 5.50 | 16.50 | 86000.00 | 1205.18 | yes |
| 2026-09-12 | 2026-10-06 | 25 | 5.50 | 16.50 | 87205.18 | 985.54 | no |
| 2026-10-07 | 2026-10-11 | 5 | 5.75 | 17.25 | 87205.18 | 206.07 | yes |
| 2026-10-12 | 2026-11-11 | 31 | 5.75 | 17.25 | 88396.78 | 1295.07 | yes |
| 2026-11-12 | 2026-12-03 | 22 | 5.75 | 17.25 | 89691.86 | 932.55 | no |
| 2026-12-04 | 2026-12-10 | 7 | 6.25 | 18.75 | 89691.86 | 322.52 | no |

INV-103 (₹1,77,000.00, due 2026-08-24, total ₹9,096.35)
| from | to | days | bank | annual | opening balance | interest | rest at end |
|---|---|---|---|---|---|---|---|
| 2026-08-25 | 2026-09-24 | 31 | 5.50 | 16.50 | 177000.00 | 2480.42 | yes |
| 2026-09-25 | 2026-10-06 | 12 | 5.50 | 16.50 | 179480.42 | 973.62 | no |
| 2026-10-07 | 2026-10-24 | 18 | 5.75 | 17.25 | 179480.42 | 1526.81 | yes |
| 2026-10-25 | 2026-11-24 | 31 | 5.75 | 17.25 | 181980.86 | 2666.14 | yes |
| 2026-11-25 | 2026-12-03 | 9 | 5.75 | 17.25 | 184647.00 | 785.38 | no |
| 2026-12-04 | 2026-12-10 | 7 | 6.25 | 18.75 | 184647.00 | 663.97 | no |

INV-104 (₹2,95,000.00, due 2026-09-07, total ₹13,212.98)
| from | to | days | bank | annual | opening balance | interest | rest at end |
|---|---|---|---|---|---|---|---|
| 2026-09-08 | 2026-10-06 | 29 | 5.50 | 16.50 | 295000.00 | 3867.33 | no |
| 2026-10-07 | 2026-10-07 | 1 | 5.75 | 17.25 | 295000.00 | 139.42 | yes |
| 2026-10-08 | 2026-11-07 | 31 | 5.75 | 17.25 | 299006.75 | 4380.65 | yes |
| 2026-11-08 | 2026-12-03 | 26 | 5.75 | 17.25 | 303387.40 | 3727.92 | no |
| 2026-12-04 | 2026-12-07 | 4 | 6.25 | 18.75 | 303387.40 | 623.40 | yes |
| 2026-12-08 | 2026-12-10 | 3 | 6.25 | 18.75 | 307738.72 | 474.25 | no |

INV-105 (₹94,400.00, due 2026-08-22, total ₹4,940.44)
| from | to | days | bank | annual | opening balance | interest | rest at end |
|---|---|---|---|---|---|---|---|
| 2026-08-23 | 2026-09-22 | 31 | 5.50 | 16.50 | 94400.00 | 1322.89 | yes |
| 2026-09-23 | 2026-10-06 | 14 | 5.50 | 16.50 | 95722.89 | 605.81 | no |
| 2026-10-07 | 2026-10-22 | 16 | 5.75 | 17.25 | 95722.89 | 723.82 | yes |
| 2026-10-23 | 2026-11-22 | 31 | 5.75 | 17.25 | 97052.52 | 1421.89 | yes |
| 2026-11-23 | 2026-12-03 | 11 | 5.75 | 17.25 | 98474.41 | 511.93 | no |
| 2026-12-04 | 2026-12-10 | 7 | 6.25 | 18.75 | 98474.41 | 354.10 | no | Sanity check built into the test: ₹1,00,000 for 6 days at 18.75% within one rest period = ₹308.22, the same as a hand simple-interest calculation.

**Missing evidence (exactly 2):**
1. INV-103: no signed delivery challan or LR. Delivery rests on one WhatsApp line. Remediation: ask the transporter for the LR copy or the buyer for its GRN; keep the original chat export with a Section 63 certificate.
2. INV-105: no written order or agreement. Effect: the 15-day rule applies (good for the supplier), but rate and quantity proof depends on a screenshot. Remediation: export the original chat (not the screenshot) and get an email from the buyer confirming the rate.

**Amber notes (not counted as missing):** the LR for 102 is a scan, so its excerpt is vision-read; the WhatsApp 18/09 line is a possible acknowledgement; the Udyam date pre-dates every order, so the registration-timing check passes.

---

## 6. Stage A extraction design

- One `client.messages.parse` call per document, in parallel (cap 5 concurrent). PDFs as `document` blocks (base64), images as `image` blocks, txt/csv/eml as text.
- Output format: `z.object({ docType: DocType, events: z.array(ExtractedEvent.omit({ id: true })) })` via `zodOutputFormat`.
- System prompt essentials: "Extract only facts printed in the document. Copy each excerpt verbatim, character for character, including Hinglish. Never compute totals, due dates or interest. If a field is not printed, return null. Dates as YYYY-MM-DD; the input uses Indian dd/mm/yyyy." Include one worked example per document type.
- Verifier: for text-layer docs, normalise whitespace and check `excerpt` is a substring of the page or line text; set `verified`. For scans, `verified=false`, `textLayer=false`, and the chip says "Read from image, check against original".
- Check `stop_reason` before reading content (handle `refusal` and `max_tokens`). Turn on server-side `fallbacks: "default"` with beta `server-side-fallback-2026-07-01`.
- Credentials: `ant auth login` locally (or `ANTHROPIC_API_KEY` in `.env.local` and in Vercel env). Never shipped to the browser.
- Record once: run live on the demo pack, save Stage A output to `fixtures/extraction.demo.json`, hand-fix any extraction error, commit. The demo button replays it.

---

## 7. Build phases

| Phase | Owner | Output | Time |
|---|---|---|---|
| 0. Contracts | Claude | Repo scaffold (`create-next-app` refuses a non-empty folder, so scaffold into a sibling temp folder and move its contents into `dueproof/`, keeping PLAN.md, DESIGN.md and `reference/`), `src/contracts/index.ts`, hand-written `fixtures/case.demo.json` (values from section 5), `fixtures/progress.demo.ndjson`, `data/rbi-bank-rate.json`. Push. | 45 min |
| 1. Parallel build | Both | Claude: engine + golden test + demo pack. Antigravity: full workbench on the fixture. | 4-6 h |
| 2. Wire live | Claude | Stage A, verifier, `/api/extract`, `/api/demo`, recorded extraction | 2 h |
| 3. Integrate | Both | UI swaps the fixture import for the stream client; engine output replaces the hand fixture; golden test proves they match | 15 min |
| 4. Polish | Both | Export bundle, empty and error states, projector check, pitch rehearsal | 2 h |

Integration contract: the UI imports **only** `CaseResult` and `ProgressEvent` from `src/contracts`. Nothing else crosses. If the engine output differs from the fixture, the golden test fails before the UI ever sees it.

---

## 8. Definition of done

- `vitest` green: golden case (section 5 table to the paisa), date rules (45 cap, 15-day no-agreement, deemed acceptance, objection makes "disputed"), TDS classifier (0.1/1/2/10%, within ₹1, partial), interest (single rate, rate change mid-period, month-end clamp), eligibility (medium fails, trader fails, late Udyam warns).
- Demo button: 15 docs to a loaded workbench in under 20 s with visible step progress, no network.
- Live button works on the same pack with credentials set.
- Every number on screen opens the drawer with the source excerpt and the math.
- Export produces a zip: 3 letter PDFs, `odr-worksheet.csv`, `evidence-manifest.pdf`, and the original files.
- Disclaimer on every letter and in the export.
- Lighthouse accessibility 95 or higher; readable on a 1280x720 projector.

---

## 9. Work split and kickoff prompts

### Workstream A: Claude (Claude Code)
Domain logic is where a wrong number loses the room, so it goes to the agent writing tests first.
- Phase 0 (contracts, fixtures) before anyone else starts.
- `src/engine/*`, test-first from the golden case.
- `demo-pack/` generator (Playwright templates) and the 15 files.
- `src/extract/*`, `/api/extract`, `/api/demo`, recorded extraction.
- Letter templates (`dossier.ts`) and ODR worksheet rows.

Kickoff prompt for Claude:
> Read `dueproof/PLAN.md`. Do Phase 0 exactly as section 7 says and stop for my check. Then build Workstream A test-first: port the golden case from section 5 into `tests/golden.test.ts`, then implement `src/engine/` until it passes to the paisa. Do not touch `src/app/(workbench)`, `src/components`, or `src/export`. Do not change `src/contracts` after Phase 0 without telling me.

### Workstream B: Antigravity
UI-heavy, browser-verified work suits Antigravity's built-in browser loop.
- `src/app/(workbench)`, `src/components`, `src/export`, following `DESIGN.md`.
- Builds entirely against `fixtures/case.demo.json` and `fixtures/progress.demo.ndjson` (replay the NDJSON with timeouts to simulate streaming).
- Export: react-pdf letters from `dossier.letters`, CSV from `dossier.odrRows`, manifest PDF, jszip.

Kickoff prompt for Antigravity (start it only after Phase 0 is pushed):
> Read `dueproof/PLAN.md` and `dueproof/DESIGN.md`. Build Workstream B only: the workbench UI, provenance drawer, timeline and export, against `fixtures/case.demo.json` and `fixtures/progress.demo.ndjson`. Import types only from `src/contracts`. Never compute money, dates or interest in the UI; display what `CaseResult` gives you. Do not edit `src/engine`, `src/extract`, `src/contracts` or `src/app/api`. Verify every screen state in the browser at 1440x900 and 1280x720.

Shared rules: one git repo, two branches (`ws-a-engine`, `ws-b-ui`), Claude merges. Contracts change only through Claude, announced to both.

---

## 10. Two-minute pitch

**0:00 Problem (20 s).** "Indian MSMEs have an estimated ₹8.1 lakh crore stuck in delayed payments. The law already gives them a 45-day limit and three-times-bank-rate compound interest. On Samadhaan, more than one in four applications was rejected. The bottleneck is evidence, not law."

**0:20 Demo (75 s).** Click "Load 15-document case pack". Progress streams: hashing, reading, linking. The workbench lands: ₹6,52,400 trapped, ₹32,196.70 interest at 18.75%, 92% evidence. Click INV-101: "This ₹1,16,000 credit looks like a ₹2,000 short payment. DueProof knows it is 2% TDS on the taxable value and tells you to check 26AS instead of fighting your buyer." Click INV-104's interest: the drawer shows three rate segments, 16.50%, 17.25%, 18.75%. Click INV-103: "The only delivery proof is a WhatsApp line in Hinglish. Here it is, verbatim, with its hash." Open the Tier 1 letter: "Most MSEs won't sue a live customer. Tier 1 tells the buyer's CA what the delay costs them in tax." Export the pack.

**1:35 Why it's trustworthy (25 s).** "Claude only reads. Every rupee and every date comes from tested code. Every number clicks back to its source line. DueProof prepares the case; a CA or advocate signs it."

### Judge Q&A

| Question | Answer |
|---|---|
| What if the AI misreads an amount? | It cannot change the maths, only the inputs, and every input shows its verbatim excerpt, string-checked against the file. Scans are marked unverified. |
| Is this legal advice? | No. It is evidence preparation and reconciliation; every output says to review with a CA or advocate. |
| Why segment interest by rate changes? | Section 16 ties interest to "the bank rate notified by the Reserve Bank". We apply the rate in force each day and show the segments; an advocate can switch to a single rate if the forum prefers. |
| Isn't Silpi settled law? | Not any more: the Supreme Court referred it to a larger bench in *NBCC* (2025). So we warn, cite, and let the advocate decide. |
| Why not file on ODR directly? | The portal needs the MSE's own login and consent. We produce the worksheet and bundle; filing stays with the user. |
| Is WhatsApp evidence admissible? | It can be, with a Section 63(4) BSA certificate that includes a hash. We compute SHA-256 at upload, generate the manifest, and tell users to keep the original export. |
| Privacy? | Files are hashed in the browser and sent only to the extraction call; nothing is stored server-side. |
| TDS on GST? | TDS applies to the value excluding GST when GST is shown separately (CBDT Circular 23/2017), which is why 101 resolves to exactly 2%. |
| Why 194C, not 194Q? | This supplier does job work on castings the buyer supplies, which is "work" under the old 194C (now Sec 393). Machining with your own material would be a sale of goods at 0.1%. The engine tests every rate, so either case reconciles. |
| Business model? | Per-case fee for MSEs; white-label for MSME associations, CA firms and invoice-discounting platforms that need clean receivable evidence. |

---

## Sources
- RBI MPC resolution, 5 Dec 2025 (Bank Rate 5.50%): https://www.rbi.org.in/scripts/BS_PressReleaseDisplay.aspx?prid=61749
- Oct 2026 hike to 5.50% repo: https://www.psuconnect.in/bank-news/rbi-hikes-repo-rate-by-25-bps-to-5-50-switches-stance-to-calibrated-tightening
- Dec 2026 hike, Bank Rate 6.25%: https://www.angelone.in/news/research/rbi-monetary-policy-review-report-december-2026-repo-rate-hiked-by-50-bps-to-6-growth-and-inflation-projections
- Samadhaan to ODR from 15 Oct 2025: https://righttoinformation.wiki/msme-odr-portal-delayed-payment-complaint-2026
- 43B(h) to 37(2)(g): https://taxguru.in/income-tax/finance-ministry-clarifies-section-43bh-45-day-msme-payment-rule.html
- Section 393 TDS: https://www.taxmann.com/post/blog/section-393-income-tax-act-2025-tds
- CBDT Circular 23/2017, no TDS on GST shown separately: https://itatonline.org/info/wp-content/uploads/2017/07/CBDT-Circular-23-TDS-GST.pdf
- Silpi and the NBCC reference: https://www.livelaw.in/articles/register-msmes-arbitration-act-287903
- BSA s.63(4) hash, Pune Bar Association: https://www.scconline.com/blog/post/2026/07/08/sc-upholds-admissibility-of-electronic-evidence-under-section-63-4-bsa/
- ₹8.1 lakh crore (Economic Survey 2025-26): https://www.theweek.in/wire-updates/business/2026/01/29/survey-flags-delayed-payment-challenge-for-msmes-suggests-expansion-of-cash-flow-based-lending.html
- Samadhaan 2,56,892 cases (Rajya Sabha, Mar 2026): https://knnindia.co.in/news/newsdetails/msme/delayed-payments-remain-a-big-challenge-for-msmes-mos-karandlaje
- Samadhaan rejections (Economic Survey 2024-25): https://knnindia.co.in/news/newsdetails/msme/economic-survey-flags-delayed-payments-lack-of-access-to-formal-credit-as-key-challenges-for-msmes
