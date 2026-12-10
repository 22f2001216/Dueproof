# DueProof: UI and Design Spec

For Workstream B (Antigravity). Data comes only from `CaseResult` and `ProgressEvent` in `src/contracts` (see `PLAN.md` section 4). The UI formats values; it never computes money, dates or interest.

## 1. Point of view

A forensic case file, not a dashboard. The user is an MSE owner or their CA, usually not a lawyer, looking at money they are owed. Every screen answers one of three questions: how much, since when, and can I prove it.

The one memorable element is the **evidence rail**: each invoice drawn as a horizontal, day-scaled line from order to today, with a knot for every proof step, the 15 or 45-day window as a bracket, and the overdue stretch in crimson with its interest accruing underneath in rate-coloured steps. Everything around it stays quiet: hairlines, white surfaces, no shadows, no gradients, no decorative icons.

## 2. Tokens

```css
:root {
  /* surfaces */
  --canvas: #F8FAFC;
  --surface: #FFFFFF;
  --hairline: #E2E8F0;
  --hairline-strong: #CBD5E1;
  --row-hover: #F1F5F9;

  /* ink */
  --ink: #0F172A;
  --ink-muted: #475569;
  --ink-faint: #64748B;   /* 4.76:1 on white, minimum for any text */

  /* brand */
  --authority: #1E3A8A;
  --authority-tint: #EEF2FF;

  /* status: always paired with an icon and a word, never colour alone */
  --cleared: #047857;   --cleared-tint: #ECFDF5;
  --attention: #B45309; --attention-tint: #FFFBEB;
  --overdue: #BE123C;   --overdue-tint: #FFF1F2;

  /* interest rate steps on the rail (light to dark = rate rising) */
  --rate-1: #FDA4AF;  /* 16.50% */
  --rate-2: #F43F5E;  /* 17.25% */
  --rate-3: #9F1239;  /* 18.75% */

  --radius-s: 4px;   /* chips, inputs */
  --radius-m: 8px;   /* panels */
  --focus: 0 0 0 2px var(--surface), 0 0 0 4px var(--authority);
}
```

Radius is by hierarchy: chips 4px, panels 8px, the page itself none. Elevation is a hairline border only. The drawer gets one shadow (`0 8px 24px rgb(15 23 42 / 0.12)`) because it truly floats.

### Type

- **Plus Jakarta Sans** for all text. Weights 400, 500, 600 only.
- **JetBrains Mono** with `font-variant-numeric: tabular-nums` only for data values: ₹ amounts, dates, GSTIN, Udyam no., invoice no., SHA-256. Never for labels.
- Scale (px / line-height): 32/40 headline figure, 20/28 section title, 16/24 body, 14/20 table and secondary, 12/16 chips and captions. Body line length max 72ch (Recovery dossier tab).
- Sentence case everywhere. No all-caps labels, no eyebrows above headings, no arrows appended to buttons, no middle-dot meta strings.
- Rupees: `Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" })` gives `₹6,52,400.00`. Always show paise, everywhere (summary strip, ledger, letters, drawer). This is a forensic tool; a figure on screen must equal the figure in the letter.
- Dates: `10 Dec 2026` in UI, ISO in exports.

## 3. Layout

### Workbench (1440x900 reference, also must fit 1280x720)

```
+---------------------------------------------------------------------------------------------+
| DueProof   Shree Ganesh Precision Works vs Vardhan Auto Systems    As of 10 Dec 2026  [Export recovery pack] |
+---------------------------------------------------------------------------------------------+
| Eligible: Micro, Udyam before all orders | Principal ₹6,52,400.00 | Interest ₹32,196.70 at 18.75% | Recoverable ₹6,84,596.70 | Evidence 92% |
+---------------------------------------------------------------------------------------------+
| Evidence preparation & reconciliation tool. Review with your CA/advocate before filing; not legal advice. |
+-------------------+-----------------------------------------------------+-------------------+
| Evidence vault    | [Ledger and timeline] [Evidence graph] [Recovery dossier] |  Provenance       |
|                   |                                                     |  drawer           |
| Udyam (1)         |  INV-101  Cleared, net of 2% TDS        ₹0.00       |  (opens on click, |
| Orders (2)        |  INV-102  Part-paid      121 days   ₹90,946.93      |   420px, overlays |
| Invoices (5)      |  INV-103  Unpaid         108 days   ₹1,86,096.35     |   the canvas)     |
| Delivery (3)      |    o----o----o~~~~~~~~~~~|=========[crimson]=====>   |                   |
| Bank (1)          |    PO   Inv  Deliv  45d   due            today      |                   |
| Comms (3)         |  INV-104  Unpaid          94 days   ₹3,08,212.98    |                   |
|                   |  INV-105  Unpaid         110 days   ₹99,340.44       |                   |
| 15 files hashed   |                                                     |                   |
+-------------------+-----------------------------------------------------+-------------------+
```

