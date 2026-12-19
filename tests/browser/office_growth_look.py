"""Our Office, Growth plan: the "How the office grows" table (2026-12-18, her ask). Seats come by client hours:
1 Care Coordinator per 500, 1 Lead Caregiver per 1,000 (40 guaranteed: 20 lead + 20 caseload), the 3rd coordinator
at 1,500. office.html offline with a stubbed Supabase and made-up rows. python3 tests/browser/office_growth_look.py"""
import os, socket, subprocess, sys, time, json
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
HTML = open(os.path.join(ROOT, 'office.html')).read()
ROWS = [
  {'id': 'o1', 'kind': 'seat', 'status': 'filled', 'team': 'owners', 'title': 'Owner', 'person': 'Pat Owner', 'sort': 10},
  {'id': 'c1', 'kind': 'seat', 'status': 'filled', 'team': 'office', 'title': 'Care Coordinator', 'person': 'Casey Test', 'reports_to': 'o1', 'sort': 30},
  {'id': 'f3', 'kind': 'seat', 'status': 'future', 'team': 'office', 'title': 'Care Coordinator (9 AM to 4 PM)', 'hours': 'Mon-Fri 9 AM-4 PM', 'reports_to': 'o1', 'sort': 45,
   'trigger': 'When we reach 1,500 client hours a week, we add a 3rd Care Coordinator, 9 AM to 4 PM, Monday to Friday.'},
  {'id': 'structure', 'kind': 'structure', 'title': 'How the office grows, by client hours', 'lead': 'Seats are added by hours.',
   'rule': [{'n': '1 Care Coordinator', 't': 'for every 500 client hours a week'}, {'n': '1 Lead Caregiver', 't': 'for every 1,000 client hours a week'}],
   'rows': [{'hours': '1,000', 'coord': '2', 'lead': '1 lead: 40 guaranteed (20 lead + 20 caseload)', 'what': 'Two coordinators.'},
            {'hours': '1,500', 'coord': '3', 'lead': '1 lead: 40 guaranteed (20 lead + 20 caseload)', 'what': 'Add a 3rd Care Coordinator, 9 AM to 4 PM.', 'next': True}],
   'notes': ['Each lead is guaranteed 40 hours.']},
  {'id': 'settings', 'kind': 'settings', 'editors': []},
]
STUB = """window.supabase = { createClient: function () { var rows = %s; return {
  auth: { getSession: function () { return Promise.resolve({ data: { session: { user: { email: 'test@practice.invalid' } } } }); }, signInWithPassword: function () { return Promise.resolve({}); } },
  from: function () { var q = { select: function () { return q; }, eq: function () { return q; }, maybeSingle: function () { return Promise.resolve({ data: { data: rows }, error: null }); } }; return q; },
  rpc: function () { return Promise.resolve({}); }, storage: { from: function () { return {}; } } }; } };""" % json.dumps(ROWS)
s_ = socket.socket(); s_.bind(('127.0.0.1', 0)); PORT = s_.getsockname()[1]; s_.close()
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '-d', ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
R = []
ok = lambda n, c, d='': R.append(('PASS' if c else 'FAIL', n, '' if c else str(d)[:400]))
ok('no em dashes in the new table code', '—' not in HTML.split('function renderGrowthRule')[1].split('function renderStats')[0])
try:
  with sync_playwright() as pw:
    b = pw.chromium.launch(); pg = b.new_page(viewport={'width': 1280, 'height': 900}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.route('**/cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=STUB))
    pg.route('**/*supabase.co/**', lambda r: r.abort())
    pg.goto(f'http://127.0.0.1:{PORT}/office.html'); pg.wait_for_timeout(1200)
    ok('Today: the table is hidden', pg.evaluate("document.getElementById('growthRule').classList.contains('hide')"))
    pg.click('#vGrowth'); pg.wait_for_timeout(200)
    t = pg.inner_text('#growthRule')
    ok('Growth plan: the table shows', not pg.evaluate("document.getElementById('growthRule').classList.contains('hide')") and 'How the office grows' in t, t[:300])
    ok('the rule line: 1 coordinator per 500, 1 lead per 1,000', '1 Care Coordinator' in t and 'for every 500 client hours' in t and '1 Lead Caregiver' in t, t[:400])
    ok('the columns', all(h in t for h in ['Client hours a week', 'Care coordinators', 'Lead caregivers', 'What changes']), t[:400])
    ok('1,500 row: add a 3rd Care Coordinator, highlighted', '3rd Care Coordinator' in t and pg.evaluate("!!document.querySelector('#growthRule tr.next') && document.querySelector('#growthRule tr.next').innerText.includes('1,500')"))
    ok('lead hours, no fractions', '40 guaranteed (20 lead + 20 caseload)' in t and '½' not in t and '1.5' not in t, t)
    ok('the future 3rd coordinator seat is on the chart', 'Care Coordinator (9 AM to 4 PM)' in pg.inner_text('#tree'))
    pg.click('#vCov'); pg.wait_for_timeout(150)
    ok('Coverage: the table is hidden again', pg.evaluate("document.getElementById('growthRule').classList.contains('hide')"))
    pg.click('#vGrowth'); pg.wait_for_timeout(150)
    pg.screenshot(path=os.path.join(HERE, 'office-growth.png'), full_page=False)
    pg.set_viewport_size({'width': 390, 'height': 844}); pg.wait_for_timeout(150)
    ok('phone width: no page-wide sideways scroll', pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), pg.evaluate("[document.documentElement.scrollWidth, window.innerWidth]"))
    ok('no page errors', not errs, errs[:3])
    b.close()
finally:
  srv.terminate()
for s, n, d in R: print(s, '·', n, d)
print(sum(r[0] == 'PASS' for r in R), '/', len(R))
sys.exit(0 if all(r[0] == 'PASS' for r in R) else 1)
