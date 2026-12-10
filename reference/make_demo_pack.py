"""Build the 14 synthetic demo-pack documents (PLAN section 5) and sync the manifest.

Writes demo-pack/01..15 (the bank CSV, 12, is hand-written and only hashed here), then
updates fixtures/extraction.demo.json: bytes and sha256 for every document, and the
cited line of every excerpt in a line-based file. Fails if a PDF does not contain an
excerpt that cites it. Then run `npm test -- -u` so case.demo.json picks up the hashes.
Needs PyMuPDF and Pillow. Run from the repo root: python reference/make_demo_pack.py"""
import hashlib, json, random, re
from pathlib import Path

import pymupdf
from PIL import Image, ImageDraw, ImageFilter, ImageFont

PACK, FIX = Path("demo-pack"), Path("fixtures/extraction.demo.json")
MARK = "SYNTHETIC DEMO DOCUMENT - fictional parties, not a real record"
SUP = ["Shree Ganesh Precision Works", "Plot J-114, Bhosari MIDC, Pune 411026, Maharashtra",
       "GSTIN: 27AAFFS4821M1ZQ    Udyam: UDYAM-MH-26-0048213 (Micro)"]
BUY = ["Vardhan Auto Systems Pvt Ltd", "Chakan, Pune, Maharashtra", "GSTIN: 27AAACV7710R1Z5"]
norm = lambda s: re.sub(r"\s+", " ", s).strip()


def pdf(name, lines):
    """lines: str, ("b", str) for bold, ("h", str) for a heading, or "" for a gap."""
    doc = pymupdf.open()
    page, y = doc.new_page(width=595, height=842), 60
    for ln in lines:
        kind, text = (ln if isinstance(ln, tuple) else ("", ln))
        size, font = {"h": (15, "hebo"), "b": (10.5, "hebo")}.get(kind, (10.5, "helv"))
        page.insert_text((50, y), text, fontsize=size, fontname=font)
        y += size + 7
    page.insert_text((50, 815), MARK, fontsize=8, fontname="helv", color=(0.6, 0, 0))
    doc.set_metadata({"title": name, "creator": "DueProof demo pack", "producer": "DueProof",
                      "creationDate": "D:20261210000000", "modDate": "D:20261210000000"})
    doc.save(PACK / name, garbage=4, deflate=True, no_new_id=True)


def font(size):
    try:
        return ImageFont.truetype("C:/Windows/Fonts/arial.ttf", size)
    except OSError:
        return ImageFont.load_default(size=size)


def chat_png(name):
    img = Image.new("RGB", (720, 520), (236, 229, 221))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 720, 70], fill=(40, 90, 80))
    d.text((24, 22), "Rakesh Sharma (Vardhan)", font=font(24), fill="white")
    d.rounded_rectangle([24, 110, 620, 300], 14, fill="white")
    msg = ["Ganesh ji, BRK-22 ke 500 castings bhej rahe", "hain, machining karke urgent wapas bhejo.", "Rate wahi 160 + GST"]
    for i, t in enumerate(msg):
        d.text((44, 130 + i * 40), t, font=font(24), fill=(20, 20, 20))
    d.text((470, 268), "01/08/26 10:14 am", font=font(15), fill=(120, 120, 120))
    d.text((24, 488), MARK, font=font(14), fill=(150, 0, 0))
    img.save(PACK / name, optimize=False)


def lr_scan_jpg(name):
    img = Image.new("L", (1240, 1754), 250)
    d = ImageDraw.Draw(img)
    rows = [("SHIV SHAKTI ROADLINES", 44), ("Lorry Receipt / Consignment Note  No. 4512", 30), ("", 20),
            ("Consignor: Shree Ganesh Precision Works, Bhosari MIDC, Pune", 26),
            ("Consignee: Vardhan Auto Systems Pvt Ltd, Chakan, Pune", 26),
            ("Invoice: SGP/26-27/102   Pkgs: 32 crates", 26), ("Goods: 1600 pcs FL-40 flanges (machined)", 26), ("", 20),
            ("Delivered 27/06/2026  RECEIVED", 34), ("Stores, Vardhan Auto Systems", 26)]
    y = 140
    for text, size in rows:
        d.text((120, y), text, font=font(size), fill=30)
        y += size + 40
    d.ellipse([760, 900, 1080, 1100], outline=60, width=6)
    d.text((820, 975), "RECEIVED", font=font(40), fill=60)
    d.text((120, 1680), MARK, font=font(22), fill=90)
    rnd = random.Random(102)  # fixed seed: same bytes on every run
    for _ in range(9000):
        d.point((rnd.randrange(1240), rnd.randrange(1754)), fill=rnd.randrange(120, 200))
    img = img.rotate(1.5, resample=Image.BICUBIC, fillcolor=235).filter(ImageFilter.GaussianBlur(1.2))
    img.save(PACK / name, quality=72)


