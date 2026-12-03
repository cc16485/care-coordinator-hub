"""payroll.html, SOPs > Procedures > Office "Running payroll" (2026-12-03, her ask: an exact-steps payroll manual in the Hub).
Reading page, nothing saved. Chromium + WebKit at 360px and 1024px: all five steps and the exact AxisCare/Viventium button
names show; Monday to Sunday, Friday payday, Wednesday 2:00 PM Central deadline; no em dashes; no sentence starts with "And";
nothing wider than the screen (tables scroll); no page errors. Hub wiring: index.html PAGES has page_payroll under Office.
python3 tests/browser/payroll_look.py"""
import sys, os, re, threading, functools, http.server
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
R = []
def ck(n, c, d=''): R.append(('PASS' if c else 'FAIL', n, '' if c else str(d)[:300]))
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d' % srv.server_address[1]
idx = open(os.path.join(ROOT, 'index.html')).read()
ck('hub: SOPs Procedures lists the payroll page under Office', "id:'page_payroll', moment:'office'" in idx and "page:'payroll.html'" in idx)
NEED = ['Visit Verification', 'LOAD VISITS', 'New Payroll Batch', 'All paid', 'CREATE PAYROLL BATCH', 'Download Viventium',
        'Payroll Export', 'Export for Viventium', 'START PAYROLL', 'Import Payroll', 'REVIEW PAYROLL', 'SUBMIT PAYROLL',
        'Monday to Sunday', 'Wednesday at 2:00 PM Central', 'Never delete or undo a batch', 'OR Orientation / Training', '$15.00', 'Tapcheck repayments', 'INSTPAY On Demand Pay Reimbursement', 'alerts@tapcheck.com']
with sync_playwright() as p:
    for eng in ('chromium', 'webkit'):
        b = getattr(p, eng).launch()
        for w in (360, 1024):
            tag = '%s %dpx' % (eng, w)
            pg = b.new_page(viewport={'width': w, 'height': 900}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.route('**/fonts.googleapis.com/**', lambda r, q: r.fulfill(status=200, body=''))
            pg.goto(BASE + '/payroll.html'); pg.wait_for_load_state('load'); pg.evaluate("Promise.all([...document.images].map(i=>{i.loading='eager'; return i.complete?1:new Promise(r=>{i.onload=i.onerror=r})}))"); t = pg.inner_text('main')
            miss = [n for n in NEED if n not in t]
            ck(tag + ': every step and exact button name shows', not miss, miss)
            hs = pg.eval_on_selector_all('h3', 'els => els.map(e => e.textContent)')
            steps = [h[:7] for h in hs if h.startswith('Step ')]
            ck(tag + ': five step headings in order', steps == ['Step 1:', 'Step 2:', 'Step 3:', 'Step 4:', 'Step 5:'], steps)
            ck(tag + ': no em dashes', '—' not in t)
            ck(tag + ': no sentence starts with "And"', not re.search(r'(^|[.!?]\s+)And\s', t))
            ck(tag + ': nothing wider than the screen', pg.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), pg.evaluate('document.documentElement.scrollWidth'))
            imgs = pg.eval_on_selector_all('.shot img', 'els => els.map(e => [e.getAttribute("src"), e.naturalWidth])')
            ck(tag + ': five screenshots load', len(imgs) == 5 and all(w > 0 for _, w in imgs), imgs)
            vid = pg.eval_on_selector('#video video source', 'e => e.getAttribute("src")')
            ok = pg.evaluate("fetch('payroll-shots/running-payroll.mp4',{method:'HEAD'}).then(r=>r.ok)")
            ck(tag + ': the payroll video is on the page and its file is there', vid == 'payroll-shots/running-payroll.mp4' and ok, [vid, ok])
            ck(tag + ': no page errors', not errs, errs)
            pg.close()
        b.close()
f = [r for r in R if r[0] == 'FAIL']
for r in R: print(r[0], r[1], r[2])
print('%d/%d passed' % (len(R) - len(f), len(R))); sys.exit(1 if f else 0)
