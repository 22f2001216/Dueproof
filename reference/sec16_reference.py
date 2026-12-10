"""Reference Sec 16 MSMED interest calculator. The TS engine must reproduce its output to the paisa.
Run: python sec16_reference.py  (prints the golden markdown tables used in PLAN.md section 5)
Any change to BANK means rerunning this and updating PLAN.md section 5 and tests/golden.test.ts."""
from datetime import date, timedelta
from decimal import Decimal as D, ROUND_HALF_UP
import calendar, json, pathlib

_RATES = pathlib.Path(__file__).resolve().parent.parent / 'data' / 'rbi-bank-rate.json'
BANK = [(date.fromisoformat(r['effectiveFrom']), D(r['bankRate'])) for r in json.loads(_RATES.read_text())]

def bank_rate(d):
    r = None
    for eff, v in BANK:
        if d >= eff:
            r = v
    if r is None:
        raise ValueError(f"no bank rate for {d}")
    return r

def addm(d, k):
    m = d.month - 1 + k; y = d.year + m // 12; m = m % 12 + 1
    return date(y, m, min(d.day, calendar.monthrange(y, m)[1]))

def q(x):
    return x.quantize(D('0.01'), ROUND_HALF_UP)

def interest(P, due, asof):
    """Daily accrual at 3x bank rate / 365, capitalised at monthly rests from S = due + 1.
    Returns (interest, overdue_days, slices); a slice = one (rest period x rate) piece."""
    S = due + timedelta(1); bal = D(P); k = 1; start = S; slices = []
    while start <= asof:
        rest = addm(S, k); end = min(rest - timedelta(1), asof); acc = D(0)
        d = start; sl_start = start; sl_rate = bank_rate(d); sl_acc = D(0)
        while d <= end:
            br = bank_rate(d)
            if br != sl_rate:
                slices.append([sl_start, d - timedelta(1), sl_rate, bal, sl_acc, False])
                sl_start, sl_rate, sl_acc = d, br, D(0)
            day = bal * br * 3 / 100 / 365
            acc += day; sl_acc += day; d += timedelta(1)
        slices.append([sl_start, end, sl_rate, bal, sl_acc, end == rest - timedelta(1)])
        bal += acc; start = rest; k += 1
    return q(bal - D(P)), (asof - due).days, slices

ASOF = date(2026, 12, 10)
ROWS = [('SGP/26-27/102', 86000, date(2026, 8, 11)), ('SGP/26-27/103', 177000, date(2026, 8, 24)),
        ('SGP/26-27/104', 295000, date(2026, 9, 7)), ('SGP/26-27/105', 94400, date(2026, 8, 22))]

if __name__ == '__main__':
    tp = ti = D(0)
    for n, P, due in ROWS:
        i, od, sl = interest(P, due, ASOF); tp += P; ti += i
        print(f"\n{n}: principal {P}, due {due}, overdue {od} days, interest {i}")
        print("| from | to | days | bank rate | annual | opening balance | interest | rest at end |")
        print("|---|---|---|---|---|---|---|---|")
        for a, b, br, ob, acc, rest in sl:
            print(f"| {a} | {b} | {(b - a).days + 1} | {br} | {br * 3} | {q(ob)} | {q(acc)} | {'yes' if rest else 'no'} |")
    print(f"\nprincipal {tp} interest {ti} total {tp + ti}")
    i, _, _ = interest(100000, date(2026, 12, 3), date(2026, 12, 9))
    assert i == q(D(100000) * D('0.1875') * 6 / 365) == D('308.22'), i
    print("self-check 6 days at 18.75% on 1,00,000 =", i)
