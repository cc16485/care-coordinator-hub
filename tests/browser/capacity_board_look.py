# 2026-12-18 Recruit & Onboard > Ongoing openings > Capacity (capacity-board.js) on a fake AxisCare answer. Made-up people and towns only.
# python3 tests/browser/capacity_board_look.py
import os, json, datetime
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); OUT = '/tmp'
ron = open(os.path.join(ROOT, 'recruit-ongoing.js')).read(); cap = open(os.path.join(ROOT, 'capacity-board.js')).read()
today = datetime.date.today(); mon = today - datetime.timedelta(days=today.weekday())   # this Monday
def d(w, dow): return str(mon + datetime.timedelta(days=w * 7 + (dow - 1) % 7))          # dow 0 = Sun
V = []
def v(w, dow, cid, name, s, e, cg=None, cgn=None):
    if d(w, dow) < str(today): return                                                       # the reader starts today
    V.append({'date': d(w, dow), 'client_id': cid, 'client': name, 'start': f'{(s-1)%12+1}:00 {"AM" if s<12 else "PM"}', 'end': f'{(e-1)%12+1}:00 {"AM" if e<12 else "PM"}',
              'start24': f'{s:02d}:00', 'end24': f'{e:02d}:00', 'hours': e - s, 'caregiver_id': cg, 'caregiver': cgn})
for w in range(6):
    for dow in (1, 2, 3, 4, 5):                                                                                            # Level 3 evenings, PRN week to week, open past day 21
        far = (datetime.date.fromisoformat(d(w, dow)) - today).days >= 21
        v(w, dow, 'c1', 'Rose Example', 17, 21, *((None, None) if far else ('p1', 'Pat Prn')))
    v(w, 6, 'c2', 'Ivy Sample', 9, 13)                                                                                     # Level 1 Saturday, nobody
    for dow in (1, 2, 3, 4): v(w, dow, 'c3', 'Lou Fake', 8, 16, 'a1', 'Ana Example')                                        # Ana 32 h a week
    v(w, 1, 'c3', 'Lou Fake', 16, 20, 'b1', 'Bea Example')                                                                  # Bea 4 h a week
v(1, 3, 'c2', 'Ivy Sample', 13, 16)                                                                                        # one open visit next week
CENSUS = {'caregivers': [
    {'id': 'a1', 'first': 'Ana', 'last': 'Example', 'active': True, 'city': 'Ozark', 'classes': ['Level 3']},
    {'id': 'b1', 'first': 'Bea', 'last': 'Example', 'active': True, 'city': 'Springfield', 'classes': ['Level 2']},
    {'id': 'c1', 'first': 'Cal', 'last': 'Example', 'active': True, 'city': 'Nixa', 'classes': ['Level 1']},
    {'id': 'p1', 'first': 'Pat', 'last': 'Prn', 'active': True, 'city': 'Springfield', 'classes': ['PRN TEAM - CNA']},
    {'id': 'e1', 'first': 'Eve', 'last': 'Example', 'active': True, 'city': 'Springfield', 'classes': ['Level 2']},
    {'id': 'x1', 'first': 'Old', 'last': 'Example', 'active': False, 'city': 'Nixa', 'classes': ['Level 1']}]}
CLIENTS = {'clients': [{'id': 'c1', 'classes': ['Level 3'], 'city': 'Ozark'}, {'id': 'c2', 'classes': ['Level 1'], 'city': 'Nixa'}, {'id': 'c3', 'classes': ['Level 2'], 'city': 'Springfield'}]}
DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
AV = [{'axiscare_id': 'a1', 'target_hours': 40, 'updated_at': '2026-12-01T10:00:00Z', 'windows': {k: ['morning', 'afternoon'] for k in DAYS}},
      {'axiscare_id': 'b1', 'target_hours': 30, 'updated_at': '2026-11-20T10:00:00Z', 'windows': {k: (['evening'] if k in DAYS[:5] else []) for k in DAYS}},
      {'axiscare_id': 'c1', 'target_hours': 20, 'updated_at': '2026-11-02T10:00:00Z', 'windows': {k: (['morning'] if k in ('sat', 'sun') else []) for k in DAYS}},
      {'axiscare_id': 'p1', 'target_hours': 20, 'updated_at': '2026-11-02T10:00:00Z', 'windows': {k: ['morning'] for k in DAYS}}]
