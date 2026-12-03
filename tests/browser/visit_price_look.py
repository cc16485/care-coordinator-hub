"""Couple care and Early Support Visits on Schedule and level (2026-10-30, Samantha: "1.5x if its for a couple who both need
personal care"; 2026-12-03 her new rule: every visit is at least 4 hours, at least once a week, at the care level's rate with
no extra for any weekly schedule; no visits under 4 hours any more; less often than weekly is Early Support Visits, a 4-hour
visit at the rate plus $5 an hour and a one-time $99 assessment and setup).
Proves: one client shows the plain rate; a couple who both need hands-on care shows 1.5 x the rate; one 4-hour visit a week is
the plain rate; a day under 4 hours is not priced, it says every visit is at least 4 hours; every other week is the rate plus
$5 and the $99 setup; the agreement card carries the couple and Early Support Visits rates; owners change 1.5, $5 and $99 in
Settings. (python3 tests/browser/visit_price_look.py)"""
import os, sys, json, pathlib, threading, http.server, functools
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[2]
SHOTS = os.environ.get('SHOTS')
PLACES = {'generated': '2026-10-15', 'items': [
    {'id': 'o1', 'name': 'Northview Center (fake)', 'category': 'senior-center', 'town': 'Springfield', 'what': 'Lunch, cards and bingo.', 'access': 'Ramp at the front.', 'cost': 'Free', 'minutes': 10},
    {'id': 'o2', 'name': 'Nixa Park Trail (fake)', 'category': 'park-garden', 'town': 'Nixa', 'what': 'A short paved loop with benches.', 'access': 'Flat and paved.', 'cost': 'Free', 'minutes': 20},
    {'id': 'o3', 'name': 'Springfield Garden (fake)', 'category': 'park-garden', 'town': 'Springfield', 'what': 'A slow walk through the garden.', 'access': 'Paved paths.', 'cost': '$5', 'minutes': 12}]}
