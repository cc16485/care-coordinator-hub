"""The Today row (2026-12-19, her "Yes, build it"): Operations Board, Calendar, Team Line and Growth side by side; the
Operations Board strip keeps the work (board, AI call reader; My Desk where it is on). Our Office is on the SOPs row.
Old #our-office and #myweek links still land somewhere.
(python3 tests/browser/ops_office_look.py)"""
import sys, pathlib, re
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[2]
src = (ROOT / 'tests/browser/team_work_look.py').read_text()
STUB = re.search(r'STUB = r"""(.*?)"""', src, re.S).group(1)
T = r"""
async()=>{
  const R=[], ok=(n,c,d)=>R.push([c?'PASS':'FAIL',n,c?'':JSON.stringify(d===undefined?'':d).slice(0,300)]); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const $=id=>document.getElementById(id);
  document.getElementById('appScreen').classList.add('on'); document.getElementById('signinScreen').style.display='none';
  (0,eval)("ME={ email:'krystal@mo-care.com', name:'Krystal Land', shift:'day' };");
  switchTab('mywork'); await sleep(200);
  const sub=()=>[...$('fsub2').querySelectorAll('.fpill2')].map(p=>p.getAttribute('data-tab'));
  ok('Our Office is off the Operations Board strip (2026-12-19)', !sub().includes('office'), sub());
  ok('Our Office is on the SOPs row', !!document.querySelector('#fsub-sops .fpill[data-tab="office"]'));
  document.querySelector('#fsub-sops .fpill[data-tab="office"]').click(); await sleep(250);
  ok('clicking it opens Our Office', (0,eval)('activeTab')==='office' && $('tab-office').classList.contains('active'), (0,eval)('activeTab'));
  ok('the SOPs pill is lit', !!document.querySelector('#fsub-sops .fpill.active[data-tab="office"]'));
  ok('SOPs is the lit section', !!document.querySelector('.ftab.active[data-g="sops"]'), [...document.querySelectorAll('.ftab')].filter(t=>/active|on/.test(t.className)).map(t=>t.dataset.g));
  const row=()=>[...document.querySelectorAll('#fsub-today .fpill')].filter(x=>getComputedStyle(x).display!=='none').map(x=>x.dataset.tab||x.dataset.parent);
  (0,eval)("DATA.ops_settings=Object.assign(DATA.ops_settings||{}, { growth_scoreboard_live:false }); CC_ROLES=['care_coordinator'];"); switchTab('mywork'); await sleep(150);
  ok('Today row: Operations Board, Team Line, Calendar (Growth hidden while the scoreboard is off)', row().join()==='myworkgrp,teamline,calendar', row());
  (0,eval)("DATA.ops_settings.growth_scoreboard_live=true;"); switchTab('mywork'); await sleep(150);
  ok('Growth shows for a care coordinator once the scoreboard is on (2026-12-19)', row().join()==='myworkgrp,teamline,calendar,growth', row());
  ok('the Operations Board strip keeps only the work', sub().join()==='mywork,callfollowups', sub());
  document.querySelector('#fsub-today .fpill[data-tab="growth"]').click(); await sleep(250);
  ok('Growth opens and its pill is lit on the Today row', (0,eval)('activeTab')==='growth' && !!document.querySelector('#fsub-today .fpill.active[data-tab="growth"]') && !$('fsub2').classList.contains('on'));
  switchTab('teamline'); await sleep(150);
  ok('Team Line opens from its own pill', !!document.querySelector('#fsub-today .fpill.active[data-tab="teamline"]'));
  ok('no My Week pill or page', !document.querySelector('[data-tab="myweek"]') && !$('tab-myweek'));
  ok('no Inbox or Send a Message on the Operations Board (2026-12-16)', !sub().includes('inbox') && !sub().includes('comms') && !$('tab-inbox') && !$('tab-comms'), sub());
  return R;
}
"""
MIME = {'.html':'text/html', '.js':'application/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.json':'application/json', '.webmanifest':'application/json'}
def serve(route):
    url = route.request.url
    if 'supabase.co' in url: return route.abort()
    if not url.startswith('http://teamwork.local/'): return route.continue_()
    p = (ROOT / url.split('http://teamwork.local/', 1)[1].split('?')[0].split('#')[0])
    if not p.is_file(): return route.fulfill(status=404, body='')
    route.fulfill(status=200, body=p.read_bytes(), content_type=MIME.get(p.suffix, 'application/octet-stream'))
with sync_playwright() as pw:
    b = pw.chromium.launch(); cx = b.new_context(viewport={'width': 1280, 'height': 900}, timezone_id='America/Chicago')
    R = []
    for h in ['', '#myweek', '#our-office', '#inbox', '#comms']:
        pg = cx.new_page(); pg.route('**/*', serve); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        pg.goto('http://teamwork.local/index.html' + h); pg.wait_for_timeout(1500)
        pg.evaluate('s=>(0,eval)(s)', STUB)
        if not h:
            R += pg.evaluate(T)
            R.append(['PASS' if not errs else 'FAIL', 'no page errors', errs[:3]])
        else:
            pg.evaluate("()=>{ document.getElementById('appScreen').classList.add('on'); (0,eval)(\"ME={ email:'krystal@mo-care.com', name:'Krystal', shift:'day' };\"); }")
            pg.evaluate("()=>{ try{ ccOpenFromHash && ccOpenFromHash(); }catch(e){} }")
            pg.wait_for_timeout(300)
            want = {'#myweek':'mywork', '#our-office':'office', '#inbox':'mywork', '#comms':'mywork'}[h]
            got = pg.evaluate("()=>{ try{ return (0,eval)('activeTab'); }catch(e){ return ''; } }")
            R.append(['PASS' if got == want else 'FAIL', f'old link {h} opens {want}', got])
        pg.close()
    b.close()
for s_, n, d in R: print(s_, '·', n, '' if s_ == 'PASS' else d)
print(sum(r[0] == 'PASS' for r in R), '/', len(R))
sys.exit(0 if all(r[0] == 'PASS' for r in R) else 1)
