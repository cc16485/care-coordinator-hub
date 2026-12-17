# 2026-12-17 (21-day rule) Recruit > Ongoing openings (recruit-ongoing.js) with a fake AxisCare answer. Made-up clients and caregivers.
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
for w in range(5):
    far = w >= 3
    for dow in (1, 2, 3, 4, 5): v(w, dow, 'c1', 'Rose Example', 8, 12, *((None, None) if far else ('p1', 'Pat Prn')))   # PRN week to week, open past day 21
    v(w, 6, 'c2', 'Ivy Sample', 9, 13)                                                                                  # nobody ever
    v(w, 2, 'c3', 'Lou Fake', 17, 21, 'r1' if w != 1 else 'p1', 'Amy Reg' if w != 1 else 'Pat Prn')                    # regular, PRN covered once
    v(w, 0, 'c2', 'Ivy Sample', 18, 22, *((None, None) if far or w == 1 else ('p2', 'Quinn Prn')))                     # PRN some weeks, nobody others
    v(w, 5, 'c5', 'Mae Swap', 13, 17, *((None, None) if w == 4 else ('r1', 'Amy Reg')))                                # one-time swap past day 21
v(1, 4, 'c4', 'Gus Test', 13, 16)                                                                                       # one-time open
res = []; ck = lambda n, c, x=None: res.append((n, bool(c), '' if c else json.dumps(x)[:500]))
HTML = '<html><head><style>:root{--navy:#0D365F;--border:#e5e1d8;--bg:#F6F3EC;--text-muted:#6b7280}body{font-family:system-ui;padding:16px;background:#FBF8F2}</style></head><body><div id="ronBox"></div></body></html>'
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    for vw, shot in ((1100, 'ron_desktop.png'), (390, 'ron_phone.png')):
        pg = b.new_page(viewport={'width': vw, 'height': 900}); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.set_content(HTML)
        pg.evaluate("""([V,W])=>{ window.trainHubTok=async()=>'t'; window.TRAINING_HUB_ANON='a'; window.CALLS=[];
          window.cgdCensus=async()=>({ caregivers:[{id:'p1',classes:['PRN TEAM - CNA']},{id:'r1',classes:['Level 2 (Personal Care)']}] });
          window.prnLoad=async()=>({ tracks:[{track:'prn_team',axiscare_caregiver_id:'p2'}] });
          window.fetch=async(u,o)=>{ CALLS.push(JSON.parse(o.body)); return { json:async()=>({ window:W+'..x', visits:V, incomplete_dates:[] }) }; }; }""", [V, str(mon)])
        pg.add_script_tag(content=src)
        pg.evaluate("RON.load()"); pg.wait_for_timeout(300)
        t = pg.evaluate("()=>({ txt:document.getElementById('ronBox').innerText, calls:CALLS, clients:[...document.querySelectorAll('.ron-ch b')].map(x=>x.innerText), wide:document.documentElement.scrollWidth>innerWidth+2 })")
        if vw == 1100:
            ck('asks AxisCare for 5 weeks in ongoing mode', t['calls'] == [{'mode': 'ongoing', 'days': 35}], t['calls'])
            ck('Rose: Mon to Fri 8 to 12, covered next 3 weeks, 20 h', 'Rose Example' in t['clients'] and 'Mon to Fri' in t['txt'] and 'Covered next 3 weeks' in t['txt'] and '20 h a week' in t['txt'], t['txt'])
            ck('Ivy: Sat nobody + Sun gaps', 'Nobody next 3 weeks' in t['txt'] and 'Gaps next 3 weeks' in t['txt'], t['txt'])
            ck('PRN read from the AxisCare class and from PRN Teams', 'Pat Prn' in t['txt'] and 'Quinn Prn' in t['txt'], t['txt'])
            ck('Lou (regular, PRN covered once) and Mae (one-time swap) not listed', 'Lou Fake' not in t['clients'] and 'Mae Swap' not in t['clients'], t['clients'])
            ck('one-time shift folded apart', 'One-time open shifts (1)' in t['txt'], t['txt'])
            ck('totals: 28 h a week to hire for (20 + 4 + 4)', '28 h' in t['txt'] and 'a week to hire for' in t['txt'], t['txt'])
            ck('hire for line', 'HIRE FOR' in t['txt'].upper() and 'Mon to Sat mornings' in t['txt'] and 'Sun evenings' in t['txt'], t['txt'])
        else:
            ck('phone: no sideways scroll', not t['wide'], t)
        pg.screenshot(path=os.path.join(OUT, shot), full_page=True)
    pg = b.new_page(viewport={'width': 1100, 'height': 900}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.set_content(HTML)
    miss = [d(4, k) for k in range(1, 7)]
    pg.evaluate("""([W,M])=>{ window.trainHubTok=async()=>'t'; window.TRAINING_HUB_ANON='a';
      window.fetch=async()=>({ json:async()=>({ window:W+'..x', visits:[], incomplete_dates:M }) }); }""", [str(mon), miss])
    pg.add_script_tag(content=src); pg.evaluate("RON.load()"); pg.wait_for_timeout(300)
    t = pg.evaluate("()=>document.getElementById('ronBox').innerText")
    ck('AxisCare missing days past day 21: never the all-clear', 'No ongoing openings' not in t and 'NOT COMPLETE' in t and 'Could not read enough of AxisCare' in t, t)
    pg = b.new_page(viewport={'width': 1100, 'height': 900}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.set_content(HTML)
    pg.evaluate("""([V,W])=>{ window.trainHubTok=async()=>'t'; window.TRAINING_HUB_ANON='a'; window.CN=0;
      window.cgdCensus=async()=>{ if(++CN===1) throw new Error('blip'); return { caregivers:[{id:'p1',classes:['PRN TEAM - CNA']}] }; };
      window.fetch=async()=>({ json:async()=>({ window:W+'..x', visits:V, incomplete_dates:[] }) }); }""", [V, str(mon)])
    pg.add_script_tag(content=src); pg.evaluate("RON.load()"); pg.wait_for_timeout(5000)
    t = pg.evaluate("()=>({ txt:document.getElementById('ronBox').innerText, n:CN })")
    ck('census blip is retried: PRN tag kept, no class warning', t['n'] == 2 and 'Pat Prn (PRN)' in t['txt'] and 'classes could not be read' not in t['txt'], t)
    pg = b.new_page(viewport={'width': 1100, 'height': 900}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.set_content(HTML)
    pg.evaluate("""([V,W])=>{ window.trainHubTok=async()=>'t'; window.TRAINING_HUB_ANON='a';
      window.cgdCensus=async()=>{ throw new Error('down'); };
      window.fetch=async()=>({ json:async()=>({ window:W+'..x', visits:V, incomplete_dates:[] }) }); }""", [V, str(mon)])
    pg.add_script_tag(content=src); pg.evaluate("RON.load()"); pg.wait_for_timeout(5000)
    t = pg.evaluate("()=>document.getElementById('ronBox').innerText")
    ck('census down: says so, openings still listed', 'classes could not be read' in t and 'Rose Example' in t, t)
    ck('no page errors', not errs, errs)
    b.close()
for n, ok, x in res: print(('PASS  ' if ok else 'FAIL  ') + n + ('' if ok else '  ' + x))
print(f"{sum(1 for r in res if r[1])} / {len(res)}"); print('screenshots: /tmp/ron_desktop.png, /tmp/ron_phone.png')
