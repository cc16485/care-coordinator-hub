# 2026-12-16 Recruit > Ongoing openings (recruit-ongoing.js) with a fake AxisCare answer. Made-up clients and caregivers.
# python3 tests/browser/recruit_ongoing_look.py
import os, json, datetime
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); OUT = '/tmp'
src = open(os.path.join(ROOT, 'recruit-ongoing.js')).read()
mon = datetime.date.today() + datetime.timedelta(days=(7 - datetime.date.today().weekday()) % 7 or 7)
def d(w, dow): return str(mon + datetime.timedelta(days=w * 7 + (dow - 1) % 7))
V = []
def v(w, dow, cid, name, s, e, cg=None, cgn=None):
    V.append({'date': d(w, dow), 'client_id': cid, 'client': name, 'start': f'{(s-1)%12+1}:00 {"AM" if s<12 else "PM"}', 'end': f'{(e-1)%12+1}:00 {"AM" if e<12 else "PM"}',
              'start24': f'{s:02d}:00', 'end24': f'{e:02d}:00', 'hours': e - s, 'caregiver_id': cg, 'caregiver': cgn})
for w in range(4):
    for dow in (1, 2, 3, 4, 5): v(w, dow, 'c1', 'Rose Example', 8, 12, 'p1', 'Pat Prn')
    v(w, 6, 'c2', 'Ivy Sample', 9, 13)
    v(w, 2, 'c3', 'Lou Fake', 17, 21, 'r1' if w != 1 else 'p1', 'Amy Reg' if w != 1 else 'Pat Prn')
    v(w, 0, 'c2', 'Ivy Sample', 18, 22, 'p2' if w % 2 else None, 'Quinn Prn' if w % 2 else None)
v(1, 4, 'c4', 'Gus Test', 13, 16, 'p2', 'Quinn Prn')
res = []; ck = lambda n, c, x=None: res.append((n, bool(c), '' if c else json.dumps(x)[:500]))
HTML = '<html><head><style>:root{--navy:#0D365F;--border:#e5e1d8;--bg:#F6F3EC;--text-muted:#6b7280}body{font-family:system-ui;padding:16px;background:#FBF8F2}</style></head><body><div id="ronBox"></div></body></html>'
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    for vw, shot in ((1100, 'ron_desktop.png'), (390, 'ron_phone.png')):
        pg = b.new_page(viewport={'width': vw, 'height': 900}); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.set_content(HTML)
        pg.evaluate("""([V])=>{ window.trainHubTok=async()=>'t'; window.TRAINING_HUB_ANON='a'; window.CALLS=[];
          window.cgdCensus=async()=>({ caregivers:[{id:'p1',classes:['PRN TEAM - CNA']},{id:'r1',classes:['Level 2 (Personal Care)']}] });
          window.prnLoad=async()=>({ tracks:[{track:'prn_team',axiscare_caregiver_id:'p2'}] });
          window.fetch=async(u,o)=>{ CALLS.push(JSON.parse(o.body)); return { json:async()=>({ visits:V, incomplete_dates:[] }) }; }; }""", [V])
        pg.add_script_tag(content=src)
        pg.evaluate("RON.load()"); pg.wait_for_timeout(300)
        t = pg.evaluate("()=>({ txt:document.getElementById('ronBox').innerText, calls:CALLS, clients:[...document.querySelectorAll('.ron-ch b')].map(x=>x.innerText), wide:document.documentElement.scrollWidth>innerWidth+2 })")
        if vw == 1100:
            ck('asks AxisCare for 4 weeks in ongoing mode', t['calls'] == [{'mode': 'ongoing', 'days': 28}], t['calls'])
            ck('Rose: Mon to Fri 8 to 12, PRN covering, 20 h', 'Rose Example' in t['clients'] and 'Mon to Fri' in t['txt'] and 'PRN covering' in t['txt'] and '20 h a week' in t['txt'], t['txt'])
            ck('Ivy: Sat nobody + Sun PRN some weeks', 'Nobody' in t['txt'] and 'PRN some weeks, nobody others' in t['txt'], t['txt'])
            ck('PRN read from the AxisCare class and from PRN Teams', 'Pat Prn' in t['txt'] and 'Quinn Prn' in t['txt'], t['txt'])
            ck('Lou (regular caregiver, PRN covered one call-off) is not listed', 'Lou Fake' not in t['clients'], t['clients'])
            ck('one-time shift folded apart', 'One-time shifts PRN or nobody has (1)' in t['txt'], t['txt'])
            ck('totals: 28 h a week to hire for (20 + 4 + 4)', '28 h' in t['txt'] and 'a week to hire for' in t['txt'], t['txt'])
            ck('hire for line', 'HIRE FOR' in t['txt'].upper() and 'Mon to Sat mornings' in t['txt'] and 'Sun evenings' in t['txt'], t['txt'])
        else:
            ck('phone: no sideways scroll', not t['wide'], t)
        pg.screenshot(path=os.path.join(OUT, shot), full_page=True)
    ck('no page errors', not errs, errs)
    b.close()
for n, ok, x in res: print(('PASS  ' if ok else 'FAIL  ') + n + ('' if ok else '  ' + x))
print(f"{sum(1 for r in res if r[1])} / {len(res)}"); print('screenshots: /tmp/ron_desktop.png, /tmp/ron_phone.png')