STUB = r"""
(()=>{
  const W=window; W.__log={ persists:[], merges:[], calls:[] };
  (0,eval)(`sb={ from:()=>{ const p={ select(){return p;}, eq(){return p;}, gte(){return p;}, in(){return p;}, order(){return p;}, limit(){return p;}, is(){return p;},
      single:async()=>({ data:null, error:null }), maybeSingle:async()=>({ data:null, error:null }),
      then(a){ return Promise.resolve({data:[],error:null}).then(a); } }; return p; },
    storage:{ from:()=>({ upload:async()=>({ error:null }) }) }, rpc:async()=>({data:null,error:null}), functions:{ invoke:async()=>({data:null,error:null}) },
    auth:{ getSession:async()=>({data:{session:{access_token:'t'}}}) } };
    ME={ email:'samantha@mo-care.com', name:'Samantha' }; CC_ROLES=['owner_admin']; CC_ROLES_CHECKED=true; CC_ROLE_BY_EMAIL['samantha@mo-care.com']=['owner_admin'];
    persist=async(k,v)=>{ window.__log.persists.push([k, JSON.parse(JSON.stringify(v))]); };
    tkMerge=async(fn,label)=>{ const m=JSON.parse(JSON.stringify(DATA.ops_settings||{})); const said=fn(m); DATA.ops_settings=m; window.__log.merges.push([label,said]); return {}; };
    callAction=async(n,b)=>{ window.__log.calls.push([n,b]); return { status:200, data:{ ok:true, agreements:window.__agList||[] } }; };
    ckFind=async()=>({ clients:[], note:'' });
    ccvCall=async(b)=>{ window.__log.calls.push(['client-convert',b]); return window.__ccv(b); };
    ccConfirm=async()=>true; ccToast=(m)=>{ window.__log.toast=m; };`);
  DATA.ops_settings={ visit_rates:{ wellness:30, personal:32, advanced:34 } };
  DATA.care_assessments=[]; DATA.care_plans=[];
  DATA.leads=[{ id:'lead_betty', first_name:'Karen', last_name:'Price (fake)', relationship:'Daughter', phone:'(417) 555-0172',
    client_first_name:'Betty', client_last_name:'Harlow (fake)', client_address:'1418 E Cherry St', client_city:'Springfield', client_state:'MO', client_zip:'65802',
    client_phone:'(417) 555-0148', funding_source:'private', status:'Contacted' }];
  DATA.client_profiles=[];
})();
"""
T = r"""
async()=>{
  const R=[], ok=(n,c,d)=>R.push([c?'PASS':'FAIL',n,c?'':JSON.stringify(d===undefined?'':d).slice(0,900)]); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const q=s=>document.querySelector('#hvRoot '+s);
  const type=async(path,val)=>{ const el=q('[data-hv="'+path+'"]'); el.value=val; el.dispatchEvent(new Event('input',{bubbles:true})); };
  const tap=(path,v)=>q('[data-hvp="'+path+'"][data-v="'+v+'"]').click();
  await HV.open({ leadId:'lead_betty' }); await sleep(200);
  const a=DATA.care_assessments[0], v=a.visit, price=()=>document.getElementById('hvPrice').innerText.replace(/\s+/g,' ');
  q('[data-hvs="8"]').click(); await sleep(60);
  ok('before a level: asks to pick one', /Pick a care level/.test(price()));
  q('[data-hva="level"][data-v="personal"]').click(); await sleep(40);
  ok('one client: the plain rate', /Hourly rate \$32 an hour/.test(price()) && !/Couple/.test(price()), price());
  ok('the couple question and the agreement\'s rule are on the screen', /Who is getting care\?/.test(q('.hv-sec[data-sec="8"]').innerText) && /1.5 × the rate/.test(q('.hv-sec[data-sec="8"]').innerText) && /sharing only household help pays the regular rate/.test(q('.hv-sec[data-sec="8"]').innerText));
  tap('visit.couple','both'); await sleep(40);
  ok('a couple who both need hands-on care: 1.5 × $32 = $48 an hour', v.couple==='both' && /Couple care rate \(1.5 × \$32\) \$48 an hour/.test(price()), price());
  tap('visit.couple','no'); await sleep(40);
  await type('visit.week.mon.from','09:00'); await type('visit.week.mon.to','13:00'); await sleep(40);
  ok('one 4-hour visit a week: the plain rate, no extra', /Hourly rate \$32 an hour/.test(price()) && !/\+\$5/.test(price()) && !/setup/.test(price()) && !/Under 8/.test(price()), price());
  const wk1=document.getElementById('hvWeekSum').innerText;
  ok('the week line: 4 hours a week is regular rates', /4 hours a week/.test(wk1) && /Regular rates: every visit 4 hours or more, at least once a week/.test(wk1) && !/Under 8/.test(wk1), wk1);
  await type('visit.week.wed.from','09:00'); await type('visit.week.wed.to','12:00'); await sleep(40);
  ok('a 3-hour Wednesday is not priced: every visit is at least 4 hours', /Hourly rate \$32 an hour/.test(price()) && !/\$37/.test(price()) && /Every visit is at least 4 hours\. Wed is shorter: make it 4 hours or more/.test(price()), price());
  const wk=document.getElementById('hvWeekSum').innerText;
  ok('the week line says every visit is at least 4 hours, no short-visit price', /Every visit is at least 4 hours: Wed is shorter/.test(wk) && !/office's OK/.test(wk) && !/more an hour/.test(wk), wk);
  ok('the How often question and the new rule are on the screen', /How often\?/.test(q('.hv-sec[data-sec="8"]').innerText) && /Every visit is at least 4 hours, at least once a week/.test(q('.hv-sec[data-sec="8"]').innerText) && !/8 or more hours/.test(q('.hv-sec[data-sec="8"]').innerText));
  await type('visit.week.wed.from',''); await type('visit.week.wed.to',''); tap('visit.often','biweekly'); await sleep(40);
  ok('every other week: Early Support Visits, the rate plus $5 ($37), and the one-time $99 setup', v.often==='biweekly' && /Early Support Visits, every other week: \+\$5 an hour \$37 an hour/.test(price()) && /One-time assessment and setup \(Early Support Visits\) \$99, billed with the first visit/.test(price()), price());
  const wk3=document.getElementById('hvWeekSum').innerText;
  ok('the week line says Early Support Visits', /4 hours, every other week/.test(wk3) && /Early Support Visits: \$5 more an hour, and a one-time \$99 assessment and setup/.test(wk3) && !/one 4-hour visit; for more/.test(wk3), wk3);
  await type('visit.week.fri.from','09:00'); await type('visit.week.fri.to','13:00'); await sleep(40);
  ok('two visits every other week: says Early Support Visits are one 4-hour visit', /Early Support Visits are one 4-hour visit; for more, pick Every week/.test(document.getElementById('hvWeekSum').innerText), document.getElementById('hvWeekSum').innerText);
  await type('visit.week.fri.from',''); await type('visit.week.fri.to',''); await sleep(40);
  q('[data-hvs="10"]').click(); await sleep(60);
  const ag0=document.getElementById('hvAgree').innerText.replace(/\s+/g,' ');
  ok('the agreement card carries the plus $5 and the setup', /Early Support Visits, every other week \$37 an hour \(\$5 more an hour\)/.test(ag0) && /One-time assessment and setup \$99, billed with the first visit/.test(ag0) && /every other week/.test(ag0), ag0);
  q('[data-hvs="8"]').click(); await sleep(60);
  tap('visit.often','weekly'); await type('visit.week.wed.from','09:00'); await type('visit.week.wed.to','12:00'); await type('visit.week.fri.from','09:00'); await type('visit.week.fri.to','13:00'); await sleep(40);
  ok('back to every week: the plain rate again', /Hourly rate \$32 an hour/.test(price()) && !/Early Support/.test(price()) && !/setup/.test(price()), price());
  tap('visit.couple','both'); await sleep(40);
  q('[data-hvs="10"]').click(); await sleep(60);
  const ag=document.getElementById('hvAgree').innerText.replace(/\s+/g,' ');
  ok('the agreement card carries the couple rate and says a visit under 4 hours is not offered', /Couple care rate \$48 an hour \(1.5 × the rate\)/.test(ag) && /Visits under 4 hours \(Wed\) Not offered/.test(ag) && !/Short visits/.test(ag) && !/Under 8/.test(ag), ag);
  ok('the care plan facts say it is a couple', HV.factsFor(a).some(f=>f.path==='visit.couple' && f.value==='Yes'));
  await HV.close(); await sleep(50);
  HV.settingsFill();
  ok('Settings: no short-visit box and no hours-a-week box', !document.getElementById('hvSet_short') && !document.getElementById('hvSet_week') && /Early Support Visits \(\$ more an hour\)/.test(document.getElementById('hvSet').innerText));
  document.getElementById('hvSet_couple').value='1.6'; document.getElementById('hvSet_few').value='7'; document.getElementById('hvSet_setup').value='120'; await HV.settingsSave(); await sleep(20);
  ok('Settings: owners change the Early Support Visits amount and the setup fee', DATA.ops_settings.visit_extras.few_fee===7 && DATA.ops_settings.visit_extras.setup_fee===120 && !('short_fee' in DATA.ops_settings.visit_extras), DATA.ops_settings.visit_extras);
  ok('Settings: owners change the couple rate', DATA.ops_settings.visit_extras.couple_x===1.6, DATA.ops_settings.visit_extras);
  await HV.open({ leadId:'lead_betty' }); await sleep(150); q('[data-hvs="8"]').click(); await sleep(60);
  ok('and the visit uses them: 1.6 × $32 = $51.20, with no short-day price', /\$51.20 an hour/.test(price()) && !/\$57.20/.test(price()), price());
  tap('visit.often','monthly'); await sleep(40);
  ok('once a month with the new amounts: $51.20 + $7 = $58.20 and $120 setup', /Early Support Visits, once a month: \+\$7 an hour \$58.20 an hour/.test(price()) && /\$120, billed with the first visit/.test(price()), price());
  const txt=document.getElementById('hvRoot').innerText;
  ok('no em dashes on the screens', !/—/.test(txt));
  return R;
}
"""
MIME = {'.html':'text/html', '.js':'application/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.png':'image/png', '.json':'application/json', '.webmanifest':'application/json', '.webp':'image/webp', '.jpg':'image/jpeg'}
def serve(route):
    url = route.request.url
    if url.startswith('https://mo-care.com/assets/outings.json'):
        return route.fulfill(status=200, body=json.dumps(PLACES), content_type='application/json', headers={'access-control-allow-origin': '*'})
    if 'supabase.co' in url: return route.abort()
    if not url.startswith('http://hv.local/'): return route.continue_()
    p = (ROOT / url.split('http://hv.local/', 1)[1].split('?')[0].split('#')[0])
    if not p.is_file(): return route.fulfill(status=404, body='')
    route.fulfill(status=200, body=p.read_bytes(), content_type=MIME.get(p.suffix, 'application/octet-stream'))
