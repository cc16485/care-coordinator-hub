"""Hub cleanup 2026-12-11 (her "Yes, start", simplify the Hub). The real Hub page, offline, with the Team Work test's
made-up people. Checks: the removed tabs have no pill; every old link lands on its new page; the Scheduling section is
gone from the top row; Care Library sits under Marketing Materials; Client Goals draws inside Owner Overview; the
"How this page works" box shows on the busy pages, links to How-to, and stays closed once closed; no page errors.
(python3 tests/browser/hub_cleanup_1211_look.py; SHOTS=<dir>)"""
import os, sys, pathlib, re
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[2]
SHOTS = os.environ.get('SHOTS')
src = (ROOT / 'tests/browser/team_work_look.py').read_text()
STUB = re.search(r'STUB = r"""(.*?)"""', src, re.S).group(1)
EXTRA = r"""
(()=>{
  DATA.ops_settings={ team_work_live:true };
  DATA.sop_library=[
    { id:'sop_fall_test', title:'A fall, injury or hospital stay', moment:'wrong', status:'published', steps:['Made-up step'], state:'MO' },
    { id:'sop_draft_test', title:'A draft nobody should see yet', moment:'wrong', status:'draft', steps:['x'] },
    { id:'sop_first_call', title:'First call with a new lead', moment:'lead', status:'published', steps:['Made-up step'] } ];
  window.__alerts=[]; window.alert=m=>window.__alerts.push(String(m)); window.confirm=()=>true;
})();
"""
T = r"""
async()=>{
  const R=[], ok=(n,c,d)=>R.push([c?'PASS':'FAIL',n,c?'':JSON.stringify(d===undefined?'':d).slice(0,600)]); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const $=id=>document.getElementById(id), act=()=>(0,eval)('activeTab');
  const as=(e,n)=>(0,eval)("ME={ email:'"+e+"', name:'"+n+"', shift:'day' };");
  document.getElementById('appScreen').classList.add('on'); document.getElementById('signinScreen').style.display='none';
  try{ Object.keys(localStorage).filter(k=>k.startsWith('cch_tabhelp_')).forEach(k=>localStorage.removeItem(k)); }catch(e){}
  as('krystal@mo-care.com','Krystal Land');
  const gone=['teammeetings','cgcompliance','trainhub','teambuilder','campaigns'];
  const pills=gone.filter(t=>document.querySelector('.fpill[data-tab="'+t+'"]'));
  ok('the removed tabs have no pill', !pills.length, pills);
  ok('the Scheduling section is gone from the top row', !document.querySelector('.ftab[data-g="scheduling"]'));
  const want={ campaigns:'referrers', emailresults:'referrers', cgcompliance:'cgdir', trainhub:'cgdir', teambuilder:'mywork', coverage:'mywork', openshifts:'mywork', hourswatch:'mywork',
    schedguide:'howto', teammeetings:'mywork', meetings:'mywork', standup:'mywork', myinterviews:'calendar', playbook:'sops' };  /* 2026-12-16: Calendar is back; My interviews is inside it */
  const wrong=[];
  for(const [from,to] of Object.entries(want)){ try{ switchTab(from); }catch(e){} await sleep(60); if(act()!==to) wrong.push(from+'->'+act()); }
  ok('every old link lands on its new page', !wrong.length, wrong);
  ok('the Scripts page is gone from the page', !$('tab-playbook'));
  ok('Family Circles stays on Client Care (her word 12-11)', !!document.querySelector('.fpill[data-tab="fccheck"]'));
  switchTab('fccheck'); await sleep(80); ok('Family Circles opens', act()==='fccheck', act());
  switchTab('materials'); await sleep(120);
  const mk=[...document.querySelectorAll('#fsub2 .fpill2')].map(p=>p.textContent.trim());
  ok('Care Library sits under Marketing Materials', mk.includes('Care Library') && mk.includes('Videos & Photos'), mk);
  switchTab('carelibrary'); await sleep(120);
  ok('Care Library still opens (the care packet links to it)', act()==='carelibrary', act());
  ok('Client Goals draws inside Owner Overview', !!$('tab-owneroverview').querySelector('#cgoWrap') && !$('tab-clientgoals'));
  for(const t of ['mywork','clientsboard','cgdir','soc']){  /* Inbox + Send a Message removed 2026-12-16 */
    switchTab(t); await sleep(150);
    const box=$('tab-'+t).querySelector(':scope > .ht-tabhelp');
    ok('"How this page works" shows on '+t, !!box && box.open && /How-to/.test(box.textContent) && !/—/.test(box.textContent), box && box.textContent.slice(0,120));
  }
  switchTab('mywork'); await sleep(120);
  const b=$('tab-mywork').querySelector('.ht-tabhelp'); b.open=false; b.dispatchEvent(new Event('toggle')); await sleep(50);
  ok('closing it is remembered', localStorage.getItem('cch_tabhelp_mywork')==='closed');
  switchTab('cgdir'); await sleep(100); switchTab('mywork'); await sleep(120);
  ok('only one box per page', $('tab-mywork').querySelectorAll('.ht-tabhelp').length===1);
  $('tab-clientsboard').querySelector('.ht-tabhelp a').click(); await sleep(150);
  ok('its link opens the matching How-to tab', act()==='howto' && HT.view()==='clients', [act(), HT.view()]);
  ok('How-to has no links to removed tabs', !/teambuilder|schedguide|trainhub|teammeetings|carematch/.test($('htWrap').innerHTML));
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
    b = pw.chromium.launch(); cx = b.new_context(viewport={'width': 1280, 'height': 900}, timezone_id='America/Chicago'); pg = cx.new_page()
    pg.clock.install(time='2026-11-17T11:00:00-06:00'); pg.clock.resume()
    pg.route('**/*', serve)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto('http://teamwork.local/index.html?proof=howto'); pg.wait_for_timeout(1500)
    pg.evaluate('s=>(0,eval)(s)', STUB); pg.evaluate('s=>(0,eval)(s)', EXTRA)
    R = pg.evaluate(T); R.append(['PASS' if not errs else 'FAIL', 'no page errors', errs[:3]])
    if SHOTS:
        os.makedirs(SHOTS, exist_ok=True)
        pg.evaluate("()=>{ try{ localStorage.removeItem('cch_tabhelp_mywork'); }catch(e){} const b=document.querySelector('#tab-mywork .ht-tabhelp'); if(b) b.remove(); switchTab('mywork'); }"); pg.wait_for_timeout(300)
        pg.screenshot(path=os.path.join(SHOTS, '1-mywork.png'))
        pg.evaluate("()=>{ switchTab('cgdir'); }"); pg.wait_for_timeout(300)
        pg.screenshot(path=os.path.join(SHOTS, '2-caregivers.png'))
        pg.evaluate("()=>{ switchTab('howto'); HT.show('scheduling'); document.querySelectorAll('#htCards details').forEach(d=>d.open=true); }"); pg.wait_for_timeout(300)
        pg.screenshot(path=os.path.join(SHOTS, '3-howto-scheduling.png'), full_page=True)
        pg.evaluate("()=>{ HT.show('reports'); document.querySelectorAll('#htCards details').forEach(d=>d.open=true); }"); pg.wait_for_timeout(300)
        pg.screenshot(path=os.path.join(SHOTS, '4-howto-reports.png'), full_page=True)
    b.close()
for s_, n, d in R: print(s_, '·', n, '' if s_ == 'PASS' else d)
print(sum(r[0] == 'PASS' for r in R), '/', len(R))
sys.exit(0 if all(r[0] == 'PASS' for r in R) else 1)
