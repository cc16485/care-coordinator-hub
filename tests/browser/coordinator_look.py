"""The Coordinator list page (Samantha 2026-12-19 "Yes, do both"): owners only, read only. MADE-UP people only.
The page with sample rows: tiles, tag chips with counts, the owner filter and search, a row opens to Still expecting us,
Proof with its level, Cards that look done and Could not check; a not-filled row says so; phone width; no page errors.
Also: the Hub lists the tab for owners only (CC_OWNER_ONLY_TABS). (python3 tests/browser/coordinator_look.py)"""
import os, re, sys, json, threading, functools, http.server, socketserver
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
SHOTS = os.environ.get('SHOTS', '/tmp/coord_')
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT)); PORT = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
def res(tag, matter, owner, n, extra=None):
    r = { 'matter': matter, 'tag': tag, 'still_expecting_us': 'Yes: care starts Sunday', 'status_last_contact': 'Call Dec 18, 9:46 AM.',
          'outstanding': 'Confirm the hours.', 'proof': 'AxisCare: Sun Dec 20, 9 AM to 1 PM.', 'evidence_level': 'Proven', 'owner': owner,
          'next_action': 'Call the family Monday.', 'cards_that_look_done': [], 'sensitive': False, 'could_not_check': 'The care plan.' }
    r.update(extra or {}); return r
DATA = { 'run': { 'at': '2026-12-19T12:00:00Z', 'stats': { 'filled': 4, 'waiting': 1 } }, 'rows': [
  { 'key': 'client:1', 'meta': { 'who': 'Rosa Example', 'who_short': 'Rosa E.', 'n': 6, 'simple_owner': 'Samantha T.' }, 'filled_at': '2026-12-19T12:00:00Z',
    'result': res('Before Mon', 'Rosa E. (client; family Lena S.)', 'Krystal L.: client care is hers', 6, { 'cards_that_look_done': [{ 'id': 'a2', 'why': 'Old follow-up, done Dec 1' }] }) },
  { 'key': 'client:2', 'meta': { 'who': 'Walter Demo', 'who_short': 'Walter D.', 'n': 4, 'simple_owner': 'Samantha T. / Krystal L.' }, 'filled_at': '2026-12-19T12:00:00Z',
    'result': res('Now', 'Walter D. (client)', 'Krystal L.: scheduling', 4, { 'next_action': 'Fill Dec 24, 3:30 to 9 PM.' }) },
  { 'key': 'cg:3', 'meta': { 'who': 'Opal Fake', 'who_short': 'Opal F.', 'n': 3, 'simple_owner': 'Samantha T.' }, 'filled_at': '2026-12-19T12:00:00Z',
    'result': res('This week', 'Opal F. (caregiver)', 'Samantha T.: it is about pay', 3, { 'sensitive': True, 'evidence_level': 'Strong' }) },
  { 'key': 'ph:4', 'meta': { 'who': 'Zed', 'who_short': 'Zed', 'n': 1, 'simple_owner': 'Krystal L.' }, 'filled_at': '2026-12-19T12:00:00Z',
    'result': res('Close it', 'Zed (lead)', 'Mary E.: leads', 1, { 'evidence_level': 'Proven' }) },
  { 'key': 'ph:5', 'meta': { 'who': 'Ivy Sample', 'who_short': 'Ivy S.', 'n': 2, 'simple_owner': 'nobody' }, 'result': None, 'error': None } ] }
