"""Coordinator Academy: the Lead Caregiver plan (Samantha 2026-12-18: "can we make a training plan like the care coordinator
one", then "Build it"). The real Hub page, offline, made-up people only. Checks: an owner starts a plan with "Training for: Lead
Caregiver"; that person sees the 10-day Wednesday/Friday plan, lead lessons, lead practice calls and lead skills; a tick saves to
their own row; Krystal signs a lead skill; the other two plans are unchanged; every block links to a real lesson, drill or call;
her rules (first shifts, no marketing, write-ups Samantha's, no em dash, no "And" openers, 12-hour times); nothing sent.
(python3 tests/browser/academy_lead_look.py; SHOTS=<dir>)"""
import os, sys, pathlib, re
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[2]
SHOTS = os.environ.get('SHOTS')
src = (ROOT / 'tests/browser/team_work_look.py').read_text()
STUB = re.search(r'STUB = r"""(.*?)"""', src, re.S).group(1)
EXTRA = r"""
(()=>{
  DATA.ops_settings={ team_work_live:true };
  CC_ROLE_BY_EMAIL['mary@mo-care.com']=['care_coordinator'];
  DATA.call_coaching=[{ id:'person:someone@mo-care.com', kind:'person', email:'someone@mo-care.com' }];
  DATA.sop_library=[
    { id:'sop_fall', title:'A fall, injury or hospital trip', moment:'wrong', status:'published', when:'A caregiver tells us the client fell.', steps:['Made-up fall step one','Made-up fall step two'], done_when:'Made-up done when', escalate_if:'Made-up tell-them-if' },
    { id:'sop_guide', title:'Medicare GUIDE: screening, assessment and respite', status:'published', when:'A family may fit GUIDE.', steps:['Made-up GUIDE step'] },
    { id:'sop_privacy', title:'Privacy and what we share', status:'draft', when:'x', steps:['A draft step nobody should see'] } ];
  window.__ai=[];
  const inv=sb.functions.invoke;
  sb.functions.invoke=async(n,o)=>{
    if(n!=='academy-coach') return inv(n,o);
    window.__ai.push(o.body);
    if(o.body.json) return { data:{ ok:true, data:{ checks:[{check:'Why now',met:true,evidence:'What made today the day?',tip:''},{check:'Two times',met:false,evidence:'',tip:'Offer two times.'}], strength:'You listened.', tip:'Offer two times.', sayThis:'Would Tuesday at 10:00 AM or Wednesday at 2:00 PM work?', safety:'' } }, error:null };
    return { data:{ ok:true, text:'Made-up caller reply.' }, error:null };
  };
  window.confirm=()=>true;
})();
"""
T = r"""
async()=>{
  const R=[], ok=(n,c,d)=>R.push([c?'PASS':'FAIL',n,c?'':JSON.stringify(d===undefined?'':d).slice(0,600)]); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const L=window.__log, $=id=>document.getElementById(id);
  const as=(e,n)=>(0,eval)("ME={ email:'"+e+"', name:'"+n+"', shift:'day' };");
  const open=async()=>{ switchTab('mywork'); await sleep(80); switchTab('cctraining'); await sleep(350); };
  document.getElementById('appScreen').classList.add('on'); document.getElementById('signinScreen').style.display='none';
  try{ localStorage.removeItem('cc-academy-v1'); }catch(e){}
  const txt=()=>($('acad')||{}).textContent||'';
  const LR=ACAD.ROLES&&ACAD.ROLES.lead;
  ok('three roles: Care Coordinator, Staffing Coordinator, Lead Caregiver', !!LR && LR.name==='Lead Caregiver' && ACAD.ROLES.staffing && ACAD.ROLES.care);
  ok('the care plan is unchanged (21 days, 39 skills, 13 calls)', ACAD.ROLES.care.DAYS.length===21 && ACAD.ROLES.care.SKILLS.length===39 && ACAD.ROLES.care.CALLS.length===13);
  ok('the staffing plan is unchanged (20 days, 36 skills)', ACAD.ROLES.staffing.DAYS.length===20 && ACAD.ROLES.staffing.SKILLS.length===36);
  ok('the lead plan: 5 weeks, 10 days, 27 skills, 7 calls', LR.WEEKS.length===5 && LR.DAYS.length===10 && LR.SKILLS.length===27 && LR.CALLS.length===7, [LR.WEEKS.length, LR.DAYS.length, LR.SKILLS.length, LR.CALLS.length]);
  ok('Wednesdays 9:30 AM to 1:30 PM, Fridays 9:30 AM to 4:30 PM', LR.DAYS.every((d,i)=>d.hours===(i%2?'9:30 AM to 4:30 PM':'9:30 AM to 1:30 PM')));
  const les=new Set(), trk=new Set(LR.TRACKS.map(t=>t.id)), cal=new Set(LR.CALLS.map(c=>c.id)); LR.TRACKS.forEach(t=>t.lessons.forEach(l=>les.add(l.id)));
  const bad=[]; LR.DAYS.forEach((d,i)=>d.blocks.forEach(b=>{ if(b.lesson&&!les.has(b.lesson)) bad.push(i+':'+b.lesson); if(b.track&&!trk.has(b.track)) bad.push(i+':'+b.track); if(b.call&&!cal.has(b.call)) bad.push(i+':'+b.call); }));
  ok('every lead block links to a real lesson, drill or call', !bad.length, bad);
  ok('every lead skill is signed off on some day', LR.SKILLS.every((_,i)=>LR.DAYS.some(d=>d.skills.includes(i))));
  ok('every lead block time is 12-hour', LR.DAYS.every(d=>d.blocks.every(b=>!b.at || /^\d{1,2}:\d\d( AM| PM)? to \d{1,2}:\d\d (AM|PM)$/.test(b.at))), LR.DAYS.flatMap(d=>d.blocks.map(b=>b.at)).filter(a=>a&&!/^\d{1,2}:\d\d( AM| PM)? to \d{1,2}:\d\d (AM|PM)$/.test(a)));
  ok('Krystal never teaches after 1:00 PM', LR.DAYS.every(d=>d.blocks.every(b=>b.who!=='Krystal' || !/(^|to )(1:[0-5]\d|[2-5]:\d\d) PM$/.test(b.at.split(' to ')[0]+' PM'.slice(0,0)) || /AM/.test(b.at.split(' to ')[0]) || /^(9|10|11|12):/.test(b.at))), LR.DAYS.flatMap(d=>d.blocks.filter(b=>b.who==='Krystal').map(b=>b.at)));
  const S=JSON.stringify(LR.TRACKS.filter(t=>t.id.startsWith('lc-')))+JSON.stringify(LR.DAYS)+JSON.stringify(LR.CALLS.filter(c=>c.id.startsWith('l-')))+JSON.stringify(LR.QUICK);
  ok('the first-shift rule: new hires and new clients in person, the scheduler briefs the rest', /first shift ever/.test(S) && /15 minutes early/.test(S) && /new client's first visit/.test(S) && /whoever schedules it/.test(S));
  ok('no marketing for her, and write-ups stay Samantha\'s', /They're Mary's/.test(S) && /Write-ups are Samantha's/.test(S));
  ok('no sentence starts with And', !/(^|[.!?]\s|")And\s/.test(S), (S.match(/.{30}[.!?]\sAnd\s.{20}/)||[''])[0]);

  /* Samantha starts Brittany as a Lead Caregiver */
  as('samantha@mo-care.com','Samantha Troutman'); await open();
  ACADEMY.nav('trainer'); await sleep(150);
  ok('the start form offers Lead Caregiver', [...$('ac-new-role').options].map(o=>o.textContent).includes('Lead Caregiver'));
  $('ac-new-name').value='Lee Lead'; $('ac-new-email').value='lead@mo-care.com'; $('ac-new-start').value='2027-01-06'; $('ac-new-trainer').value='krystal@mo-care.com'; $('ac-new-role').value='lead';
  L.writes.length=0; [...document.querySelectorAll('#ac-v-trainer button')].find(b=>b.textContent==='Start their plan').click(); await sleep(400);
  const row=DATA.call_coaching.find(x=>x.id==='academy:lead@mo-care.com');
  ok('one row saved with role lead, first day and trainer', L.writes.join()==='call_coaching:academy:lead@mo-care.com' && row && row.role==='lead' && row.state.startDate==='2027-01-06' && row.trainer==='krystal@mo-care.com', [L.writes,row]);
  ok('Trainer view labels them Lead Caregiver with 27 skills', /Lee Lead/.test($('ac-v-trainer').textContent) && /Lead Caregiver · First day/.test($('ac-v-trainer').textContent) && /0\/27/.test($('ac-v-trainer').textContent), $('ac-v-trainer').textContent.slice(0,600));

  /* Lee, the new Lead Caregiver */
  as('lead@mo-care.com','Lee Lead'); await open();
  ok('Lee sees the Lead Caregiver plan, Day 1 Wed Jan 6, 9:30 AM to 1:30 PM', /Lead Caregiver onboarding/.test($('ac-kick').textContent) && /Day 1 · Wed, Jan 6/.test(txt()) && /9:30 AM to 1:30 PM Central/.test(txt()), [$('ac-kick').textContent, (txt().match(/Day 1.{40}/)||[''])[0]]);
  ok('the labels say 5 weeks for the lead plan', /The 5-week plan/.test($('ac-v-plan').textContent) && /5-week plan/.test((document.querySelector('#acad a[data-v="plan"]')||{}).textContent||'') && /^Five weeks, hour by hour/.test(($('ac-sub')||{}).textContent||''), [(document.querySelector('#acad a[data-v="plan"]')||{}).textContent, ($('ac-sub')||{}).textContent]);
  ok('the title is Caring Companions Academy and the pill says Team Training', /Caring Companions Academy/.test(($('acad').querySelector('h1')||{}).textContent||'') && (0,eval)('CC_SUBTABS.howgrp.map(k=>k.l).join("|")').includes('Team Training'));
  ok('the lead plan links the 3 AxisCare courses (app, scheduling, client) plus the intro', (function(){ const L=(0,eval)('ACAD.ROLES.lead.DAYS').flatMap(d=>d.blocks).flatMap(b=>b.courses||[]); return ['intro','app','sched','client'].every(k=>L.includes(k)) && L.length===4; })());
  ok('five week buttons', document.querySelectorAll('#ac-v-plan .weeks:not(#ac-roles) button').length===5, document.querySelectorAll('#ac-v-plan .weeks button').length);
  ok('no role switch for the trainee', !$('ac-roles') && $('ac-trainertab').hidden===true);
  L.writes.length=0; document.querySelector('#ac-v-plan .blk input').click(); await sleep(1200);
  const sr=DATA.call_coaching.find(x=>x.id==='academy:lead@mo-care.com');
  ok('a tick saves to Lee\'s own row and keeps the role', L.writes.join()==='call_coaching:academy:lead@mo-care.com' && sr.state.blocks.d0b0===true && sr.role==='lead', [L.writes, sr&&sr.role]);
  ACADEMY.nav('lessons'); await sleep(150);
  const topics=[...document.querySelectorAll('#ac-v-lessons .trk b')].map(b=>b.textContent);
  ok('lead topics in, family sales and referral marketing out', topics.includes('First shifts and first visits') && topics.includes('Home checks') && topics.includes('Covering a call-in') && !topics.includes('New family calls') && !topics.includes('Referral marketing') && !topics.includes('How families pay'), topics);
  ACADEMY.nav('lessons-lc-first--lc-which'); await sleep(150);
  ok('the first-shift lesson opens', /whoever schedules it/.test(($('ac-L-lc-which')||{}).textContent||''));
  ACADEMY.nav('lessons-lc-cover--drills'); await sleep(150);
  ok('the call-in scenario drill shows', /10:05 AM/.test($('ac-v-lessons').textContent));
  ACADEMY.nav('calls'); await sleep(150);
  const calls=[...document.querySelectorAll('#ac-v-calls .callcard h3')].map(x=>x.textContent);
  ok('lead practice calls plus the shared call-off and fall calls', calls.includes('Nervous new hire the night before') && calls.includes('Client doesn\'t want you looking around') && calls.includes('6:10 AM call-off') && calls.includes('Caregiver reports a fall') && !calls.includes('Price shopper wants a few hours'), calls);
  ACADEMY.nav('calls-l-newhire'); await sleep(150);
  $('ac-callin').value='Hi Jordan, this is Lee.'; [...document.querySelectorAll('#ac-v-calls button')].find(b=>b.textContent==='Say it').click(); await sleep(250);
  ok('the practice caller is told it is a new lead caregiver', /new lead caregiver/.test((window.__ai.slice(-1)[0]||{}).prompt||''));
  ACADEMY.nav('skills'); await sleep(150);
  ok('Lee\'s skills are the 27 lead skills', /0 of 27 signed off/.test($('ac-v-skills').textContent) && /Does a home check with the checklist/.test($('ac-v-skills').textContent));
  ACADEMY.nav('quick'); await sleep(150);
  ok('the quick card is the lead one', /Lead Caregiver Visit form/.test($('ac-v-quick').textContent) && /Never lift/.test($('ac-v-quick').textContent));

  /* Krystal signs a lead skill */
  as('krystal@mo-care.com','Krystal Land'); await open();
  ACADEMY.nav('trainer'); await sleep(150);
  L.writes.length=0;
  const boxes=[...document.querySelectorAll('#ac-v-trainer input[id^="ac-ts-lead@mo-care.com-"]')];
  ok('Krystal sees Lee\'s 27 skills', boxes.length===27, boxes.length);
  boxes[18].click(); await sleep(300);
  const sg=DATA.call_coaching.find(x=>x.id==='academysign:lead@mo-care.com');
  ok('signing off saves academysign:lead with who signed', L.writes.join()==='call_coaching:academysign:lead@mo-care.com' && sg && sg.skills[18] && sg.skills[18].by==='krystal@mo-care.com', [L.writes, sg]);
  ACADEMY.nav('plan'); await sleep(150);
  $('ac-roles').querySelector('[data-role="lead"]').click(); await sleep(150);
  ok('a trainer can preview the lead plan', /Lead Caregiver onboarding/.test($('ac-kick').textContent) && /Ten office days over five weeks/.test(txt()));

  /* Mary still gets the care plan */
  as('mary@mo-care.com','Mary Test'); await open();
  ok('a care coordinator still sees the care plan, labeled 4 weeks', /Care Coordinator onboarding/.test($('ac-kick').textContent) && /The 4-week plan/.test($('ac-v-plan').textContent) && /^Four weeks/.test(($('ac-sub')||{}).textContent||''), [$('ac-kick').textContent, ($('ac-sub')||{}).textContent]);

  ok('no em or en dash anywhere', !/[—–]/.test(txt()) && !/[—–]/.test(S));
  ok('nothing was texted, emailed or called', !(L.fn||[]).some(f=>/sms|text|email|send|call/i.test(String(f))), L.fn);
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
    pg.clock.install(time='2026-12-16T12:30:00-06:00'); pg.clock.resume()
    pg.route('**/*', serve)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto('http://teamwork.local/index.html?proof=academy'); pg.wait_for_timeout(1500)
    pg.evaluate('s=>(0,eval)(s)', STUB); pg.evaluate('s=>(0,eval)(s)', EXTRA)
    R = pg.evaluate(T); R.append(['PASS' if not errs else 'FAIL', 'no page errors', errs[:3]])
    if SHOTS:
        os.makedirs(SHOTS, exist_ok=True); pg.wait_for_timeout(1500)
        pg.evaluate("()=>{ (0,eval)(\"ME={ email:'lead@mo-care.com', name:'Lee Lead', shift:'day' };\"); switchTab('mywork'); switchTab('cctraining'); setTimeout(()=>ACADEMY.nav('plan'),300); }"); pg.wait_for_timeout(900)
        pg.evaluate("()=>document.getElementById('acad').scrollIntoView()"); pg.wait_for_timeout(200)
        pg.screenshot(path=os.path.join(SHOTS, 'lead-1-plan.png'), full_page=False)
        pg.evaluate("()=>{ ACADEMY.nav('lessons-lc-first--lc-which'); }"); pg.wait_for_timeout(400)
        pg.evaluate("()=>document.getElementById('ac-L-lc-which').scrollIntoView()"); pg.wait_for_timeout(200)
        pg.screenshot(path=os.path.join(SHOTS, 'lead-2-lesson.png'), full_page=False)
    b.close()
for s_, n, d in R: print(s_, '·', n, '' if s_ == 'PASS' else d)
print(sum(r[0] == 'PASS' for r in R), '/', len(R))
sys.exit(0 if all(r[0] == 'PASS' for r in R) else 1)
