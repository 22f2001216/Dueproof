"""Builds the Phase 0 hand fixture: fixtures/case.demo.json and fixtures/progress.demo.ndjson.
Interest comes from sec16_reference.py so the fixture matches PLAN.md section 5 to the paisa.
shortcut: sha256/bytes are placeholders (hash of the filename) until demo-pack/ exists; Phase 3 replaces
this whole fixture with real engine output.  Run from the repo root: python reference/build_demo_fixture.py"""
import hashlib, json, pathlib, sys
from datetime import date
from decimal import Decimal as D

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from sec16_reference import interest, q, bank_rate  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
ASOF = date(2026, 12, 10)
DISCLAIMER = "Evidence preparation and reconciliation tool. Review with your CA or advocate before sending or filing. Not legal advice."

def m(x):
    return f"{q(D(x)):.2f}"

def inr(x):
    """Indian grouping with paise, for letter text: 652400 -> ₹6,52,400.00"""
    s = f"{q(D(x)):.2f}"; whole, paise = s.split(".")
    if len(whole) > 3:
        head, tail = whole[:-3], whole[-3:]
        groups = []
        while len(head) > 2:
            groups.insert(0, head[-2:]); head = head[:-2]
        if head: groups.insert(0, head)
        whole = ",".join(groups + [tail])
    return f"₹{whole}.{paise}"

def dmy(iso):
    return date.fromisoformat(iso).strftime("%d %b %Y").lstrip("0")

# ---------------- documents ----------------
DOCS = [
    ("doc-01", "01_Udyam_Certificate.pdf", "application/pdf", "udyam", "udyam", True, "parsed"),
    ("doc-02", "02_PO_VAS-PO-2026-0412.pdf", "application/pdf", "purchase_order", "orders", True, "parsed"),
    ("doc-03", "03_PO-B_WhatsApp_Order.png", "image/png", "whatsapp_order", "orders", False, "needs_review"),
    ("doc-04", "04_INV_SGP-26-27-101.pdf", "application/pdf", "tax_invoice", "invoices", True, "parsed"),
    ("doc-05", "05_INV_SGP-26-27-102.pdf", "application/pdf", "tax_invoice", "invoices", True, "parsed"),
    ("doc-06", "06_INV_SGP-26-27-103.pdf", "application/pdf", "tax_invoice", "invoices", True, "parsed"),
    ("doc-07", "07_INV_SGP-26-27-104.pdf", "application/pdf", "tax_invoice", "invoices", True, "parsed"),
    ("doc-08", "08_INV_SGP-26-27-105.pdf", "application/pdf", "tax_invoice", "invoices", True, "parsed"),
    ("doc-09", "09_LR_for_INV-101.pdf", "application/pdf", "lorry_receipt", "delivery", True, "parsed"),
    ("doc-10", "10_LR_for_INV-102_scan.jpg", "image/jpeg", "lorry_receipt", "delivery", False, "needs_review"),
    ("doc-11", "11_DC_for_INV-104.pdf", "application/pdf", "delivery_challan", "delivery", True, "parsed"),
    ("doc-12", "12_Bank_Statement_01Jun-10Dec-2026.csv", "text/csv", "bank_statement", "bank", True, "parsed"),
    ("doc-13", "13_Email_Stores_Receipt_INV-105.eml", "message/rfc822", "email", "comms", True, "parsed"),
    ("doc-14", "14_Email_Reminder_Thread.eml", "message/rfc822", "email", "comms", True, "parsed"),
    ("doc-15", "15_WhatsApp_Chat_Vardhan_Purchase.txt", "text/plain", "whatsapp_chat", "comms", True, "parsed"),
]
SIZES = [184_220, 96_410, 212_870, 71_300, 71_840, 72_115, 71_960, 70_480, 58_210, 1_204_660, 61_030, 6_912, 4_380, 9_744, 3_205]
documents = [
    {"id": i, "filename": f, "mime": mt, "bytes": SIZES[n], "sha256": hashlib.sha256(f.encode()).hexdigest(),
     "docType": dt, "group": g, "textLayer": tl, "status": st}
    for n, (i, f, mt, dt, g, tl, st) in enumerate(DOCS)
]
TEXT_LAYER = {d["id"]: d["textLayer"] for d in documents}

