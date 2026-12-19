"""client-setup.html, SOPs > Procedures > Set up a new client in AxisCare (2026-12-03, her ask "make a video for Axiscare client setup").
A reading page, nothing saved. Chromium AND WebKit at 360px and 1024px: the video and poster load; all seven steps show;
blanks-only rule, Open Visit Note and the five-line Profile Note are there; no door codes; no em dashes; no sentence starts with "And";
nothing wider than the screen; no page errors. Hub wiring: index.html PAGES has page_client_setup under assess.
python3 tests/browser/client_setup_look.py"""
import sys, os, threading, functools, http.server, re
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
R = []
def ck(n, c, d=''): R.append(('PASS' if c else 'FAIL', n, '' if c else str(d)[:300]))
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d' % srv.server_address[1]
idx = open(os.path.join(ROOT, 'index.html')).read()
ck('hub: SOPs Procedures lists the client setup page', "id:'page_client_setup', moment:'assess'" in idx and "page:'client-setup.html'" in idx)
with sync_playwright() as p:
    for eng in ('chromium', 'webkit'):
        b = getattr(p, eng).launch()
        for width in (360, 1024):
            tag = '%s %dpx' % (eng, width)
            pg = b.new_context(viewport={'width': width, 'height': 900}).new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.goto(BASE + '/client-setup.html'); pg.wait_for_selector('#video video')
            t = pg.inner_text('main')
            v = pg.evaluate("(()=>{const v=document.querySelector('#video video');return {src:v.querySelector('source').getAttribute('src'),w:v.getBoundingClientRect().width}})()")
            ck(tag + ': video is on the page', v['src'] == 'client-setup-video/client-setup.mp4' and v['w'] > 200, v)
            if width >= 1000:
                ck(tag + ': video file loads', pg.evaluate("fetch('client-setup-video/client-setup.mp4',{method:'HEAD'}).then(r=>r.ok)"))
                ck(tag + ': poster loads', pg.evaluate("fetch('client-setup-video/client-setup-poster.jpg',{method:'HEAD'}).then(r=>r.ok)"))
            ck(tag + ': all seven steps', all(pg.locator('#s%d' % i).count() == 1 for i in range(1, 8)))
            ck(tag + ': fill blanks only rule', 'fill blanks only' in t.lower())
            ck(tag + ': open visit note + profile note', 'Open Visit Note' in t and 'Profile Note' in t and 'Call-off:' in t and 'Entry:' in t)
            ck(tag + ': never a door code', 'code from the office' in t)
            ck(tag + ': no em dashes', '—' not in t)
            ck(tag + ': no sentence starts with And', not re.search(r'(^|[.!?]\s+)And\b', t, re.M))
            ck(tag + ': nothing wider than the screen', pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'), pg.evaluate('document.documentElement.scrollWidth'))
            ck(tag + ': no page errors', not errs, errs)
        b.close()
srv.shutdown()
for r in R: print(r[0], r[1], r[2])
f = [r for r in R if r[0] == 'FAIL']; print('%d/%d passed' % (len(R) - len(f), len(R))); sys.exit(1 if f else 0)
