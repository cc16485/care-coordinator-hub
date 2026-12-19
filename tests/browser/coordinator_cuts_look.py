"""Simpler Hub for care coordinators (2026-12-18, her "yes, do all 11 cuts", cuts 6, 7, 8, 11). The real Hub page, offline
(files served from this folder, no server needed), made-up people only; nothing is saved or sent.
A care coordinator no longer sees the owners' tabs (Practice Schedule, Leads Reports, Marketing Materials), the
retired areas (Referral Sources, Family Circles, How-to, retired procedures) or the desk line, Staffing view, Office lists
and Today's 100 line on My Work. An owner (owner_admin) still sees all of it.  (python3 tests/browser/coordinator_cuts_look.py)"""
import sys, pathlib
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[2]
STUB = r"""
(()=>{
  const K='krystal@mo-care.com', S='samantha@mo-care.com';
  window.alert=()=>{};
  (0,eval)(`sb={ from:()=>{ const p={ select(){return p;}, eq(){return p;}, gte(){return p;}, in(){return p;}, order(){return p;}, limit(){return p;},
      single:async()=>({ data:null, error:null }), maybeSingle:async()=>({ data:null, error:null }),
      then(a){ return Promise.resolve({data:[],error:null}).then(a); } }; return p; },
    rpc:async()=>({data:null,error:null}), functions:{ invoke:async()=>({data:null,error:null}) },
    auth:{ getSession:async()=>({data:{session:{access_token:'t'}}}) } };
    CC_ROLE_BY_EMAIL={ '${S}':['owner_admin'], '${K}':['care_coordinator'] }; CC_ROLES_CHECKED=true;`);
  DATA.sop_library=[ { id:'sop_a', title:'Live procedure (fake)', status:'published', moment:'office' },
                     { id:'sop_b', title:'Retired procedure (fake)', status:'retired', moment:'office' } ];
})();
"""
T = r"""
async()=>{
  const R=[], ok=(n,c,d)=>R.push([c?'PASS':'FAIL',n,c?'':JSON.stringify(d===undefined?'':d).slice(0,400)]); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const as=e=>{ (0,eval)("ME={ email:'"+e+"', name:'x', shift:'day' }; CC_ROLES=CC_ROLE_BY_EMAIL['"+e+"']||[];"); ccApplyRoleUi(); };
  const shown=sel=>{ const el=document.querySelector(sel); return !!el && getComputedStyle(el).display!=='none'; };
  const sub2=()=>[...document.querySelectorAll('#fsub2 .fpill2')].map(x=>x.dataset.tab);
  document.getElementById('appScreen').classList.add('on'); document.getElementById('signinScreen').style.display='none';

  for(const who of ['krystal@mo-care.com','samantha@mo-care.com']){
    const own=who.startsWith('samantha'), n=own?'owner':'coordinator';
    localStorage.clear(); as(who); switchTab('mywork'); await sleep(150);  /* the page remembers each row's last tab */
    ok(n+': Practice Schedule '+(own?'shows':'hidden')+' on Client Care; nothing but the work on the Operations Board row', shown('.fpill[data-tab="practicesched"]')===own && sub2().join()==='mywork,callfollowups', sub2());
    ok(n+': desk line, Staffing view, Office lists, Today\'s 100 '+(own?'can show':'hidden'),
       ['#dkDashLine','#staffingView','#oflWrap','#t100Work'].every(s=>shown(s)===own));
    ok(n+': after-hours card and overnight handoff stay', shown('#afhPin') && shown('#ohPin'));
    ok(n+': Leads > Reports '+(own?'shows':'hidden'), shown('.fpill[data-tab="reports"]')===own);
    ok(n+': Referral Sources '+(own?'shows':'hidden'), shown('.fpill[data-tab="referrers"]')===own);
    ok(n+': Family Circles '+(own?'shows':'hidden'), shown('.fpill[data-tab="fccheck"]')===own);
    switchTab('reports'); ok(n+': a Reports link opens '+(own?'Reports':'the Leads board'), activeTab===(own?'reports':'leadsstarts'), activeTab);
    switchTab('referrers'); ok(n+': a Referral Sources link opens '+(own?'it':'Friends & Family'), activeTab===(own?'referrers':'friendsfamily'), activeTab);
    switchTab('fccheck'); ok(n+': a Family Circles link opens '+(own?'it':'Clients'), activeTab===(own?'fccheck':'clientsboard'), activeTab);
    switchTab('growth'); ok(n+': a Growth link opens Growth (the team scoreboard is for everyone, 2026-12-19)', activeTab==='growth', activeTab);
    ccParentClick('mktgrp'); ok(n+': Marketing pill opens '+(own?'Marketing Materials':'Videos & Photos'), activeTab===(own?'materials':'videos'), activeTab);
    ok(n+': Marketing Materials '+(own?'is':'is not')+' on its row', sub2().includes('materials')===own, sub2());
    ok(n+': the pill reads '+(own?'Marketing Materials':'Videos & Care Library'), document.querySelector('.fpill[data-parent="mktgrp"]').textContent.trim()===(own?'Marketing Materials':'Videos & Care Library'));
    localStorage.removeItem('cch_last_sops'); ccGroupClick('sops'); ok(n+': SOPs opens '+(own?'How-to':'Procedures'), activeTab===(own?'howto':'sops'), activeTab);
    switchTab('sops'); ok(n+': How-to '+(own?'is':'is not')+' on the How we do it row', sub2().includes('howto')===own, sub2());
    await sleep(100); const txt=document.getElementById('tab-sops').innerText;
    ok(n+': the retired procedure '+(own?'shows, marked Retired':'is hidden'), own ? (/Retired procedure \(fake\)/.test(txt) && /Retired/.test(txt)) : (!/Retired procedure/.test(txt) && /Live procedure/.test(txt)), txt.slice(0,300));
  }
  return R;
}
"""
MIME = {'.html':'text/html', '.js':'application/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.png':'image/png', '.json':'application/json', '.webmanifest':'application/json'}
def serve(route):
    url = route.request.url
    if 'supabase.co' in url: return route.abort()
    if not url.startswith('http://cuts.local/'): return route.continue_()
    p = (ROOT / url.split('http://cuts.local/', 1)[1].split('?')[0].split('#')[0])
    if not p.is_file(): return route.fulfill(status=404, body='')
    route.fulfill(status=200, body=p.read_bytes(), content_type=MIME.get(p.suffix, 'application/octet-stream'))
with sync_playwright() as pw:
    b = pw.chromium.launch(); cx = b.new_context(viewport={'width': 1280, 'height': 1000}, timezone_id='America/Chicago'); pg = cx.new_page()
    pg.route('**/*', serve)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto('http://cuts.local/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate('s=>(0,eval)(s)', STUB)
    R = pg.evaluate(T); R.append(['PASS' if not errs else 'FAIL', 'no page errors', errs[:3]]); b.close()
for s_, n, d in R: print(s_, '·', n, '' if s_ == 'PASS' else d)
print(sum(r[0] == 'PASS' for r in R), '/', len(R))
sys.exit(0 if all(r[0] == 'PASS' for r in R) else 1)