def src(doc, excerpt, page=None, line=None):
    return {"docId": doc, "page": page, "line": line, "excerpt": excerpt, "verified": TEXT_LAYER[doc]}

def refs(po=None, inv=None, udyam=None, gstin=None):
    return {"poNo": po, "invoiceNo": inv, "udyamNo": udyam, "gstin": gstin}

# ---------------- events (what Stage A would return) ----------------
PO = "VAS/PO/2026/0412"
UDYAM = "UDYAM-MH-26-0048213"
INV = {k: f"SGP/26-27/{k}" for k in ("101", "102", "103", "104", "105")}
events = []
def ev(eid, kind, d, amount, r, fields, s):
    e = {"id": eid, "kind": kind, "date": d, "amount": amount, "refs": r, "fields": fields, "source": s}
    events.append(e); return e

E = {}
E["udyam"] = ev("ev-01", "udyam_registration", "2024-03-12", None, refs(udyam=UDYAM, gstin="27AAFFS4821M1ZQ"),
    {"classification": "Micro", "majorActivity": "Manufacturing", "nic2": "25", "nic5": "25920"},
    src("doc-01", "Date of Udyam Registration : 12/03/2024", page=1))
E["po_a"] = ev("ev-02", "order_placed", "2026-06-02", None, refs(po=PO, gstin="27AAACV7710R1Z5"),
    {"paymentTermDays": "60", "nature": "job work, customer-supplied castings"},
    src("doc-02", "Payment terms: 60 days from date of delivery.", page=1))
E["po_b"] = ev("ev-03", "order_placed", "2026-08-01", None, refs(),
    {"nature": "job work, customer-supplied castings", "rate": "160"},
    src("doc-03", "Ganesh ji, BRK-22 ke 500 castings bhej rahe hain, machining karke urgent wapas bhejo. Rate wahi 160 + GST"))

INVOICES = [  # key, date, taxable, gst, po, invoice doc
    ("101", "2026-06-10", 100000, 18000, PO, "doc-04"),
    ("102", "2026-06-25", 200000, 36000, PO, "doc-05"),
    ("103", "2026-07-08", 150000, 27000, PO, "doc-06"),
    ("104", "2026-07-22", 250000, 45000, PO, "doc-07"),
    ("105", "2026-08-05", 80000, 14400, None, "doc-08"),
]
for n, (k, d, t, g, po, doc) in enumerate(INVOICES):
    E[f"inv{k}"] = ev(f"ev-{4 + n:02d}", "invoice_issued", d, m(t + g), refs(po=po, inv=INV[k], gstin="27AAACV7710R1Z5"),
        {"taxableValue": m(t), "gst": m(g), "sac": "9988", "pan4th": "F"},
        src(doc, f"Total Invoice Value  {inr(t + g)[1:]}", page=1))

E["del101"] = ev("ev-09", "goods_delivered", "2026-06-12", None, refs(inv=INV["101"]), {"proof": "lorry receipt"},
    src("doc-09", "Delivered on 12/06/2026, received in good condition", page=1))
E["del102"] = ev("ev-10", "goods_delivered", "2026-06-27", None, refs(inv=INV["102"]), {"proof": "lorry receipt (scan)"},
    src("doc-10", "Delivered 27/06/2026  RECEIVED", page=1))
E["del103"] = ev("ev-11", "goods_delivered", "2026-07-10", None, refs(), {"proof": "WhatsApp message"},
    src("doc-15", "10/07/26, 4:12 pm - Rakesh Sharma (Vardhan): Maal mil gaya, 1200 pcs FL-40 receive ho gaye. Thanks", line=14))
E["del104"] = ev("ev-12", "goods_delivered", "2026-07-24", None, refs(inv=INV["104"]), {"proof": "signed delivery challan"},
    src("doc-11", "Received the above goods on 24/07/2026", page=1))
