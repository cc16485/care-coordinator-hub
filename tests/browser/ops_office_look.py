"""Our Office on the Operations Board, My Week gone (2026-12-16, her asks). Our Office is a sub-tab of the Operations
Board (myworkgrp) and no longer on the SOPs row; old #our-office and #myweek links still land somewhere.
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
  ok('Operations Board strip has Our Office', sub().includes('office'), sub());
  ok('Our Office comes after AI call reader', sub().indexOf('office')>sub().indexOf('callfollowups'), sub());
  ok('Our Office is not on the SOPs row', !document.querySelector('#fsub-sops [data-tab="office"]') && !document.querySelector('.fsubbar > .fpill[data-tab="office"]'));
  [...$('fsub2').querySelectorAll('.fpill2')].find(p=>p.getAttribute('data-tab')==='office').click(); await sleep(250);
  ok('clicking it opens Our Office', (0,eval)('activeTab')==='office' && $('tab-office').classList.contains('active'), (0,eval)('activeTab'));
  ok('the strip stays open with Our Office lit', !!$('fsub2').querySelector('.fpill2.active[data-tab="office"]'));
  ok('Today is the lit section', !!document.querySelector('.ftab.active[data-g="today"]') || !!document.querySelector('.ftab[data-g="today"].on'), [...document.querySelectorAll('.ftab')].filter(t=>/active|on/.test(t.className)).map(t=>t.dataset.g));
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