INV = [  # no, date, item, desc, qty, rate, taxable, cgst=sgst, total, ref
    ("101", "10/06/2026", "MH-7", "housings", 800, "125.00", "1,00,000.00", "9,000.00", "1,18,000.00", "PO VAS/PO/2026/0412 dt 02/06/2026"),
    ("102", "25/06/2026", "FL-40", "flanges", 1600, "125.00", "2,00,000.00", "18,000.00", "2,36,000.00", "PO VAS/PO/2026/0412 dt 02/06/2026"),
    ("103", "08/07/2026", "FL-40", "flanges", 1200, "125.00", "1,50,000.00", "13,500.00", "1,77,000.00", "PO VAS/PO/2026/0412 dt 02/06/2026"),
    ("104", "22/07/2026", "MH-7", "housings", 2000, "125.00", "2,50,000.00", "22,500.00", "2,95,000.00", "PO VAS/PO/2026/0412 dt 02/06/2026"),
    ("105", "05/08/2026", "BRK-22", "brackets", 500, "160.00", "80,000.00", "7,200.00", "94,400.00", "WhatsApp order dt 01/08/2026"),
]


def invoices():
    for i, (no, dt, item, desc, qty, rate, taxable, half, total, ref) in enumerate(INV):
        pdf(f"0{4 + i}_INV_SGP-26-27-{no}.pdf", [
            ("h", SUP[0]), SUP[1], SUP[2], "", ("h", "TAX INVOICE"),
            f"Invoice No: SGP/26-27/{no}    Date: {dt}", f"Ref: {ref}", "",
            ("b", "Bill to"), *BUY, "Place of supply: Maharashtra (27)", "",
            ("b", "Job work charges (SAC 9988), material supplied by customer"),
            f"Machining of {qty} pcs {item} {desc} @ {rate}    {taxable}", "",
            f"Taxable value    {taxable}", f"CGST 9%    {half}", f"SGST 9%    {half}",
            ("b", f"Total Invoice Value  {total}"), "",
            "For Shree Ganesh Precision Works", "(Authorised signatory)  Ganesh Patil, Partner"])


def eml(name, headers, body):
    text = "".join(f"{k}: {v}\r\n" for k, v in headers) + "\r\n" + "\r\n".join(body) + "\r\n"
    (PACK / name).write_bytes(text.encode("utf-8"))