E["del105"] = ev("ev-13", "goods_delivered", "2026-08-07", None, refs(inv=INV["105"]), {"proof": "buyer stores email"},
    src("doc-13", "Received 500 pcs BRK-22 against invoice SGP/26-27/105 in good condition.", line=9))
E["pay101"] = ev("ev-14", "payment_received", "2026-07-20", "116000.00", refs(inv=INV["101"]),
    {"narration": "NEFT CR VARDHAN AUTO SYSTEMS SGP/26-27/101"},
    src("doc-12", "2026-07-20,NEFT CR VARDHAN AUTO SYSTEMS SGP/26-27/101,,116000.00", line=6))
E["pay102"] = ev("ev-15", "payment_received", "2026-08-10", "150000.00", refs(inv=INV["102"]),
    {"narration": "RTGS CR VARDHAN AUTO SYSTEMS PART PMT INV 102"},
    src("doc-12", "2026-08-10,RTGS CR VARDHAN AUTO SYSTEMS PART PMT INV 102,,150000.00", line=9))
E["rem_wa"] = ev("ev-16", "reminder_sent", "2026-09-02", None, refs(), {"channel": "WhatsApp"},
    src("doc-15", "02/09/26, 11:05 am - Ganesh Patil: Sir 102 ka balance aur 103, 104 pending hai, please check", line=31))
E["rem_mail"] = ev("ev-17", "reminder_sent", "2026-09-12", None, refs(), {"channel": "email"},
    src("doc-14", "Kindly release the payment against SGP/26-27/102 (balance), 103, 104 and 105 at the earliest.", line=12))
E["reply"] = ev("ev-18", "reminder_sent", "2026-09-15", None, refs(), {"channel": "email", "from": "buyer accounts"},
    src("doc-14", "Noted, will check with accounts and revert.", line=31))
E["ack"] = ev("ev-19", "acknowledgement_of_debt", "2026-09-18", None, refs(), {"strength": "possible"},
    src("doc-15", "18/09/26, 6:41 pm - Rakesh Sharma (Vardhan): Haan ji, next week release kar denge. Thoda fund issue hai abhi", line=44))

def S(e):
    return [e["source"]]

# ---------------- reconciliation ----------------
DELIVERY = {"101": ("2026-06-12", "del101", "proven", "Lorry receipt, consignee stamp"),
            "102": ("2026-06-27", "del102", "proven", "Lorry receipt (scanned copy)"),
            "103": ("2026-07-10", "del103", "weak", "WhatsApp message only"),
            "104": ("2026-07-24", "del104", "proven", "Signed delivery challan"),
            "105": ("2026-08-07", "del105", "proven", "Buyer stores email")}
DUE = {"101": "2026-07-27", "102": "2026-08-11", "103": "2026-08-24", "104": "2026-09-07", "105": "2026-08-22"}
STATEMENT_NOTE = "Bank statement covers 1 Jun to 10 Dec 2026 with no credit for this invoice"
stmt_src = src("doc-12", "2026-12-10,Closing balance", line=58)

def reg_check(k, order_date):
    return {"id": f"reg-{k}", "label": "Udyam registered before the order", "result": "pass",
            "detail": f"Udyam registered 12 Mar 2024, order dated {dmy(order_date)}.",
            "citation": "Silpi Industries v. KSRTC (2021); question referred to a larger bench in NBCC v. State of W.B. (2025)",
            "sources": S(E["udyam"])}

def lim_check(k, due):
    return {"id": f"lim-{k}", "label": "Within limitation", "result": "pass",
            "detail": f"Due {dmy(due)}, well inside 3 years. A WhatsApp message of 18 Sep 2026 may be an acknowledgement of debt; confirm with your advocate.",
            "citation": "Limitation Act, 1963, Art. 137 and s.18", "sources": S(E["ack"])}