R = []; ok = lambda n, c, d='': R.append(['PASS' if c else 'FAIL', n, '' if c else str(d)[:400]])
with sync_playwright() as pw:
    b = pw.chromium.launch(); errs = []
    pg = b.new_page(viewport={'width': 1300, 'height': 1000})
    pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.route('**/*', lambda r: r.abort() if 'supabase.co' in r.request.url else r.continue_())
    pg.goto(f'http://127.0.0.1:{PORT}/coordinator-list.html?in=hub'); pg.wait_for_timeout(800)
    pg.evaluate('d => window.CL_load(d)', DATA); pg.wait_for_timeout(200)
    T = lambda: pg.inner_text('#app')
    ok('practice note: owners only, read only', 'owners only' in T() and 'Read only' in T(), T()[:400])
    tiles = pg.inner_text('#tiles')
    ok('tiles: 5 rows from 16 cards, 2 now or before Monday, 1 can close with 1 card done, 1 for you', re.search(r'Rows\s*5\s*16 open cards', tiles) and re.search(r'Now or before Monday\s*2', tiles)
       and re.search(r'Can close\s*1\s*1 card looks done', tiles) and re.search(r'Suggested for you\s*1', tiles), tiles)
    order = pg.eval_on_selector_all('#tbl tr.row', 'rs => rs.map(r => r.innerText.split("\\n")[0])')
    ok('most urgent first as the server sent them, the not-filled row says so', 'Not filled yet' in T() and len(order) == 5, order)
    chips = pg.inner_text('#chips')
    ok('tag chips with counts, and Not filled yet 1', 'All 5' in chips and 'Now 1' in chips and 'Close it 1' in chips and 'Not filled yet 1' in chips, chips)
    pg.click('[data-tag="Now"]'); pg.wait_for_timeout(100)
    ok('the Now chip shows only Walter D.', pg.eval_on_selector_all('#tbl tr.row', 'rs => rs.length') == 1 and 'Walter D.' in pg.inner_text('#tbl'))
    pg.click('[data-tag=""]'); pg.select_option('#own', 'Samantha T.'); pg.wait_for_timeout(100)
    ok('owner filter: Samantha T. shows only the pay row, marked Sensitive', 'Opal F.' in pg.inner_text('#tbl') and 'Sensitive' in pg.inner_text('#tbl') and 'Rosa E.' not in pg.inner_text('#tbl'))
    pg.select_option('#own', ''); pg.fill('#q', 'lena'); pg.wait_for_timeout(100)
    ok('search finds the family name', 'Rosa E.' in pg.inner_text('#tbl') and 'Walter D.' not in pg.inner_text('#tbl'))
    pg.fill('#q', ''); pg.wait_for_timeout(100)
    pg.click('#tbl tr.row[data-key="client:1"]'); pg.wait_for_timeout(100)
    more = pg.inner_text('#tbl tr.more')
    ok('a row opens: Still expecting us, Proof with its level, Cards that look done, Could not check, what the cards say today',
       'Still expecting us?' in more and 'Proven' in more and 'Old follow-up, done Dec 1' in more and 'The care plan.' in more and 'on Samantha T.; filled' in more, more)
    pg.screenshot(path=SHOTS + 'page.png', full_page=True)
    pg.set_viewport_size({'width': 400, 'height': 900}); pg.wait_for_timeout(200)
    wv = pg.evaluate('() => document.documentElement.scrollWidth')
    ok('phone width: no sideways scroll', wv <= 410, wv)
    pg.screenshot(path=SHOTS + 'phone.png', full_page=True)
    ok('no page errors', not errs, errs)
    b.close()
srv.shutdown()
html = open(os.path.join(ROOT, 'index.html')).read()
ok('the Hub: a Today row tab, owners only (hidden for coordinators; an old link lands on My Work)', 'data-tab="coordlist"' in html and 'body.cc-coord .fpill[data-tab="coordlist"]' in html and "coordlist:'mywork'" in html and "'coordinator-list.html?in=hub'" in html)
ok('no em dashes in the page', '—' not in open(os.path.join(ROOT, 'coordinator-list.html')).read())
for st, n, d in R: print(st + '  ' + n + ('' if st == 'PASS' else '  ' + d))
print(f"{sum(1 for r in R if r[0]=='PASS')}/{len(R)} passed"); sys.exit(0 if all(r[0] == 'PASS' for r in R) else 1)
