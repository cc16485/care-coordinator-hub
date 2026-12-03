"""Cara's jobs in Recruiting (Samantha 2026-12-02: "start building for the recruit, onboarding, scheduling assistant - inside the
recruit/onboarding hub area"). The real Hub page, offline (files served from this folder), made-up people only. Checks: the Cara pill
sits in Recruit & Onboard, three job cards with Off / Practice / On (On locked), practice lists built from the rows, drafts marked
not sent, owners save one field (cara_jobs) and can never save On, non-owners cannot change anything, and NOTHING is sent
(no function call, no rpc other than the settings save stub).
(python3 tests/browser/cara_jobs_look.py; SHOTS=<dir> also saves screenshots)"""
import os, sys, pathlib
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[2]
SHOTS = os.environ.get('SHOTS')
T = r"""
async()=>{
  const R=[], ok=(n,c,d)=>R.push([c?'PASS':'FAIL',n,c?'':JSON.stringify(d===undefined?'':d).slice(0,700)]); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const H=3600e3, D=24*H, ago=ms=>new Date(Date.now()-ms).toISOString();
  const APPS=[
    { id:'a1', first_name:'Fake', last_name:'Unopened', status:'new', created_at:ago(2*D), completed_at:ago(2*D), seen_at:null },
    { id:'a2', first_name:'Fake', last_name:'Ranout', status:'new', created_at:ago(10*D), completed_at:ago(10*D), seen_at:ago(9*D), screen_grade:'qualified', nudge_3_at:ago(2*D) },
    { id:'a3', first_name:'Fake', last_name:'Booked', status:'new', created_at:ago(10*D), seen_at:ago(9*D), screen_grade:'qualified', nudge_3_at:ago(2*D) },
    { id:'a4', first_name:'Fake', last_name:'Noshow', status:'noshow', created_at:ago(8*D), noshow_at:ago(3*D) },
    { id:'a5', first_name:'Fake', last_name:'Declined', status:'declined', created_at:ago(5*D) },
    { id:'a6', first_name:'Fake', last_name:'Offerwait', status:'offer', created_at:ago(12*D), offer_sent_at:ago(5*D) },
    { id:'a7', first_name:'Fake', last_name:'Fresh', status:'new', created_at:ago(2*H), completed_at:ago(2*H) },
    { id:'a8', first_name:'Fake', last_name:'Held', status:'new', created_at:ago(3*D), msgs_held_at:ago(1*D) } ];
  const BOOK=[{ applicant_id:'a3', status:'booked' }];
  const REFS=[
    { id:1, candidate_name:'Fake Hire', ref_name:'Pat Reference', sent_at:ago(5*D), reminder_count:2, office_attempts:0 },
    { id:2, candidate_name:'Fake Hire', ref_name:'Answered Ref', sent_at:ago(5*D), responded_at:ago(1*D) },
    { id:3, candidate_name:'Fake Hire', ref_name:'Too New', sent_at:ago(1*D) } ];
  const TABLES={ job_applicants:APPS, interview_bookings:BOOK, reference_requests:REFS }, READS=[], SENDS=[];
  const DBW=[]; const chain=(t)=>{ const q={ insert:()=>{DBW.push('insert:'+t);return q;}, update:()=>{DBW.push('update:'+t);return q;}, upsert:()=>{DBW.push('upsert:'+t);return q;}, delete:()=>{DBW.push('delete:'+t);return q;}, select:()=>q, gte:()=>q, eq:()=>q, in:()=>q, order:()=>q, limit:()=>q, then:(res,rej)=>Promise.resolve({ data:TABLES[t]||[], error:null }).then(res,rej) }; return q; };
  window.__sb={ from:(t)=>{ READS.push(t); return chain(t); }, functions:{ invoke:(n)=>{ SENDS.push('fn:'+n); return Promise.resolve({data:null,error:null}); } }, rpc:(n)=>{ SENDS.push('rpc:'+n); return Promise.resolve({data:null,error:null}); }, auth:{ getSession:async()=>({data:{session:null}}) } };
  (0,eval)('sb=window.__sb');
  window.fetch=async(u)=>{ if(String(u).includes('/functions/')) SENDS.push('fetch:'+u); return new Response('{}',{status:200}); };
  const WRITES=[]; window.ccMergeSave=async(key,apply)=>{ const base=JSON.parse(JSON.stringify(DATA.ops_settings||{})); const m=JSON.parse(JSON.stringify(base)); const ch=apply(m,base); WRITES.push([key,ch,JSON.parse(JSON.stringify(m.cara_jobs||{}))]); DATA.ops_settings=m; return { changed:ch, error:null, data:m }; };
  (0,eval)('ccMergeSave=window.ccMergeSave');
  const EV=[]; window.opEvent=(v,o)=>EV.push([v,o&&o.item_id]); (0,eval)('opEvent=window.opEvent');
  (0,eval)("ME={ email:'samantha@mo-care.com', name:'Samantha Troutman' };"); CC_ROLES=['owner_admin']; CC_ROLES_CHECKED=true; CC_ROLE_BY_EMAIL['samantha@mo-care.com']=['owner_admin'];
  DATA.ops_settings={}; DATA.coordinator_staff=[{ name:'Krystal Land', email:'krystal@mo-care.com' },{ name:'Mary Evans', email:'mary@mo-care.com' }];
  DATA.coverage_cases=[{ id:'cv1', status:'open', client:'Fake Client', shift_date:'2026-12-03', shift_time:'14:00' },{ id:'cv2', status:'open', kind:'interest', client:'Not This' },{ id:'cv3', status:'filled', client:'Done Client' }];
  document.getElementById('appScreen').classList.add('on'); document.getElementById('signinScreen').style.display='none'; await sleep(300);

  const pill=document.querySelector('#fsub-interviews .fpill[data-tab="carajobs"]');
  ok('the Cara pill sits in the Recruit & Onboard bar', !!pill && /Cara/.test(pill.innerText));
  ok('Cara belongs to the interviews group', CC_GROUPS.interviews.includes('carajobs'));
  READS.length=0; SENDS.length=0;   /* from here on, only what Cara's page does */
  switchTab('carajobs'); await sleep(300);
  const P=document.getElementById('tab-carajobs'), t=()=>P.innerText;
  ok('the tab opens with the pill lit', P.classList.contains('active') && pill.classList.contains('active'));
  const cards=[...P.querySelectorAll('.cj-card')].map(c=>c.dataset.job);
  ok('three job cards: Recruiting, Onboarding, Scheduling', JSON.stringify(cards)==='["recruiting","onboarding","scheduling"]', cards);
  ok('every job starts in Practice', [...P.querySelectorAll('.cj-state')].every(s=>s.innerText==='Practice'), [...P.querySelectorAll('.cj-state')].map(s=>s.innerText));
  ok('On is locked on every card', [...P.querySelectorAll('.cj-mode[data-mode="on"]')].length===3 && [...P.querySelectorAll('.cj-mode[data-mode="on"]')].every(b=>b.disabled));
  ok('the page says Practice sends nothing', /nothing is texted or emailed/.test(t()));
  const rec=P.querySelector('.cj-card[data-job="recruiting"]').innerText;
  ok('recruiting: the unopened applicant (applied 2 days ago)', /Fake Unopened/.test(rec) && /nobody has opened it/.test(rec), rec);
  ok('recruiting: the qualified one whose reminders ran out', /Fake Ranout/.test(rec) && /reminders ran out/.test(rec), rec);
  ok('recruiting: the no-show with no new time', /Fake Noshow/.test(rec) && /no new time yet/.test(rec), rec);
  ok('recruiting leaves out booked, declined, offer, fresh, and held people', !/Fake Booked|Fake Declined|Fake Offerwait|Fake Fresh|Fake Held/.test(rec), rec);
  ok('drafts say PRACTICE DRAFT, NOT SENT', P.querySelectorAll('.cj-draft').length===2 && [...P.querySelectorAll('.cj-draft')].every(d=>/PRACTICE DRAFT, NOT SENT/.test(d.innerText)));
  ok('drafts are short (one text, under 160 letters)', [...P.querySelectorAll('.cj-draft')].every(d=>d.innerText.split('\n').pop().length<=160), [...P.querySelectorAll('.cj-draft')].map(d=>d.innerText.split('\n').pop().length));
  ok('no em dashes anywhere on the page', !/—/.test(t()));
  const onb=P.querySelector('.cj-card[data-job="onboarding"]').innerText;
  ok('onboarding: the unanswered reference with its reminders', /Pat Reference has not answered in 5 days \(2 reminders so far\)/.test(onb), onb);
  ok('onboarding: answered and too-new references stay off', !/Answered Ref|Too New/.test(onb), onb);
  ok('onboarding: the offer with no start', /Fake Offerwait/.test(onb) && /Offer sent 5 days ago/.test(onb), onb);
  const sch=P.querySelector('.cj-card[data-job="scheduling"]').innerText;
  ok('scheduling: the open shift, time in 12-hour', /Fake Client/.test(sch) && /Dec 3 at 2:00 PM/.test(sch) && !/14:00/.test(sch), sch);
  ok('scheduling: interest and filled cases stay off', !/Not This|Done Client/.test(sch), sch);
  ok('each card has its rules (On her own, Always asks first, Never)', [...P.querySelectorAll('.cj-card details')].length===3 && /On her own[\s\S]*Always asks first[\s\S]*Never/.test(P.querySelector('.cj-card details').textContent));
  ok('Never includes interviewing for Recruiting', /Interview anyone/.test(P.querySelector('.cj-card[data-job="recruiting"] details').textContent));

  /* owner: turn Onboarding off, then back to Practice; set Recruiting's seat */
  P.querySelector('.cj-mode[data-job="onboarding"][data-mode="off"]').click(); await sleep(150);
  ok('owner: Off saves cara_jobs only', WRITES.length===1 && WRITES[0][0]==='ops_settings' && JSON.stringify(WRITES[0][1])==='["cara_jobs"]' && WRITES[0][2].onboarding.mode==='off', WRITES);
  ok('owner: the change is recorded', EV.some(e=>e[0]==='config_changed' && e[1]==='cara_jobs.onboarding'), EV);
  ok('Onboarding card now says Off and lists nothing', /Cara is not watching this job/.test(P.querySelector('.cj-card[data-job="onboarding"]').innerText) && P.querySelector('.cj-card[data-job="onboarding"] .cj-state').innerText==='Off');
  P.querySelector('.cj-mode[data-job="onboarding"][data-mode="practice"]').click(); await sleep(150);
  ok('owner: back to Practice', DATA.ops_settings.cara_jobs.onboarding.mode==='practice');
  const seat=P.querySelector('.cj-seat[data-job="recruiting"]'); seat.value='Krystal Land'; seat.dispatchEvent(new Event('change')); await sleep(150);
  ok('owner: the seat saves', DATA.ops_settings.cara_jobs.recruiting.seat==='Krystal Land', DATA.ops_settings.cara_jobs);
  /* On cannot be saved, even by calling it directly or with a stored 'on' */
  const n=WRITES.length; P.querySelector('.cj-mode[data-job="scheduling"][data-mode="on"]').click(); await sleep(100);
  ok('the locked On button saves nothing', WRITES.length===n);
  DATA.ops_settings.cara_jobs.scheduling={ mode:'on' }; CJOBS.render(); await sleep(50);
  ok('a stored On still shows as Practice in this slice', P.querySelector('.cj-card[data-job="scheduling"] .cj-state').innerText==='Practice');

  /* non-owner: nothing can change */
  CC_ROLES=['coordinator']; CC_ROLE_BY_EMAIL['samantha@mo-care.com']=['coordinator']; (0,eval)("ME={ email:'mary@mo-care.com', name:'Mary Evans' };"); CC_ROLE_BY_EMAIL['mary@mo-care.com']=['coordinator'];
  CJOBS.render(); await sleep(50);
  ok('non-owner: every switch and seat is disabled', [...P.querySelectorAll('.cj-mode,.cj-seat')].every(b=>b.disabled), [...P.querySelectorAll('.cj-mode,.cj-seat')].map(b=>b.disabled));

  ok('it read the three tables', ['job_applicants','interview_bookings','reference_requests'].every(x=>READS.includes(x)), READS);
  ok('it wrote nothing to the database (only the settings save)', DBW.length===0, DBW);
  /* the Hub's own background read of the owner inbox is not Cara's */
  const mine=SENDS.filter(x=>!/owner-inbox/.test(x));
  ok('NOTHING was sent: no function call, no rpc, no function fetch', mine.length===0, SENDS);
  return R;
}
"""
MIME = {'.html':'text/html', '.js':'application/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.png':'image/png', '.json':'application/json', '.webmanifest':'application/json'}
def serve(route):
    url = route.request.url
    if 'supabase.co' in url: return route.abort()
    if not url.startswith('http://carajobs.local/'): return route.continue_()
    p = (ROOT / url.split('http://carajobs.local/', 1)[1].split('?')[0].split('#')[0])
    if not p.is_file(): return route.fulfill(status=404, body='')
    route.fulfill(status=200, body=p.read_bytes(), content_type=MIME.get(p.suffix, 'application/octet-stream'))