invoices, tp, ti = [], D(0), D(0)
for k, d, t, g, po, doc in INVOICES:
    gross = D(t + g); written = po is not None
    deliv, del_key, del_status, del_label = DELIVERY[k]
    due = DUE[k]
    payments, outstanding, status = [], gross, "unpaid"
    if k == "101":
        payments = [{"eventId": "ev-14", "date": "2026-07-20", "credited": "116000.00", "verdict": "net_of_tds",
                     "tds": {"rate": "2", "base": m(t), "amount": "2000.00", "section": "Sec 393 (formerly 194C)"}}]
        outstanding, status = D(0), "cleared_net_of_tds"
    if k == "102":
        payments = [{"eventId": "ev-15", "date": "2026-08-10", "credited": "150000.00", "verdict": "partial", "tds": None}]
        outstanding, status = gross - 150000, "partial"
    segs, i, od = [], D(0), 0
    if outstanding > 0:
        i, od, sl = interest(outstanding, date.fromisoformat(due), ASOF)
        segs = [{"from": a.isoformat(), "to": b.isoformat(), "days": (b - a).days + 1, "bankRate": str(br),
                 "annualRate": f"{br * 3:.2f}", "openingBalance": m(ob), "interest": m(acc), "restAtEnd": rest}
                for a, b, br, ob, acc, rest in sl]
    tp += outstanding; ti += i
    order_ev = E["po_a"] if written else E["po_b"]
    if k == "101":
        paid_label, pay_sources = "Paid 20 Jul 2026, net of 2% TDS", S(E["pay101"])
    elif k == "102":
        paid_label, pay_sources = f"Part-paid 10 Aug 2026, {inr(outstanding)} outstanding", S(E["pay102"]) + [stmt_src]
    else:
        paid_label, pay_sources = f"Unpaid. {STATEMENT_NOTE}", [stmt_src]
    chain = [
        {"step": "order", "status": "proven" if written else "weak", "date": order_ev["date"],
         "label": "Written purchase order, 60-day term" if written else "WhatsApp order screenshot only", "sources": S(order_ev)},
        {"step": "invoice", "status": "proven", "date": d, "label": f"Tax invoice {INV[k]}", "sources": S(E[f'inv{k}'])},
        {"step": "delivery", "status": del_status, "date": deliv, "label": del_label, "sources": S(E[del_key])},
        {"step": "acceptance", "status": "proven", "date": deliv,
         "label": "Deemed accepted on delivery: no written objection within 15 days", "sources": S(E[del_key])},
        {"step": "payment", "status": "proven", "date": payments[0]["date"] if payments else None,
         "label": paid_label, "sources": pay_sources},
    ]
    invoices.append({
        "invoiceNo": INV[k], "poNo": po, "writtenAgreement": written, "agreedDays": 60 if written else None,
        "appliedDays": 45 if written else 15, "invoiceDate": d, "gross": m(gross), "taxable": m(t),
        "deliveryDate": deliv, "acceptanceDate": deliv, "acceptanceBasis": "deemed_no_objection", "dueDate": due,
        "payments": payments, "outstanding": m(outstanding), "status": status, "overdueDays": od,
        "interest": m(i), "interestSegments": segs, "chain": chain,
        "checks": [reg_check(k, order_ev["date"]), lim_check(k, due)],
    })

assert m(tp) == "652400.00" and m(ti) == "32196.70", (tp, ti)
proven = sum(1 for inv in invoices for c in inv["chain"] if c["status"] == "proven")
completeness = round(100 * proven / (5 * len(invoices)))
assert completeness == 92, completeness

missing = [
    {"id": "miss-1", "invoiceNo": INV["103"], "missing": "Signed delivery challan or lorry receipt",
     "impact": "Delivery and the 45-day clock rest on a single WhatsApp message.",
     "remediation": "Ask the transporter for the LR copy or the buyer for its goods receipt note. Keep the original chat export and prepare a Section 63 BSA certificate.",
     "severity": "critical"},
    {"id": "miss-2", "invoiceNo": INV["105"], "missing": "Written order or agreement",
     "impact": "The 15-day rule applies, which helps you, but the rate and quantity rest on a screenshot.",
     "remediation": "Export the original WhatsApp chat (not a screenshot) and ask the buyer to confirm the rate by email.",
     "severity": "attention"},
]