res = []; ck = lambda n, c, x=None: res.append((n, bool(c), '' if c else json.dumps(x)[:700]))
HTML = '<html><head><style>:root{--navy:#0D365F;--border:#e5e1d8;--bg:#F6F3EC;--text-muted:#6b7280}body{font-family:system-ui;padding:16px;background:#FBF8F2}</style></head><body><div id="capBox"></div><div id="ronBox"></div></body></html>'
SETUP = """([V,W,CEN,CL,AV,on])=>{ window.trainHubTok=async()=>'t'; window.TRAINING_HUB_ANON='a'; window.CALLS=[];
  window.DATA={ ops_settings:{ capacity_board_live:on }, caregiver_availability:AV };
  window.ccIsOwner=()=>false;
  window.cgdCensus=async()=>{ CALLS.push('census'); return CEN; };
  window.clCensusLoad=async()=>{ CALLS.push('clients'); return CL; };
  window.prnLoad=async()=>({ tracks:[] });
  window.fetch=async(u,o)=>{ CALLS.push(JSON.parse(o.body).mode); return { json:async()=>({ window:W+'..x', visits:V, incomplete_dates:[] }) }; }; }"""
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    def page(vw, on):
        pg = b.new_page(viewport={'width': vw, 'height': 900}); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.route('http://cap.test/**', lambda r: r.fulfill(status=200, content_type='text/html', body=HTML)); pg.goto('http://cap.test/'); pg.evaluate(SETUP, [V, str(today), CENSUS, CLIENTS, AV, on])
        pg.add_script_tag(content=ron); pg.add_script_tag(content=cap)
        pg.evaluate("RON.load()"); pg.wait_for_timeout(600); return pg
    txt = lambda pg: pg.evaluate("()=>document.getElementById('capBox').innerText")
    pg = page(1150, True); t = txt(pg); calls = pg.evaluate("CALLS")
    ck('AxisCare schedule read once, shared with Ongoing openings', calls.count('ongoing') == 1 and 'clients' in calls, calls)
    ck('census reads come after the schedule read (no burst)', calls.index('ongoing') < calls.index('clients'), calls)
    ck('tiles: room next week by level', 'room next week, Level 3 caregivers' in t and '8 h' in t and '26 h' in t and '20 h' in t, t)
    ck('tiles: hours to hire for and open visits next week', 'a week to hire for' in t and '24 h' in t and 'open visits next week' in t and '7 h' in t, t)   # Ivy's Saturday 4 h + one open visit 3 h
    ck('hire advice: Level 3 evenings short 12 h', 'Level 3' in t and 'about 12 h a week more than we have room for, mostly evenings' in t, t)
    gh = pg.evaluate("[...document.querySelectorAll('.cap-gh b')].map(x=>x.innerText)")
    ck('caregivers grouped by level, inactive left out', gh == ['Level 3', 'Level 2', 'Level 1', 'Level not set'] and 'Old Example' not in t and 'Ana Example' in t, gh)
    ck('PRN listed but not counted', 'Pat Prn' in t and 'PRN, not counted' in t, t)
    ck('no hours on file says so', 'wants: not on file' in t and '1 active caregiver has no hours wanted on file' in t, t)
    ck('quick check default 20 h Level 1: Bea alone', 'Yes.' in t and 'Bea Example has 26 h of room' in t, t)
    pg.evaluate("CAP.ask('level','3')"); t = txt(pg)
    ck('quick check Level 3: short, hire Level 3', 'Not yet.' in t and 'hire Level 3' in t, t)
    pg.evaluate("CAP.ask('level','1'); CAP.ask('time','weekends')"); t = txt(pg)
    ck('quick check weekends: Cal (said Sat, Sun), Ana', 'Cal Example has 20 h' in t, t)
    pg.evaluate("CAP.set('level','3')"); rows = pg.evaluate("[...document.querySelectorAll('.cap-tb tbody tr td:first-child b')].map(x=>x.innerText)")
    ck('Level 3 filter: only Ana', rows == ['Ana Example'], rows)
    pg.evaluate("CAP.set('level','2')"); rows = pg.evaluate("[...document.querySelectorAll('.cap-tb tbody tr td:first-child b')].map(x=>x.innerText)")
    ck('Level 2+ filter: Level 2 and 3', set(rows) == {'Ana Example', 'Bea Example', 'Eve Example'}, rows)
    pg.evaluate("CAP.set('level','all'); CAP.set('time','evenings')"); rows = pg.evaluate("[...document.querySelectorAll('.cap-tb tbody tr td:first-child b')].map(x=>x.innerText)")
    ck('evenings filter: Bea', rows == ['Bea Example'], rows)
    pg.evaluate("CAP.set('time','any'); CAP.set('group','town')"); gh = pg.evaluate("[...document.querySelectorAll('.cap-gh b')].map(x=>x.innerText)")
    ck('group by town', gh == ['Nixa', 'Ozark', 'Springfield'], gh)
    pg.evaluate("CAP.set('group','level')")
    ck('Ongoing openings still drawn below', 'Rose Example' in pg.evaluate("document.getElementById('ronBox').innerText"), 0)
    ck('no em dash on the page', '\u2014' not in txt(pg), 0)
    pg.screenshot(path=os.path.join(OUT, 'cap_desktop.png'), full_page=True)
    pg = page(390, True)
    ck('phone: no sideways scroll', not pg.evaluate("document.documentElement.scrollWidth>innerWidth+2"), pg.evaluate("[document.documentElement.scrollWidth, [...document.querySelectorAll('#capBox *')].filter(e=>e.getBoundingClientRect().right>392).slice(0,4).map(e=>e.className||e.tagName)]"))
    pg.screenshot(path=os.path.join(OUT, 'cap_phone.png'), full_page=True)
    pg = page(1150, False)
    ck('switch off: nothing drawn, census not read for it', txt(pg) == '' and 'clients' not in pg.evaluate("CALLS"), txt(pg))
    ck('switch off: Ongoing openings unchanged', 'Rose Example' in pg.evaluate("document.getElementById('ronBox').innerText"), 0)
    pg.evaluate("window.ccIsOwner=()=>true; CAP.preview(true)"); pg.wait_for_timeout(400)
    ck('owner preview shows it for them only', 'Preview, only you' in txt(pg), txt(pg))
    pg.evaluate("CAP.preview(false)")
    ck('no page errors', not errs, errs)
    b.close()
for n, ok, x in res: print(('PASS  ' if ok else 'FAIL  ') + n + ('' if ok else '  ' + x))
print(f"{sum(1 for r in res if r[1])} / {len(res)}"); print('screenshots: /tmp/cap_desktop.png, /tmp/cap_phone.png')
import sys; sys.exit(0 if all(r[1] for r in res) else 1)
