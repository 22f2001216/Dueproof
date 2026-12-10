# DueProof

DueProof turns a supplier's folder of purchase orders, tax invoices, delivery proofs, bank statements, emails, and WhatsApp exports into a cited MSME delayed-payment recovery pack — showing what is owed, since when, how much MSMED Act Section 16 interest has accrued, what proof is missing, and three escalating recovery notices.

> **Evidence preparation and reconciliation tool.** Review with your CA or advocate before sending or filing. Not legal advice.

## How it works

**The model reads, the code decides.**

1. **Extraction & verification (`src/extract/`)**: Reads uploaded PDFs, images, emails, chat exports, and CSVs into structured `ExtractedEvent` records with verbatim source excerpts, string-matched against embedded text layers (or flagged *"Read from image, check against original"* for scans).
2. **Deterministic engine (`src/engine/`)**: Pure TypeScript with `decimal.js` computes eligibility checks, MSMED Act s. 2(b) / s. 15 due dates (45-day cap with written agreement, 15-day rule without), TDS classification (CBDT Circular 23/2017 on GST-exclusive taxable value), daily-accrued monthly-rest Section 16 interest (`3×` the RBI Bank Rate in `data/rbi-bank-rate.json`), and buyer s. 37(2)(g) tax deferral.
3. **Forensic workbench (`src/components/`)**: Every rupee figure, date, status chip, chain link, and letter amount wraps `<Traceable>`, opening the 420 px Provenance drawer to its calculation breakdown and verbatim source excerpt.

## Screenshots

### Recovery plan & buyer leverage
![DueProof Recovery plan tab showing pay-by projection, buyer tax cliff, and next steps](docs/screenshots/recovery-plan.png)

### Ledger timeline & Section 16 provenance drawer
![DueProof Ledger timeline and Provenance drawer showing monthly-rest interest segments](docs/screenshots/ledger-provenance.png)

## Running the demo

The demo replays a synthetic 15-document case (`Shree Ganesh Precision Works vs Vardhan Auto Systems Pvt Ltd`, as of `10 Dec 2026`) from committed fixtures — no API key or internet connection required.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and click **Load demo case (15 documents)**:

- **Header & summary strip**: `₹6,52,400.00` principal, `₹32,196.70` Section 16 interest at `18.75%` p.a., `₹6,84,596.70` recoverable, `92%` evidence completeness.
- **Recovery plan**: Interactive pay-by date scrubber, `s. 37(2)(g)` buyer tax deferral cliff, dated escalation steps, and **Copy WhatsApp message** reminder.
- **Ledger and timeline**: Day-scaled per-invoice evidence rail with proof knots, 15/45-day credit bracket, rate-coloured interest band, and `Paid net of 2% TDS` vs `Part-paid` reconciliation.
- **Evidence graph & Recovery dossier**: 5-step per-invoice proof chains, missing-proof checklist, Tiers 1–3 notices with clickable figures, ODR worksheet table, and Section 63 BSA hash manifest.
- **Export recovery pack**: Client-side zip (`src/export/`) bundling the 3 letter PDFs, `odr-worksheet.csv`, `evidence-manifest.pdf`, and the 15 original files.

### Optional live extraction

To run Stage A extraction on your own uploaded files (`POST /api/extract`), set `ANTHROPIC_API_KEY` in `.env.local` (or authenticate with `ant auth login`), then upload or drop files on the start screen.

## How the numbers are verified

Every rupee figure, date, and interest segment is tested against the golden case (`PLAN.md` section 5) and reference implementation (`reference/sec16_reference.py`) using Vitest:

```bash
npx vitest run
```

The test suite runs `93` tests across `6` files:

- `tests/golden.test.ts` (`19` tests): Checks all 5 demo invoices to the paisa (`SGP/26-27/101` cleared net of 2% TDS; `102` part-paid `₹86,000.00` / `₹4,946.93` interest; `103` `₹1,77,000.00` / `₹9,096.35`; `104` `₹2,95,000.00` / `₹13,212.98`; `105` `₹94,400.00` / `₹4,940.44`), including rate transitions across `16.50%`, `17.25%`, and `18.75%` and the 6-day simple-interest sanity check.
- `tests/engine.test.ts` (`15` tests): Date rules (45-day cap, 15-day default, deemed acceptance, written objection), TDS matching (`0.1%`, `1%`, `2%`, `10%`), monthly-rest compounding, and eligibility checks.
- `tests/leverage.test.ts` (`11` tests): Monotonic pay-by claim projections, `s. 37(2)(g)` tax-year deferral base, and action plan milestones.
- `tests/extract.test.ts` (`27` tests), `tests/demopack.test.ts` (`16` tests), and `tests/fixtures.test.ts` (`5` tests): Excerpt verification, demo pack hashes/bytes, and NDJSON fixture schema validation against `src/contracts/index.ts`.