eligibility = [
    {"id": "elig-class", "label": "Micro or small enterprise", "result": "pass", "detail": "Udyam classification: Micro.",
     "citation": "MSMED Act, 2006, s.2(n) and Chapter V", "sources": S(E["udyam"])},
    {"id": "elig-activity", "label": "Manufacturer or service provider, not a trader", "result": "pass",
     "detail": "Major activity Manufacturing, NIC 25920 (machining on a fee or contract basis).",
     "citation": "Udyam notification: traders registered only for priority-sector lending", "sources": S(E["udyam"])},
    {"id": "elig-timing", "label": "Udyam registered before every order", "result": "pass",
     "detail": "Registered 12 Mar 2024; earliest order 2 Jun 2026.",
     "citation": "Silpi Industries (2021); referred to a larger bench in NBCC v. State of W.B. (2025)", "sources": S(E["udyam"]) + S(E["po_a"])},
    {"id": "elig-limitation", "label": "Within limitation", "result": "pass",
     "detail": "Oldest unpaid due date 11 Aug 2026.", "citation": "Limitation Act, 1963", "sources": []},
    {"id": "elig-buyer", "label": "Buyer identified", "result": "pass", "detail": "Vardhan Auto Systems Pvt Ltd, GSTIN 27AAACV7710R1Z5.",
     "citation": "MSMED Act, 2006, s.2(d)", "sources": S(E["po_a"])},
]

# ---------------- dossier ----------------
unpaid = [v for v in invoices if D(v["outstanding"]) > 0]
table = "| Invoice | Due date | Outstanding | Interest to 10 Dec 2026 | Total |\n|---|---|---|---|---|\n" + "\n".join(
    f"| {v['invoiceNo']} | {dmy(v['dueDate'])} | {inr(v['outstanding'])} | {inr(v['interest'])} | {inr(D(v['outstanding']) + D(v['interest']))} |"
    for v in unpaid) + f"\n| **Total** | | **{inr(tp)}** | **{inr(ti)}** | **{inr(tp + ti)}** |"
TO = "Accounts Head, Vardhan Auto Systems Pvt Ltd, Chakan, Pune"
letters = [
    {"tier": 1, "title": "Reconciliation and tax-impact note", "to": TO,
     "subject": "Statement of account and MSME payment position as on 10 Dec 2026",
     "bodyMarkdown": f"Dear Sir,\n\nPlease find our statement of account. Invoice SGP/26-27/101 is settled (received ₹1,16,000.00 after 2% TDS of ₹2,000.00; we will confirm the credit in Form 26AS).\n\n{table}\n\nAs a Micro enterprise (Udyam {UDYAM}), payments to us fall under the 45-day limit in Section 15 of the MSMED Act, 2006. Under Section 37(2)(g) of the Income-tax Act, 2025 (Section 43B(h) for earlier years), your expense deduction for these invoices waits until actual payment, and the interest under Section 16 is not deductible under Section 23 of the MSMED Act. Your tax auditor will also report this interest.\n\nWe value our relationship and request settlement by 25 Dec 2026.\n\n{DISCLAIMER}"},
    {"tier": 2, "title": "Demand notice under Sections 15 and 16, MSMED Act", "to": TO,
     "subject": f"Demand for {inr(tp + ti)} including Section 16 interest",
     "bodyMarkdown": f"Dear Sir,\n\nThe following amounts are overdue beyond the period allowed by Section 15 of the MSMED Act, 2006. Interest under Section 16 is compounded with monthly rests at three times the RBI Bank Rate (currently 18.75% p.a.).\n\n{table}\n\nPlease pay within 15 days of this notice. Interest continues to accrue daily. Failing payment, we will refer the matter to the Micro and Small Enterprises Facilitation Council through the MSME ODR portal under Section 18.\n\n{DISCLAIMER}"},
    {"tier": 3, "title": "ODR filing pack", "to": "Micro and Small Enterprises Facilitation Council (via odr.msme.gov.in)",
     "subject": "Reference under Section 18, MSMED Act: Shree Ganesh Precision Works v. Vardhan Auto Systems Pvt Ltd",
     "bodyMarkdown": f"Filing worksheet for the MSME ODR portal. Type these values into the portal; attach the letters, the evidence manifest and the original files.\n\n{table}\n\nCheck the field list against the live portal form before filing.\n\n{DISCLAIMER}"},
]
odr_rows = [{
    "buyerName": "Vardhan Auto Systems Pvt Ltd", "buyerGstin": "27AAACV7710R1Z5", "buyerAddress": "Chakan, Pune, Maharashtra",
    "invoiceNo": v["invoiceNo"], "invoiceDate": v["invoiceDate"], "invoiceAmount": v["gross"], "deliveryDate": v["deliveryDate"],
    "acceptanceBasis": "Deemed (no objection within 15 days)", "dueDate": v["dueDate"],
    "amountPaid": m(D(v["gross"]) - D(v["outstanding"])), "outstanding": v["outstanding"], "interest": v["interest"],
    "totalClaim": m(D(v["outstanding"]) + D(v["interest"]))} for v in unpaid]
