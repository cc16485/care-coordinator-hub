"""ride-help.html, SOPs > Ride to Work (2026-12-02, her ask: set up Uber for Business and link it in the Hub with instructions).
A reading page, nothing saved. Chromium AND WebKit at 360px and 1024px: the Uber link opens business.uber.com in a new tab;
to/from work says $10 and YES first, no Uber between clients or for errands; the $15.00 payroll check shows; the YES text copies; no em dashes;
no "pick up another caregiver" (her word 12-02: we don't offer it); nothing wider than the screen; no page errors.
Hub wiring: index.html has the SOPs pill, the frame loads ride-help.html?in=hub, and #ride-to-work is an alias.
python3 tests/browser/ride_help_look.py"""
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
ck('hub: SOPs row has Ride to Work', 'data-tab="ridehelp"' in idx and "'supplies','ridehelp']" in idx)
ck('hub: the tab opens ride-help.html inside the Hub', "ccHubFrame(document.getElementById('rideHelpFrame'), 'ride-help.html?in=hub')" in idx and 'id="rideHelpFrame"' in idx)
ck('hub: #ride-to-work works', "'ride-to-work':'ridehelp'" in idx)

with sync_playwright() as p:
    for eng in ('chromium', 'webkit'):
        b = getattr(p, eng).launch()
        for width in (360, 1024):
            tag = '%s %dpx' % (eng, width)
            ctx = b.new_context(viewport={'width': width, 'height': 900})
            if eng == 'chromium': ctx.grant_permissions(['clipboard-read', 'clipboard-write'])
            pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.route('**/fonts.googleapis.com/**', lambda r, q: r.fulfill(status=200, body=''))
            pg.goto(BASE + '/ride-help.html'); pg.wait_for_selector('#uberLink')
            a = pg.locator('#uberLink')
            ck(tag + ': the Uber link opens business.uber.com in a new tab', a.get_attribute('href') == 'https://business.uber.com' and a.get_attribute('target') == '_blank')
            t = pg.inner_text('main')
            ck(tag + ': to or from work is $10 and YES first', '$10 from pay' in t and 'before' in t and 'YES' in t)
            ck(tag + ': no Uber between clients or for errands', "We don't book Uber between clients" in t and 'Free' not in t)
            ck(tag + ': the $15.00 payroll check shows', '$15.00 an hour' in t and 'never from overtime pay' in t)
            ck(tag + ': it says ride help is our call, about 10 miles, $30 cap', "office's discretion" in t and 'about 10 miles' in t and '$30' in t and 'Samantha or Zach decides' in t)
            ck(tag + ': says car trouble is never a reason to miss a shift', 'Car trouble is never a reason to miss a shift.' in t and 'company program with Uber' in t)
            ck(tag + ': no em dashes', '—' not in t)
            ck(tag + ': caregiver pickups are not offered', 'drive other caregivers' in t and 'pick up another caregiver' not in t.lower())
            v = pg.evaluate("(()=>{const v=document.querySelector('#video video');return v?{src:v.querySelector('source').getAttribute('src'),poster:v.getAttribute('poster'),w:v.getBoundingClientRect().width}:null})()")
            ck(tag + ': booking video is on the page', bool(v) and v['src']=='ride-video/booking-ride-to-work.mp4' and v['w']>200, v)
            if width >= 1000:
                ck(tag + ': video file loads', pg.evaluate("fetch('ride-video/booking-ride-to-work.mp4',{method:'HEAD'}).then(r=>r.ok)"))
                ck(tag + ': poster loads', pg.evaluate("fetch('ride-video/booking-ride-to-work-poster.jpg',{method:'HEAD'}).then(r=>r.ok)"))
            ck(tag + ': GHL snippet option is named', 'Ride to Work YES text' in pg.inner_text('#snippetTip'))
            ck(tag + ': nothing wider than the screen', pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'), pg.evaluate('document.documentElement.scrollWidth'))
            if eng == 'chromium':
                pg.click('#copyYes'); pg.wait_for_timeout(200)
                clip = pg.evaluate('navigator.clipboard.readText()')
                ck(tag + ': the YES text copies', clip.startswith('Hi [first name]') and 'Reply YES' in clip, clip)
            ck(tag + ': no page errors', not errs, errs)
            ctx.close()
        b.close()
fails = [r for r in R if r[0] == 'FAIL']
for r in R: print(r[0], r[1], r[2])
print('%d/%d passed' % (len(R) - len(fails), len(R)))
sys.exit(1 if fails else 0)
