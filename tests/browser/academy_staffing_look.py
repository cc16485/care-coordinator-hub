"""Coordinator Academy: the Staffing Coordinator plan (Samantha 2026-12-02: "start building the instructions on how to be the
staffing coordinator - for when we hire for that position"; she picked an Academy track). The real Hub page, offline, made-up
people only. Checks: an owner starts a plan with "Training for: Staffing Coordinator"; that person sees the staffing plan
(Day 1 9:00 AM to 1:00 PM, then 8:00 AM to 1:00 PM), staffing lessons, staffing practice calls and staffing skills; a tick
saves to their own row; the trainer sees them labeled Staffing Coordinator and signs a staffing skill; a care coordinator
still sees the care plan; trainers can preview either plan; every block links to a real lesson, drill or call; no em dash;
times 12-hour; nothing sent. (python3 tests/browser/academy_staffing_look.py; SHOTS=<dir>)"""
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
  const SR=ACAD.ROLES&&ACAD.ROLES.staffing;
  ok('two roles: Care Coordinator and Staffing Coordinator', !!ACAD.ROLES && ACAD.ROLES.care.name==='Care Coordinator' && SR && SR.name==='Staffing Coordinator');
  ok('the care plan is unchanged (21 days, 39 skills, 13 calls)', ACAD.ROLES.care.DAYS.length===21 && ACAD.ROLES.care.SKILLS.length===39 && ACAD.ROLES.care.CALLS.length===13, [ACAD.ROLES.care.DAYS.length, ACAD.ROLES.care.SKILLS.length, ACAD.ROLES.care.CALLS.length]);
  ok('the staffing plan: 4 weeks, 20 days', SR.WEEKS.length===4 && SR.DAYS.length===20);
  const les=new Set(), trk=new Set(SR.TRACKS.map(t=>t.id)), cal=new Set(SR.CALLS.map(c=>c.id)); SR.TRACKS.forEach(t=>t.lessons.forEach(l=>les.add(l.id)));
  const bad=[]; SR.DAYS.forEach((d,i)=>d.blocks.forEach(b=>{ if(b.lesson&&!les.has(b.lesson)) bad.push(i+':'+b.lesson); if(b.track&&!trk.has(b.track)) bad.push(i+':'+b.track); if(b.call&&!cal.has(b.call)) bad.push(i+':'+b.call); }));
  ok('every staffing block links to a real lesson, drill or call', !bad.length, bad);
  ok('every staffing skill is signed off on some day', SR.SKILLS.every((_,i)=>SR.DAYS.some(d=>d.skills.includes(i))));
  ok('every staffing block time is 12-hour', SR.DAYS.every(d=>d.blocks.every(b=>!b.at || /^\d{1,2}:\d\d( AM| PM)? to \d{1,2}:\d\d (AM|PM)$/.test(b.at))), SR.DAYS.flatMap(d=>d.blocks.map(b=>b.at)).filter(a=>a&&!/^\d{1,2}:\d\d( AM| PM)? to \d{1,2}:\d\d (AM|PM)$/.test(a)));
  const S=JSON.stringify(SR.TRACKS.filter(t=>t.id.startsWith('sc-')))+JSON.stringify(SR.DAYS)+JSON.stringify(SR.CALLS.filter(c=>c.id.startsWith('s-')));
  ok('staffing words follow her rules: 21 or older, interview, background checks, no she for applicants', /21 or older/.test(S) && /background checks/.test(S) && !/\bshe\b/i.test(JSON.stringify(SR.TRACKS.filter(t=>t.id.startsWith('sc-')))), (S.match(/.{30}\bshe\b.{30}/i)||[''])[0]);

  /* Samantha starts a Staffing Coordinator */
  as('samantha@mo-care.com','Samantha Troutman'); await open();
  ACADEMY.nav('trainer'); await sleep(150);
  ok('the start form asks what they are training for', !!$('ac-new-role') && [...$('ac-new-role').options].map(o=>o.textContent).join('|')==='Care Coordinator|Staffing Coordinator|Lead Caregiver');
  $('ac-new-name').value='Sam Staff'; $('ac-new-email').value='staff@mo-care.com'; $('ac-new-start').value='2027-01-04'; $('ac-new-trainer').value='krystal@mo-care.com'; $('ac-new-role').value='staffing';
  L.writes.length=0; [...document.querySelectorAll('#ac-v-trainer button')].find(b=>b.textContent==='Start their plan').click(); await sleep(400);
  const row=DATA.call_coaching.find(x=>x.id==='academy:staff@mo-care.com');
  ok('one row saved with role staffing, first day and trainer', L.writes.join()==='call_coaching:academy:staff@mo-care.com' && row && row.role==='staffing' && row.state.startDate==='2027-01-04' && row.trainer==='krystal@mo-care.com', [L.writes,row]);
  ok('Trainer view labels them Staffing Coordinator with 36 skills', /Sam Staff/.test($('ac-v-trainer').textContent) && /Staffing Coordinator · First day/.test($('ac-v-trainer').textContent) && /0\/36/.test($('ac-v-trainer').textContent), $('ac-v-trainer').textContent.slice(0,600));
  ACADEMY.nav('plan'); await sleep(150);
  ok('a trainer can preview each plan', !!$('ac-roles') && $('ac-roles').querySelectorAll('button').length===3);
  $('ac-roles').querySelector('[data-role="staffing"]').click(); await sleep(150);
  ok('the preview shows the staffing plan', /Staffing Coordinator onboarding/.test($('ac-kick').textContent) && /The Staffing Coordinator job|What a Staffing Coordinator owns|Staffing Coordinator owns/.test(txt()), $('ac-kick').textContent);
  $('ac-roles').querySelector('[data-role="care"]').click(); await sleep(150);
  ok('...and back to the care plan', /Care Coordinator onboarding/.test($('ac-kick').textContent) && /9:00 AM to 1:00 PM/.test(txt()), [$('ac-kick').textContent, ($('ac-v-plan').textContent.match(/.{80}5:00 PM.{20}/)||['none'])[0], $('ac-v-plan').textContent.slice(0,300)]);

  /* Sam, the new Staffing Coordinator */
  as('staff@mo-care.com','Sam Staff'); await open();
  ok('Sam sees the Staffing Coordinator plan', /Staffing Coordinator onboarding/.test($('ac-kick').textContent) && /Day 1 · Mon, Jan 4/.test(txt()) && /9:00 AM to 1:00 PM Central/.test(txt()), [$('ac-kick').textContent]);
  ok('the hours are labeled an example, on the plan and on every day', /times in this plan are an example/.test(txt()) && /This job is remote, and interviews are by video/.test(txt()) && [...document.querySelectorAll('#ac-v-plan .hours')].every(x=>/\(example hours\)/.test(x.textContent)), [...document.querySelectorAll('#ac-v-plan .hours')].map(x=>x.textContent));
  ok('...and the care plan hours are not labeled', !ACAD.ROLES.care.hoursNote);
  ok('no trainer-only role switch for the trainee', !$('ac-roles') && $('ac-trainertab').hidden===true);
  L.writes.length=0; document.querySelector('#ac-v-plan .blk input').click(); await sleep(1200);
  const sr=DATA.call_coaching.find(x=>x.id==='academy:staff@mo-care.com');
  ok('a tick saves to Sam\'s own row and keeps the role', L.writes.join()==='call_coaching:academy:staff@mo-care.com' && sr.state.blocks.d0b0===true && sr.role==='staffing', [L.writes, sr&&sr.role]);
  ACADEMY.nav('lessons'); await sleep(150);
  const topics=[...document.querySelectorAll('#ac-v-lessons .trk b')].map(b=>b.textContent);
  ok('staffing lessons are in the topic list, family sales topics are not', topics.includes('Interviews') && topics.includes('Background checks and references') && topics.includes('Staffing the schedule') && !topics.includes('New family calls') && !topics.includes('Referral marketing'), topics);
  ACADEMY.nav('lessons-sc-sched--sc-sched-rules'); await sleep(150);
  ok('the scheduling rules lesson opens with the overlap and family-first rules', /overlapping time/.test(($('ac-L-sc-sched-rules')||{}).textContent||'') && /ask the family first/i.test(($('ac-L-sc-sched-rules')||{}).textContent||''));
  ACADEMY.nav('calls'); await sleep(150);
  const calls=[...document.querySelectorAll('#ac-v-calls .callcard h3')].map(x=>x.textContent);
  ok('staffing practice calls, plus the shared call-off and fall calls', calls.includes('Applicant asks about pay first') && calls.includes('6:10 AM call-off') && calls.includes('Caregiver reports a fall') && !calls.includes('Price shopper wants a few hours'), calls);
  ACADEMY.nav('calls-s-applicant'); await sleep(150);
  $('ac-callin').value='Hi Jordan, this is Sam at Caring Companions.'; [...document.querySelectorAll('#ac-v-calls button')].find(b=>b.textContent==='Say it').click(); await sleep(250);
  ok('the practice caller is told it is a new staffing coordinator', /new staffing coordinator/.test((window.__ai.slice(-1)[0]||{}).prompt||''));
  ACADEMY.nav('skills'); await sleep(150);
  ok('Sam\'s skills are the 36 staffing skills', /0 of 36 signed off/.test($('ac-v-skills').textContent) && /Runs a video interview/.test($('ac-v-skills').textContent));
  ACADEMY.nav('quick'); await sleep(150);
  ok('the quick card is the staffing one', /OIG, FCSR and Case\.net \(FCSR results include the EDL\)/.test($('ac-v-quick').textContent) && !/Wellness \/ Personal/.test($('ac-v-quick').textContent));

  /* Krystal signs Sam off on a staffing skill */
  as('krystal@mo-care.com','Krystal Land'); await open();
  ACADEMY.nav('trainer'); await sleep(150);
  L.writes.length=0;
  const boxes=[...document.querySelectorAll('#ac-v-trainer input[id^="ac-ts-staff@mo-care.com-"]')];
  ok('Krystal sees Sam\'s 36 staffing skills', boxes.length===36 && /Runs OIG, FCSR and Case\.net/.test($('ac-v-trainer').textContent), boxes.length);
  boxes[20].click(); await sleep(300);
  const sg=DATA.call_coaching.find(x=>x.id==='academysign:staff@mo-care.com');
  ok('signing off saves academysign:staff with who signed', L.writes.join()==='call_coaching:academysign:staff@mo-care.com' && sg && sg.skills[20] && sg.skills[20].by==='krystal@mo-care.com', [L.writes, sg]);

  /* Mary, a care coordinator with no role on her plan, still gets the care plan */
  as('mary@mo-care.com','Mary Test'); await open();
  ok('a care coordinator still sees the care plan', /Care Coordinator onboarding/.test($('ac-kick').textContent) && /9:00 AM to 1:00 PM Central/.test(txt()), $('ac-kick').textContent);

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
        pg.evaluate("()=>{ (0,eval)(\"ME={ email:'staff@mo-care.com', name:'Sam Staff', shift:'day' };\"); switchTab('mywork'); switchTab('cctraining'); setTimeout(()=>ACADEMY.nav('plan'),300); }"); pg.wait_for_timeout(900)
        pg.evaluate("()=>document.getElementById('acad').scrollIntoView()"); pg.wait_for_timeout(200)
        pg.screenshot(path=os.path.join(SHOTS, 'staff-1-plan.png'), full_page=False)
        pg.evaluate("()=>{ ACADEMY.nav('lessons-sc-onboard--sc-first-shift'); }"); pg.wait_for_timeout(400)
        pg.evaluate("()=>document.getElementById('ac-L-sc-first-shift').scrollIntoView()"); pg.wait_for_timeout(200)
        pg.screenshot(path=os.path.join(SHOTS, 'staff-2-lesson.png'), full_page=False)
        pg.evaluate("()=>{ (0,eval)(\"ME={ email:'samantha@mo-care.com', name:'Samantha Troutman', shift:'day' };\"); switchTab('mywork'); switchTab('cctraining'); setTimeout(()=>ACADEMY.nav('trainer'),300); }"); pg.wait_for_timeout(900)
        pg.evaluate("()=>document.getElementById('acad').scrollIntoView()"); pg.wait_for_timeout(200)
        pg.screenshot(path=os.path.join(SHOTS, 'staff-3-trainer.png'), full_page=False)
    b.close()
for s_, n, d in R: print(s_, '·', n, '' if s_ == 'PASS' else d)
print(sum(r[0] == 'PASS' for r in R), '/', len(R))
sys.exit(0 if all(r[0] == 'PASS' for r in R) else 1)