HOW = {"whatsapp_chat": "WhatsApp > chat > More > Export chat > Without media. Keep the phone; do not delete the chat.",
       "whatsapp_order": "Export the original chat as text; a screenshot alone is secondary evidence.",
       "email": "Open the email, Download message (.eml) with full headers.",
       "bank_statement": "Download from net banking as CSV or PDF; keep the bank's email if it was sent to you."}
manifest = [{"docId": d["id"], "filename": d["filename"], "sha256": d["sha256"], "bytes": d["bytes"],
             "howToExport": HOW.get(d["docType"], "Keep the original file or signed paper copy; scan at 300 dpi.")} for d in documents]

case = {
    "asOf": ASOF.isoformat(), "synthetic": True,
    "supplier": {"name": "Shree Ganesh Precision Works", "udyamNo": UDYAM, "udyamDate": "2024-03-12",
                 "classification": "Micro", "gstin": "27AAFFS4821M1ZQ"},
    "buyer": {"name": "Vardhan Auto Systems Pvt Ltd", "gstin": "27AAACV7710R1Z5", "address": "Chakan, Pune, Maharashtra"},
    "documents": documents, "events": events, "eligibility": eligibility, "invoices": invoices, "missing": missing,
    "totals": {"principal": m(tp), "interest": m(ti), "recoverable": m(tp + ti),
               "currentAnnualRate": f"{bank_rate(ASOF) * 3:.2f}", "evidenceCompleteness": completeness},
    "dossier": {"letters": letters, "odrRows": odr_rows, "manifest": manifest, "disclaimer": DISCLAIMER},
}

# ---------------- progress stream ----------------
prog = []
def p(step, msg, doc=None):
    prog.append({"type": "progress", "step": step, "docId": doc, "message": msg, "pct": 0})
for d in documents: p("hashing", f"Fingerprinting {d['filename']}", d["id"])
for d in documents: p("reading", f"Reading {d['filename']}", d["id"])
p("verifying", "Checking every excerpt against its file")
p("linking", "Linking orders, invoices, deliveries and payments")
p("eligibility", "Running eligibility checks")
p("reconciling", "Reconciling payments and TDS")
p("interest", "Calculating Section 16 interest")
p("dossier", "Drafting the recovery pack")
p("done", "Case ready")
for n, e in enumerate(prog): e["pct"] = round(100 * (n + 1) / len(prog))

out = ROOT / "fixtures"; out.mkdir(exist_ok=True)
(out / "case.demo.json").write_text(json.dumps(case, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
(out / "progress.demo.ndjson").write_text("".join(json.dumps(e, ensure_ascii=False) + "\n" for e in prog), encoding="utf-8")
print(f"principal {m(tp)} interest {m(ti)} recoverable {m(tp + ti)} completeness {completeness}% events {len(events)} progress {len(prog)}")