WA = """Messages and calls are end-to-end encrypted. Only people in this chat can read them.
02/06/26, 10:02 am - Rakesh Sharma (Vardhan): Ganesh ji PO 0412 mail kar diya hai, FL-40 aur MH-7 dono
02/06/26, 10:05 am - Ganesh Patil: Mil gaya sir, thank you
05/06/26, 3:40 pm - Rakesh Sharma (Vardhan): MH-7 castings ka pehla lot kal pahunchega, 800 pcs
05/06/26, 3:42 pm - Ganesh Patil: Ok sir, ready rahenge
10/06/26, 6:15 pm - Ganesh Patil: 800 MH-7 machining complete, kal dispatch karenge
12/06/26, 1:20 pm - Rakesh Sharma (Vardhan): Received, thanks
20/06/26, 11:00 am - Rakesh Sharma (Vardhan): FL-40 1600 pcs ka lot bheja hai
25/06/26, 5:55 pm - Ganesh Patil: Sir FL-40 1600 pcs done, invoice 102 attached
25/06/26, 5:56 pm - Ganesh Patil: <Media omitted>
01/07/26, 9:30 am - Rakesh Sharma (Vardhan): Next lot FL-40 1200 pcs aa raha hai, jaldi chahiye
01/07/26, 9:31 am - Ganesh Patil: Ji sir, 7-8 din
08/07/26, 7:10 pm - Ganesh Patil: 1200 FL-40 ready, apni gaadi se bhej raha hoon kal
10/07/26, 4:12 pm - Rakesh Sharma (Vardhan): Maal mil gaya, 1200 pcs FL-40 receive ho gaye. Thanks
10/07/26, 4:13 pm - Ganesh Patil: Thank you sir
15/07/26, 12:02 pm - Rakesh Sharma (Vardhan): MH-7 2000 pcs ka bada lot aa raha hai
15/07/26, 12:04 pm - Ganesh Patil: Ok sir, do shift chala denge
20/07/26, 11:15 am - Ganesh Patil: Sir 101 ka payment aa gaya, thank you
22/07/26, 8:45 pm - Ganesh Patil: MH-7 2000 pcs complete, challan ke saath bhej rahe hain
24/07/26, 2:30 pm - Rakesh Sharma (Vardhan): Ok
01/08/26, 10:14 am - Rakesh Sharma (Vardhan): Ganesh ji, BRK-22 ke 500 castings bhej rahe hain, machining karke urgent wapas bhejo. Rate wahi 160 + GST
01/08/26, 10:20 am - Ganesh Patil: Ji sir, 4 din mein
05/08/26, 6:30 pm - Ganesh Patil: BRK-22 500 pcs dispatched, invoice 105
07/08/26, 11:40 am - Rakesh Sharma (Vardhan): Stores ne confirm kar diya
10/08/26, 4:00 pm - Ganesh Patil: Sir 102 ka 1,50,000 aaya hai, balance kab tak?
10/08/26, 4:22 pm - Rakesh Sharma (Vardhan): Dekhta hoon
20/08/26, 10:10 am - Ganesh Patil: Sir 102 balance please
20/08/26, 6:00 pm - Rakesh Sharma (Vardhan): Accounts ko bola hai
28/08/26, 9:50 am - Ganesh Patil: Good morning sir
28/08/26, 9:52 am - Rakesh Sharma (Vardhan): GM
02/09/26, 11:05 am - Ganesh Patil: Sir 102 ka balance aur 103, 104 pending hai, please check
02/09/26, 1:30 pm - Rakesh Sharma (Vardhan): Ok
05/09/26, 10:00 am - Ganesh Patil: Sir koi update?
08/09/26, 7:15 pm - Rakesh Sharma (Vardhan): Is hafte nahi ho payega
12/09/26, 10:30 am - Ganesh Patil: Sir accounts ko mail bhi kiya hai, please dekh lijiye
14/09/26, 5:05 pm - Rakesh Sharma (Vardhan): Ok ji
16/09/26, 11:11 am - Ganesh Patil: Sir workers ki salary deni hai, thoda help kijiye
17/09/26, 9:00 pm - Rakesh Sharma (Vardhan): Samajh raha hoon
18/09/26, 6:40 pm - Ganesh Patil: Sir kuch to release kar dijiye
18/09/26, 6:41 pm - Rakesh Sharma (Vardhan): Haan ji, next week release kar denge. Thoda fund issue hai abhi
25/09/26, 10:05 am - Ganesh Patil: Sir next week ho gaya
25/09/26, 4:40 pm - Rakesh Sharma (Vardhan): Dekhta hoon
03/10/26, 10:20 am - Ganesh Patil: Sir payment kab tak aayega?
"""