- Header 56px. Summary strip 72px, five figures left-aligned in one row, separated by hairlines, not cards.
- Compliance strip 32px directly under the summary strip, always visible in the loaded workbench: `--attention-tint` background, 14px `--ink-muted` text, info icon, the brief's exact wording: "Evidence preparation & reconciliation tool. Review with your CA/advocate before filing; not legal advice." Not dismissible.
- Left rail 280px fixed. Center fluid. Drawer 420px, overlays from the right, does not push the canvas.
- Everything left-aligned. Numbers right-aligned in tables.

### Responsive

| Width | Behaviour |
|---|---|
| 1280 and up | Three zones as above |
| 1024-1279 | Left rail collapses to a 64px strip with group counts; click opens it as an overlay sheet |
| 768-1023 | Summary strip wraps to 2 rows; vault moves behind a "Documents (15)" button; drawer becomes full-height 100% width sheet |
| under 768 | Read-only: summary figures stacked, invoice list, drawer as bottom sheet. Upload and export hidden with a line saying "Open on a laptop to upload and export" |

## 4. Screens and states

### 4.1 Empty (first load)

Left-aligned block in the canvas, no illustration:

> **Recover what your buyers owe you.**
> Add your Udyam certificate, purchase orders, invoices, delivery proofs, bank statement and buyer chats. DueProof works out what is overdue, the interest the law adds, and what proof is missing.

Two buttons: primary **Load demo case (15 documents)**, secondary **Upload documents**. Below, a drop zone with a dashed `--hairline-strong` border: "Drop PDFs, images, .txt chat exports, .eml or bank .csv". Under the buttons, one muted line: "Evidence preparation and reconciliation tool. Review with your CA or advocate before sending or filing. Not legal advice."

### 4.2 Processing (streams `ProgressEvent`)

The left rail fills first: each file appears with its hash computing (first 8 hex chars animate in once), then a status chip moves `Queued` to `Reading` to `Parsed` or `Needs review`. The canvas shows an ordered step list (this is a real sequence, so numbering is honest):

```
1  Fingerprinting files        done   15 of 15
2  Reading documents           now    Reading 06_INV_SGP-26-27-103.pdf
3  Checking every excerpt
4  Linking orders, invoices, deliveries and payments
5  Eligibility checks
6  Reconciling payments and TDS
7  Section 16 interest
8  Drafting the recovery pack
```

One thin `--authority` progress bar at the top of the canvas driven by `pct`. This is the page's single orchestrated motion; respect `prefers-reduced-motion` by swapping animation for instant state changes. Error line (`{type:"error"}`): "Could not read 10_LR_for_INV-102_scan.jpg. The rest of the case is ready; this file is marked Needs review." Never a dead end.

### 4.3 Loaded workbench

**Summary strip.** Five figures, each clickable to the drawer:
1. Eligibility: green check + "Eligible: Micro, Udyam before all orders", or amber/crimson with the failing check name.
2. Principal outstanding.
3. Interest to date, with "at 18.75% p.a." in muted text.
4. Recoverable (principal + interest), the largest figure, 32px.
5. Evidence completeness as a number and a 5-segment-per-invoice mini bar.

**Left rail: evidence vault.** Groups in this order with counts: Udyam, Orders, Invoices, Delivery, Bank, Comms. Each file row: type icon, filename (truncate middle), status chip, and a 16px fingerprint icon whose tooltip shows the full SHA-256 in mono with a copy button. Clicking a file opens the drawer in document mode.

**Tab 1: Ledger and timeline.** Table, one row per invoice: invoice no. (mono), status chip, due date, overdue days, outstanding, interest, total. Default sort: total desc. Row expands to the evidence rail:

- X axis = days from order date to as-of date, scaled to the row width.
- Knots: Order, Invoice, Delivery, Acceptance, Due, Payment(s). Solid knot = proven, hollow amber knot = weak, crimson outline with a gap in the line = missing.
- A bracket above the line from acceptance to due date, labelled "45 days (agreed 60, capped by s.15)" or "15 days (no written agreement)".
- Overdue span: crimson line from due date to today. Beneath it, a 6px band split into `--rate-1/2/3` by `interestSegments`, each slice hoverable, showing that segment's from, to, annual rate and interest exactly as `InterestSegment` gives them.
- Payments as green ticks on the line with the amount; a TDS payment shows "₹1,16,000.00 + ₹2,000.00 TDS".
- Under the rail, one plain sentence generated from fields: "Delivered 10 Jul (WhatsApp only). No objection within 15 days, so accepted 10 Jul. Due 24 Aug. Unpaid for 108 days."