def overflow(pg):
    return pg.evaluate("()=>{ const r=document.getElementById('hvRoot'); if(!r) return 'no visit'; const w=r.clientWidth; return [...r.querySelectorAll('*')].filter(e=>{ const b=e.getBoundingClientRect(); return b.width>0 && b.right>w+1 && !e.closest('.hv-rail'); }).slice(0,4).map(e=>e.className+' '+Math.round(e.getBoundingClientRect().right)); }")


with sync_playwright() as pw:
    b = pw.chromium.launch(); cx = b.new_context(viewport={'width': 1180, 'height': 820}, timezone_id='America/Chicago', has_touch=True); pg = cx.new_page()
    pg.route('**/*', serve)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto('http://hv.local/index.html?proof=hv'); pg.wait_for_timeout(1500)
    pg.evaluate('s=>(0,eval)(s)', STUB)
    R = pg.evaluate(T)
    for wd, ht in [(820, 1180), (390, 844)]:
        pg.set_viewport_size({'width': wd, 'height': ht}); pg.wait_for_timeout(150)
        o = overflow(pg); R.append(['PASS' if not o else 'FAIL', f'{wd} wide, Schedule and level: nothing runs off the side', o])
    R.append(['PASS' if not errs else 'FAIL', 'no page errors', errs[:3]])
    b.close()
for s_, n, d in R: print(s_, '·', n, '' if s_ == 'PASS' else d)
print(sum(r[0] == 'PASS' for r in R), '/', len(R))
sys.exit(0 if all(r[0] == 'PASS' for r in R) else 1)