def build():
    pdf("01_Udyam_Certificate.pdf", [
        ("h", "UDYAM REGISTRATION CERTIFICATE (specimen)"), "",
        "UDYAM REGISTRATION NUMBER : UDYAM-MH-26-0048213",
        "NAME OF ENTERPRISE : SHREE GANESH PRECISION WORKS", "TYPE OF ORGANISATION : Partnership Firm",
        "TYPE OF ENTERPRISE : Micro (classification year 2024-25)", "MAJOR ACTIVITY : Manufacturing",
        "OFFICIAL ADDRESS : Plot J-114, Bhosari MIDC, Pune 411026, Maharashtra", "",
        ("b", "National Industry Classification Code(s)"),
        "NIC 2 Digit : 25 - Manufacture of fabricated metal products, except machinery",
        "NIC 5 Digit : 25920 - Treatment and coating of metals; general mechanical engineering on a fee or contract basis", "",
        "Date of Udyam Registration : 12/03/2024"])
    pdf("02_PO_VAS-PO-2026-0412.pdf", [
        ("h", BUY[0]), BUY[1], BUY[2], "", ("h", "PURCHASE ORDER"),
        "PO No: VAS/PO/2026/0412    Date: 02/06/2026    Type: Blanket job-work order", "",
        ("b", "To"), *SUP[:2], "GSTIN: 27AAFFS4821M1ZQ", "",
        "Scope: CNC machining of castings supplied by Vardhan Auto Systems (free-issue material).",
        "FL-40 flange castings, machining charge per piece    125.00",
        "MH-7 housing castings, machining charge per piece    125.00",
        "Quantities as per lot advice. GST extra as applicable.", "",
        ("b", "Payment terms: 60 days from date of delivery."),
        "Delivery: to our Chakan stores against delivery challan or LR.", "",
        "For Vardhan Auto Systems Pvt Ltd", "(Signed)  Rakesh Sharma, Purchase"])
    chat_png("03_PO-B_WhatsApp_Order.png")
    invoices()
    pdf("09_LR_for_INV-101.pdf", [
        ("h", "SHIV SHAKTI ROADLINES"), "Lorry Receipt / Consignment Note  No. 4471    Date: 11/06/2026", "",
        "Consignor: Shree Ganesh Precision Works, Bhosari MIDC, Pune",
        "Consignee: Vardhan Auto Systems Pvt Ltd, Chakan, Pune",
        "Invoice: SGP/26-27/101    Pkgs: 16 crates    Vehicle: MH-14-GU-2231",
        "Goods: 800 pcs MH-7 housings (machined)", "",
        ("b", "Delivered on 12/06/2026, received in good condition"),
        "Consignee stamp: VARDHAN AUTO SYSTEMS - STORES - RECEIVED", "Received by: (signature) S. Jadhav, Stores"])
    lr_scan_jpg("10_LR_for_INV-102_scan.jpg")
    pdf("11_DC_for_INV-104.pdf", [
        ("h", SUP[0]), SUP[1], "", ("h", "DELIVERY CHALLAN"),
        "Challan No: DC/26-27/058    Date: 22/07/2026    Against invoice: SGP/26-27/104", "",
        "To: Vardhan Auto Systems Pvt Ltd, Chakan, Pune",
        "2000 pcs MH-7 housings, machined (job work on your castings)", "",
        ("b", "Received the above goods on 24/07/2026"),
        "Receiver: (signature) S. Jadhav, Stores, Vardhan Auto Systems"])
    eml("13_Email_Stores_Receipt_INV-105.eml", [
        ("From", "Stores <stores@vardhan-auto.example>"), ("To", "Ganesh Patil <ganesh@sgpw.example>"),
        ("Date", "Fri, 07 Aug 2026 11:32:00 +0530"), ("Subject", "Receipt: BRK-22 lot, invoice SGP/26-27/105"),
        ("X-Note", MARK), ("Content-Type", "text/plain; charset=utf-8")], [
        "Dear Ganesh ji,", "", "Received 500 pcs BRK-22 against invoice SGP/26-27/105 in good condition.", "",
        "Regards,", "Stores, Vardhan Auto Systems"])
    eml("14_Email_Reminder_Thread.eml", [
        ("From", "Accounts <accounts@vardhan-auto.example>"), ("To", "Ganesh Patil <ganesh@sgpw.example>"),
        ("Date", "Tue, 15 Sep 2026 16:20:00 +0530"), ("Subject", "Re: Payment reminder - outstanding invoices"),
        ("X-Note", MARK), ("Content-Type", "text/plain; charset=utf-8")], [
        "Noted, will check with accounts and revert.", "", "Accounts, Vardhan Auto Systems", "",
        "On Sat, 12 Sep 2026 at 10:25, Ganesh Patil <ganesh@sgpw.example> wrote:",
        "> Dear Sir,", ">",
        "> Kindly release the payment against SGP/26-27/102 (balance), 103, 104 and 105 at the earliest.",
        "> SGP/26-27/102 balance  86,000.00", "> SGP/26-27/103  1,77,000.00", "> SGP/26-27/104  2,95,000.00",
        "> SGP/26-27/105  94,400.00", ">", "> Regards,", "> Ganesh Patil, Shree Ganesh Precision Works"])
    (PACK / "15_WhatsApp_Chat_Vardhan_Purchase.txt").write_bytes(WA.encode("utf-8"))


def sync():
    ex = json.loads(FIX.read_text(encoding="utf-8"))
    docs = {d["id"]: d for d in ex["documents"]}
    for d in ex["documents"]:
        b = (PACK / d["filename"]).read_bytes()
        d["bytes"], d["sha256"] = len(b), hashlib.sha256(b).hexdigest()
    for e in ex["events"]:
        d, src = docs[e["source"]["docId"]], e["source"]
        path, want = PACK / d["filename"], norm(src["excerpt"])
        if path.suffix == ".pdf":
            text = norm(" ".join(p.get_text() for p in pymupdf.open(path)))
            assert want in text, f"{e['id']}: excerpt not in {d['filename']}"
        elif path.suffix in (".txt", ".eml", ".csv"):
            hits = [i + 1 for i, ln in enumerate(path.read_text(encoding="utf-8").splitlines()) if want in norm(ln)]
            assert len(hits) == 1, f"{e['id']}: excerpt found on lines {hits} of {d['filename']}"
            src["line"], src["page"] = hits[0], None
    FIX.write_text(json.dumps(ex, indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    print(f"{len(docs)} documents hashed, {len(ex['events'])} events checked")


if __name__ == "__main__":
    build()
    sync()