Status chips (icon + word + colour):
| Status | Chip text | Colour |
|---|---|---|
| cleared | Paid | cleared |
| cleared_net_of_tds | Paid net of 2% TDS, check 26AS | cleared, with an info icon |
| partial | Part-paid | attention |
| unpaid | Unpaid | overdue |
| disputed | Disputed | overdue, outline style |

**Tab 2: Evidence graph.** Left: per-invoice chain as five boxes in a row (Order, Invoice, Delivery, Acceptance, Payment) joined by lines, each box naming its source file. Right column: "Missing proof (2)" checklist from `missing[]`, each item with what is missing, what it weakens, and what to do this week, plus a checkbox the user can tick (local state only). Eligibility checks listed underneath with pass/warn/fail and their citations.

**Tab 3: Recovery dossier.** Tier 1, 2 and 3 letters plus the ODR pack. A three-step segmented control (this is a real escalation sequence): "1 Reconcile and tax note", "2 Demand notice", "3 ODR filing pack". Letter preview on white, 72ch measure, serif not used; numbers in mono. Every figure in the letter is a link that opens the drawer. Disclaimer bar pinned above the preview in `--attention-tint`. Buttons: "Copy text", "Download PDF". Tier 3 shows the ODR worksheet as a table and the evidence manifest.

### 4.4 Provenance drawer

Opens on any figure, date, chip or file. Three modes, same frame: title, then sections.

- **Figure mode** (e.g. INV-104 interest): the result large in mono; then "How it was worked out" as a table of `interestSegments` (from, to, days, rate, opening balance, interest); a line for each rest ("Added to balance on 8 Oct"); then "Where the inputs came from": each source excerpt in a quote block with filename, page or line, and a verified chip ("Matched in file" green, or "Read from image, check against original" amber).
- **Date mode** (e.g. due date): the rule in one sentence ("Written PO term 60 days, capped at 45 days from acceptance by MSMED s.15"), then the inputs with excerpts.
- **Document mode:** filename, type, size, full SHA-256 with copy, how to export the original (from `manifest.howToExport`), and every event extracted from it with its excerpt.

Escape closes; focus returns to the element that opened it. Drawer content is a `role="dialog"` with `aria-labelledby` on its title.

### 4.5 Export

"Export recovery pack" opens a small dialog listing what is included (3 letters as PDF, ODR worksheet CSV, evidence manifest PDF, 15 original files) and one button "Download zip". Toast after: "Recovery pack downloaded".

## 5. Component tree

```
app/(workbench)/page.tsx
  <CaseProvider>                    // holds CaseResult | null, progress[], drawer target
    <AppHeader />                   // parties, asOf, ExportButton
    <EmptyState />                  // when no case and not processing
    <ProcessingView />              // ProgressEvent stream: StepList + ProgressBar
    <Workbench>
      <SummaryStrip>  <Figure/> x5
      <EvidenceVault> <VaultGroup> <VaultFile> <HashBadge/>
      <Tabs>
        <LedgerTimelineTab><InvoiceRow> <StatusChip/> <EvidenceRail/> <RailSentence/>
        <EvidenceGraphTab><ChainRow/> <MissingProofList/> <EligibilityList/>
        <DossierTab>  <TierSwitch/> <LetterPreview/> <OdrTable/> <ManifestTable/>
      </Tabs>
      <ProvenanceDrawer> <FigureView/> <DateView/> <DocumentView/> <ExcerptQuote/>
    </Workbench>
    <ExportDialog />
lib/format.ts        // formatINR, formatDate, shortHash. Formatting only.
lib/stream.ts        // reads NDJSON from /api/demo or /api/extract; fixture replay in Phase 1
export/letters.tsx   // react-pdf documents from dossier.letters
export/bundle.ts     // jszip: PDFs, CSV, manifest, originals
```

Interaction rule: anything showing a number from `CaseResult` is a `<Traceable target={...}>` wrapper that makes it a button opening the drawer. Build that wrapper first.

## 6. Quality floor

- Contrast: all text at least 4.5:1 (`--ink-faint` is the lightest allowed). Status never by colour alone.
- Keyboard: every traceable figure reachable by Tab, visible `--focus` ring, Enter opens the drawer.
- Motion: only the processing sequence and drawer slide (150 ms). None under `prefers-reduced-motion`.
- Projector check: at 1280x720 the summary strip and the first three invoice rows are visible without scrolling.
- Copy: active verbs, the same name for an action through the flow ("Export recovery pack" button, "Recovery pack downloaded" toast). Errors say what happened and what to do.