with sync_playwright() as pw:
    b = pw.chromium.launch(); cx = b.new_context(viewport={'width': 1280, 'height': 900}, timezone_id='America/Chicago'); pg = cx.new_page()
    pg.route('**/*', serve)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    if SHOTS: os.makedirs(SHOTS, exist_ok=True)
    pg.goto('http://carajobs.local/index.html?proof=carajobs'); pg.wait_for_timeout(1500)
    R = pg.evaluate(T)
    if SHOTS:
        pg.evaluate("()=>{ CC_ROLES=['owner_admin']; CC_ROLE_BY_EMAIL['mary@mo-care.com']=['owner_admin']; DATA.ops_settings.cara_jobs.scheduling={mode:'practice'}; CJOBS.render(); }"); pg.wait_for_timeout(200)
        pg.locator('#tab-carajobs').screenshot(path=os.path.join(SHOTS, 'cara_jobs.png'))
    pg.set_viewport_size({'width': 390, 'height': 844}); pg.wait_for_timeout(200)
    over = pg.evaluate("()=>document.getElementById('tab-carajobs').scrollWidth > document.documentElement.clientWidth + 2")
    R.append(['PASS' if not over else 'FAIL', 'phone width: no sideways scroll', over])
    if SHOTS: pg.screenshot(path=os.path.join(SHOTS, 'cara_jobs_phone.png'), full_page=False)
    R.append(['PASS' if not errs else 'FAIL', 'no page errors', errs[:3]]); b.close()
for s_, n, d in R: print(s_, '·', n, '' if s_ == 'PASS' else d)
print(sum(r[0] == 'PASS' for r in R), '/', len(R))
sys.exit(0 if all(r[0] == 'PASS' for r in R) else 1)
