"""Coordinator Academy in the Hub (2026-12-02, her ask: "can you put this in the hub where the coordinator training is now").
The real Hub page, offline, with the Team Work test's made-up people plus a made-up new coordinator (Mary Test).
Checks: the Coordinator Training pill opens the Academy; the plan starts Wed Dec 16, 10:00 AM to 2:00 PM; a tick saves to
call_coaching academy:<email>; lessons show only PUBLISHED procedures, live; Hub page buttons go to real pages; a practice
call and the coach go through academy-coach only; lessons show the AxisCare screenshots, diagrams and short videos
(2026-12-03) from academy-media/ with alt text and captions, open full size, and fit a phone; an owner starts a plan; only the trainer or an owner signs off, never
the trainee; an owner's own ticks are not saved; the Hub's address bar is never changed; no em dash; nothing is sent.
(python3 tests/browser/coordinator_academy_look.py; SHOTS=<dir>)"""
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
  document.getElementById('appScreen').classList.add('on'); document.getElementById('signinScreen').style.display='none';
  try{ localStorage.removeItem('cc-academy-v1'); }catch(e){}
  const txt=()=>($('acad')||{}).textContent||'';
  const hash0=location.hash;

  /* Mary, a new coordinator with no plan yet */
  as('mary@mo-care.com','Mary Test');
  switchTab('howto'); await sleep(150);
  const row=()=>[...document.querySelectorAll('#fsub2 .fpill2')].map(p=>p.textContent.trim());
  /* 2026-12-11: How-to, Procedures and Coordinator Training are one row under How we do it */
  ok('the Coordinator Training pill is on the How we do it row, after Procedures', row().indexOf('Coordinator Training')===row().indexOf('Procedures')+1 && row()[0]==='How-to', row());
  document.querySelector('#fsub2 [data-tab="cctraining"]').click(); await sleep(400);
  ok('the pill opens the Academy inside the Coordinator Training page', (0,eval)('activeTab')==='cctraining' && !!document.querySelector('#tab-cctraining #acad .mast') && /Coordinator Academy/.test(txt()));
  ok('six tabs for a trainee, Trainer view hidden', [...document.querySelectorAll('#ac-tabs a')].filter(a=>!a.hidden).map(a=>a.textContent).join('|')==='4-week plan|Lessons and drills|Practice calls|Ask the coach|Skills|Quick card');
  ok('the plan starts Wed, Dec 16, and every day is 9:00 AM to 1:00 PM', /Day 1 · Wed, Dec 16/.test(txt()) && /9:00 AM to 1:00 PM Central/.test(txt()) && !/5:00 PM Central/.test(txt()) && !/10:00 AM to 2:00 PM/.test(txt()), [...document.querySelectorAll('#ac-v-plan .dnum')].map(x=>x.textContent).slice(0,3).concat([...document.querySelectorAll('#ac-v-plan .hours')].map(x=>x.textContent).slice(0,2)));
  ok('the Academy\'s colors and fonts are used', getComputedStyle(document.querySelector('#acad .mast')).backgroundColor==='rgb(13, 54, 95)' && /Bricolage/.test(getComputedStyle(document.querySelector('#acad .mast h1')).fontFamily));
  ok('the Hub\'s own colors are untouched', getComputedStyle(document.documentElement).getPropertyValue('--teal').trim()==='#0F7A73' && getComputedStyle(document.querySelector('#acad')).getPropertyValue('--teal').trim()==='#1F7A8C');

  L.writes.length=0;
  const cb=document.querySelector('#ac-v-plan .blk input'); cb.click(); await sleep(1200);
  const mine=DATA.call_coaching.find(x=>x.id==='academy:mary@mo-care.com');
  ok('a tick saves one row: call_coaching academy:mary', L.writes.join()==='call_coaching:academy:mary@mo-care.com' && mine && mine.kind==='academy' && mine.state.blocks.d0b0===true && mine.name==='Mary Test', [L.writes, mine]);
  ok('the Hub address bar did not change', location.hash===hash0, location.hash);

  /* 2026-12-17 (her word: "let her type the date at the top, not assume its every day") */
  { const nums=()=>[...document.querySelectorAll('#ac-v-plan .dnum')].map(x=>x.textContent);
    ok('only Day 1 has a date; no other day is guessed', nums()[0]==='Day 1 · Wed, Dec 16' && nums()[1]==='Day 2' && nums()[2]==='Day 3', nums().slice(0,4));
    ok('every day has its own date box; the First day and Office closed boxes are gone', document.querySelectorAll('#ac-v-plan .day .ddate').length===document.querySelectorAll('#ac-v-plan .day').length && $('ac-date-0').value==='2026-12-16' && $('ac-date-1').value==='' && !$('ac-start') && !$('ac-skip') && /Type the date on each day/.test($('ac-datenote').textContent));
    const d2=$('ac-date-1'); d2.value='2026-12-21'; d2.dispatchEvent(new Event('change',{bubbles:true})); await sleep(1200);
    const row=DATA.call_coaching.find(x=>x.id==='academy:mary@mo-care.com');
    ok('typing a date on Day 2 shows it and saves it, even with days off in between', nums()[1]==='Day 2 · Mon, Dec 21' && $('ac-date-1').value==='2026-12-21' && row.state.dates && row.state.dates[1]==='2026-12-21' && row.state.startDate==='2026-12-16', [nums()[1], row.state.dates, row.state.startDate]);
    const d1=$('ac-date-0'); d1.value='2026-12-18'; d1.dispatchEvent(new Event('change',{bubbles:true})); await sleep(1200);
    const row2=DATA.call_coaching.find(x=>x.id==='academy:mary@mo-care.com');
    ok('changing Day 1 moves the first day too, and nothing else', nums()[0]==='Day 1 · Fri, Dec 18' && row2.state.startDate==='2026-12-18' && nums()[1]==='Day 2 · Mon, Dec 21' && nums()[2]==='Day 3', [nums().slice(0,3), row2.state.startDate]);
    const d2b=$('ac-date-1'); d2b.value=''; d2b.dispatchEvent(new Event('change',{bubbles:true})); await sleep(1200);
    ok('clearing a date takes it off', nums()[1]==='Day 2' && !(DATA.call_coaching.find(x=>x.id==='academy:mary@mo-care.com').state.dates||{})[1]);
    const d1b=$('ac-date-0'); d1b.value='2026-12-16'; d1b.dispatchEvent(new Event('change',{bubbles:true})); await sleep(1200); }

  /* lessons: live published procedures, Hub buttons */
  ACADEMY.nav('lessons'); await sleep(150);
  { const tb=[...document.querySelectorAll('#acad .tracklist .trk')]; tb[2].click(); await sleep(200);
    ok('clicking a topic in the Lessons list opens that topic', document.querySelector('#ac-v-lessons h2').textContent===tb[2].querySelector('b').textContent, document.querySelector('#ac-v-lessons h2').textContent); }
  ACADEMY.nav('lessons-pay--pay-guide'); await sleep(200);
  const les=$('ac-L-pay-guide');
  ok('How families pay: Medicare GUIDE lesson is open', les && les.open && /traditional Medicare/.test(les.textContent));
  ok('...with our published GUIDE procedure, read live', /Our written procedure/.test(les.textContent) && /Made-up GUIDE step/.test(les.textContent));
  ok('...and Hub buttons for the program and the GUIDE page', /In the Hub:/.test(les.textContent) && /Medicare GUIDE/.test(les.textContent) && /The GUIDE page and screener/.test(les.textContent));
  ok('a lesson never says the respite number (the GUIDE page holds it)', !/\b(19|20) (four-hour )?(respite )?visits/.test(txt()));
  ACADEMY.nav('lessons-who--who-privacy'); await sleep(150);
  ok('a draft procedure is never shown', !/A draft step nobody should see/.test(txt()) && !/Privacy and what we share/.test($('ac-L-who-privacy').textContent));
  ACADEMY.nav('lessons-team--team-hiring'); await sleep(150);
  const chip=[...$('ac-L-team-hiring').querySelectorAll('.hubl .chip')].find(b=>b.textContent==='Applicants');
  chip.click(); await sleep(250);
  ok('a Hub button opens that Hub page', (0,eval)('activeTab')==='applicants');
  switchTab('cctraining'); await sleep(250);
  ACADEMY.nav('lessons-safety--safety-fall'); await sleep(150);
  [...$('ac-L-safety-fall').querySelectorAll('button')].find(b=>b.textContent==='Open it in SOPs').click(); await sleep(450);
  ok('Open it in SOPs opens the procedure', (0,eval)('activeTab')==='sops' && /Made-up fall step one/.test(($('sop-viewer-body')||{}).innerText||''));

  /* every Hub link in every lesson goes to a real page */
  const bad=[]; ACAD.TRACKS.forEach(t=>t.lessons.forEach(l=>(l.hub||[]).forEach(x=>{ if(x[1]==='tab'&&!$('tab-'+x[2])) bad.push(x[2]); if(x[1]==='program'&&!['all','private','early','guide','va','ltc'].includes(x[2])) bad.push(x[2]); })));
  ok('every Hub button goes to a real page', !bad.length, bad);

  /* a practice call and the coach go only through academy-coach */
  switchTab('cctraining'); await sleep(250);
  ACADEMY.nav('calls-c-guide'); await sleep(150);
  $('ac-callin').value='Hi, this is Mary at Caring Companions. What made today the day you called?';
  [...document.querySelectorAll('#ac-v-calls button')].find(b=>b.textContent==='Say it').click(); await sleep(250);
  ok('the made-up caller answers through academy-coach', /Made-up caller reply/.test($('ac-v-calls').textContent) && window.__ai.length===1 && !window.__ai[0].json && /Mark Ellis/.test(window.__ai[0].prompt));
  $('ac-callin').value='Would Tuesday at 10:00 AM work?'; [...document.querySelectorAll('#ac-v-calls button')].find(b=>b.textContent==='Say it').click(); await sleep(250);
  [...document.querySelectorAll('#ac-v-calls button')].find(b=>/Hang up/.test(b.textContent)).click(); await sleep(300);
  ok('hanging up gives the coaching, with her words quoted, no grade', /1 of 2 checks/.test($('ac-v-calls').textContent) && /What made today the day\?/.test($('ac-v-calls').textContent) && window.__ai.slice(-1)[0].json===true);
  ok('no "Hear the caller" voice in the Hub (text only, her rule)', !/Hear the caller/.test(Array.from(document.querySelectorAll('#ac-v-calls label')).filter(l=>!l.hidden).map(l=>l.textContent).join('')));

  /* Mary cannot sign herself off */
  ok('the trainee has no Trainer view', $('ac-trainertab').hidden===true);

  /* Samantha (owner): starts a plan, her own ticks are not saved */
  as('samantha@mo-care.com','Samantha Troutman');
  switchTab('mywork'); await sleep(80); switchTab('cctraining'); await sleep(300);
  ok('an owner sees Trainer view', $('ac-trainertab').hidden===false);
  ACADEMY.nav('trainer'); await sleep(150);
  ok('...with Mary on it, never ranked', /Mary Test/.test($('ac-v-trainer').textContent));
  $('ac-new-name').value='Pat Test'; $('ac-new-email').value='pat@mo-care.com'; $('ac-new-start').value='2027-01-04'; $('ac-new-trainer').value='krystal@mo-care.com';
  L.writes.length=0; [...document.querySelectorAll('#ac-v-trainer button')].find(b=>b.textContent==='Start their plan').click(); await sleep(400);
  const pat=DATA.call_coaching.find(x=>x.id==='academy:pat@mo-care.com');
  ok('an owner starts a plan: one row with the first day and trainer', L.writes.join()==='call_coaching:academy:pat@mo-care.com' && pat.state.startDate==='2027-01-04' && pat.trainer==='krystal@mo-care.com', [L.writes, pat]);
  ACADEMY.nav('plan'); await sleep(150); L.writes.length=0;
  document.querySelector('#ac-v-plan .blk input').click(); await sleep(1200);
  ok('an owner\'s own ticks are not saved', !L.writes.length, L.writes);

  /* Krystal, Pat's trainer: signs Pat off; can see Mary only if she is Mary's trainer (she isn't) */
  as('krystal@mo-care.com','Krystal Land');
  switchTab('mywork'); await sleep(80); switchTab('cctraining'); await sleep(300);
  ACADEMY.nav('trainer'); await sleep(150);
  ok('the trainer sees the person she trains, not others', /Pat Test/.test($('ac-v-trainer').textContent) && !/Mary Test/.test($('ac-v-trainer').textContent));
  L.writes.length=0;
  const sk=document.querySelector('#ac-v-trainer input[id^="ac-ts-pat@mo-care.com-"]'); sk.click(); await sleep(300);
  const sg=DATA.call_coaching.find(x=>x.id==='academysign:pat@mo-care.com');
  ok('signing off saves academysign:pat with who signed', L.writes.join()==='call_coaching:academysign:pat@mo-care.com' && sg && Object.values(sg.skills)[0].by==='krystal@mo-care.com', [L.writes, sg]);

  /* Pat sees the sign-off */
  as('pat@mo-care.com','Pat Test');
  switchTab('mywork'); await sleep(80); switchTab('cctraining'); await sleep(300);
  ACADEMY.nav('skills'); await sleep(150);
  ok('the trainee sees it signed off, and their own first day', /1 of 39 signed off/.test($('ac-v-skills').textContent));
  ACADEMY.nav('plan'); await sleep(150);
  ok('...and their own first day (Mon, Jan 4)', /Day 1 · Mon, Jan 4/.test(txt()));


  /* pictures, diagrams and videos (2026-12-03, her ask: "add screen shots, visuals, videos") */
  const MED=ACAD.MEDIA||{}, all=[]; Object.keys(MED).forEach(k=>MED[k].forEach(m=>(m.items||[m]).forEach(x=>all.push([k,x]))));
  ok('lessons carry pictures, diagrams and videos', Object.keys(MED).length>=12 && all.some(x=>x[1].kind==='video') && all.some(x=>x[1].kind==='diagram') && all.some(x=>x[1].kind==='img'), Object.keys(MED).length);
  const ids=new Set(); [ACAD].concat(Object.values(ACAD.ROLES||{})).forEach(r=>(r.TRACKS||[]).forEach(t=>t.lessons.forEach(l=>ids.add(l.id))));
  ok('every picture belongs to a real lesson', Object.keys(MED).every(k=>ids.has(k)), Object.keys(MED).filter(k=>!ids.has(k)));
  ok('every picture and video has alt text and a caption', all.every(([k,m])=>m.alt && m.alt.length>10 && m.cap && m.cap.length>10), all.filter(([k,m])=>!(m.alt&&m.cap)).map(x=>x[0]));
  const words=all.map(([k,m])=>[m.alt,m.cap,m.title].join(' ')).join(' ');
  ok('captions: no em dash, no sentence starting with And, no AI wording', !/[—–]/.test(words) && !/(^|[.!?]\s+)And\b/.test(words) && !/\bAI\b|Claude/.test(words.replace(/AxisCare Intelligence/g,'')));
  const files=[...new Set(all.flatMap(([k,m])=>[m.src,m.poster].filter(Boolean)))];
  const miss=[]; for(const f of files){ const r=await fetch('academy-media/'+f); if(!r.ok) miss.push(f); }
  ok('every file is in the Hub repo (academy-media/), none hot-linked', !miss.length && files.every(f=>/^[a-z0-9-]+\.(webp|svg|mp4)$/.test(f)), miss);
  ACADEMY.nav('lessons-team--team-leaving'); await sleep(250);
  const lv=$('ac-L-team-leaving'), vid=lv.querySelector('video');
  ok('Someone leaving shows the video, the flow and the five form steps (Separation, write-up, Termination letter)', vid && vid.getAttribute('preload')==='none' && /academy-media\/video-separation-poster\.webp$/.test(vid.getAttribute('poster')) && /academy-media\/video-separation\.mp4$/.test(vid.querySelector('source').getAttribute('src')) && !!lv.querySelector('.amedia.diagram img[src$="flow-leaving.svg"]') && lv.querySelectorAll('.msteps figure').length===5 && !!lv.querySelector('img[src$="v-writeup.webp"]') && !!lv.querySelector('img[src$="v-letter.webp"]'), lv.querySelectorAll('figure').length);
  ok('...every picture has alt text and a caption on the page', [...lv.querySelectorAll('figure')].every(f=>f.querySelector('figcaption') && [...f.querySelectorAll('img')].every(i=>i.alt.length>10)));
  const im=lv.querySelector('.msteps img'); im.loading='eager'; await im.decode().catch(()=>{}); 
  ok('...and the pictures really load', im.naturalWidth>300, im.naturalWidth);
  ok('...pictures load lazily, the video only when played', [...lv.querySelectorAll('img')].every(i=>i.loading==='lazy'||i===im) && vid.readyState===0);
  lv.querySelector('.mzoom').click(); await sleep(150);
  const lb=document.querySelector('#acad .lightbox');
  ok('clicking a picture opens it full size', lb && lb.querySelector('img') && /academy-media\//.test(lb.querySelector('img').src));
  document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'})); await sleep(80);
  ok('...and Escape closes it', !document.querySelector('#acad .lightbox'));
  ACADEMY.nav('lessons-axis--axis-verify'); await sleep(200);
  ok('the videos are narrated by Samantha and say so', all.filter(([k,m])=>m.kind==='video').every(([k,m])=>/narrated by Samantha/.test(m.alt) && /Samantha walks you through/.test(m.cap)));
  ok('Visit Verification shows its video and the marked screenshot', !!$('ac-L-axis-verify').querySelector('video source[src$="video-verify.mp4"]') && !!$('ac-L-axis-verify').querySelector('img[src$="ax-verify.webp"]'));
  ok('the write-up lesson names the real AxisCare forms (Write-up, not Corrective Action Notice)', /New Form > Write-up: Coaching or verbal warning/.test(JSON.stringify(ACAD.TRACKS)) && !/New Form > Corrective Action Notice/.test(JSON.stringify(ACAD.TRACKS)));

  /* full screen (2026-12-03, her ask "make it more full screen for coordinator training") */
  const fs=$('ac-fs'), root=$('acad');
  ok('a Full screen button is in the Hub', fs && !fs.hidden && /Full screen/.test(fs.textContent));
  fs.click(); await sleep(200);
  const rr=root.getBoundingClientRect();
  ok('Full screen fills the whole window, above the Hub menus', root.classList.contains('acad-full') && getComputedStyle(root).position==='fixed' && rr.left===0 && rr.top===0 && Math.round(rr.width)===innerWidth && Math.round(rr.height)===innerHeight && document.body.classList.contains('acad-full-on') && /Exit full screen/.test(fs.textContent), [rr.left,rr.top,rr.width,rr.height]);
  ACADEMY.nav('skills'); await sleep(150);
  ok('...tabs still work in full screen', !$('ac-v-skills').hidden && root.classList.contains('acad-full'));
  document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'})); await sleep(150);
  ok('Escape goes back to the normal Hub view', !root.classList.contains('acad-full') && !document.body.classList.contains('acad-full-on') && /Full screen/.test(fs.textContent));
  ok('no em or en dash anywhere in the Academy', !/[—–]/.test(txt()));
  ok('nothing was texted, emailed or called', !(L.fn||[]).some(f=>/sms|text|email|send|call/i.test(String(f))), L.fn);
  ok('the address bar never changed', location.hash===hash0, location.hash);
  /* 2026-12-17: training is 9 AM to 1 PM. Every day's blocks run back to back from 9:00 AM and end at 1:00 PM. */
  { const P=(window.CoordinatorAcademy&&CoordinatorAcademy._roles&&CoordinatorAcademy._roles.care)||null;
    const days=[...document.querySelectorAll('#ac-v-plan .day, #ac-v-plan .daycard, #ac-v-plan [id^="ac-day-"]')];
    const ats=[...document.querySelectorAll('#ac-v-plan *')].filter(e=>e.children.length===0 && /^\d{1,2}:\d\d( [AP]M)? to \d{1,2}:\d\d [AP]M$/.test(e.textContent.trim())).map(e=>e.textContent.trim());
    const min=(t,ap)=>{ const m=/(\d{1,2}):(\d\d)/.exec(t); let h=Number(m[1])%12; if(ap==='PM') h+=12; return h*60+Number(m[2]); };
    const spans=ats.map(a=>{ const m=/^(\d{1,2}:\d\d)( [AP]M)? to (\d{1,2}:\d\d) ([AP]M)$/.exec(a); return [min(m[1], (m[2]||' '+m[4]).trim()), min(m[3], m[4])]; });
    ok('the week on screen has timed blocks', spans.length>=20, ats.slice(0,5));
    ok('no block starts before 9:00 AM or ends after 1:00 PM', spans.every(x=>x[0]>=540 && x[1]<=780 && x[1]>x[0]), ats.filter((a,i)=>!(spans[i][0]>=540&&spans[i][1]<=780)));
    let gaps=0, starts=0, ends=0; spans.forEach((x,i)=>{ if(x[0]===540) starts++; if(x[1]===780) ends++; if(i&&x[0]!==540&&x[0]!==spans[i-1][1]) gaps++; });
    ok('each day starts at 9:00 AM, ends at 1:00 PM, with no gap or overlap between blocks', gaps===0 && starts===ends && starts>=5, { gaps, starts, ends }); }
  return R;
}
"""
MIME = {'.html':'text/html', '.js':'application/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.json':'application/json', '.webp':'image/webp', '.mp4':'video/mp4', '.webmanifest':'application/json'}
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

    pg.set_viewport_size({'width': 390, 'height': 860})
    pv = pg.evaluate("async()=>{ (0,eval)(\"ME={ email:'mary@mo-care.com', name:'Mary Test', shift:'day' };\"); switchTab('mywork'); switchTab('cctraining'); await new Promise(r=>setTimeout(r,300)); ACADEMY.nav('lessons-team--team-leaving'); await new Promise(r=>setTimeout(r,300)); const st=document.querySelector('#ac-L-team-leaving .msteps'); const v=document.querySelector('#ac-L-team-leaving video'); const root=document.getElementById('acad'); return { cols: getComputedStyle(st).gridTemplateColumns.split(' ').length, vw: v.getBoundingClientRect().width, over: root.scrollWidth > root.clientWidth + 2 }; }")
    R.append(['PASS' if pv['cols'] == 1 and 250 < pv['vw'] <= 390 and not pv['over'] else 'FAIL', 'on a phone the form steps stack and the video fits the screen', pv])
    pg.set_viewport_size({'width': 1280, 'height': 900})
    if SHOTS:
        os.makedirs(SHOTS, exist_ok=True)
        pg.wait_for_timeout(1500)  # fonts
        pg.evaluate("()=>{ (0,eval)(\"ME={ email:'mary@mo-care.com', name:'Mary Test', shift:'day' };\"); switchTab('mywork'); switchTab('cctraining'); ACADEMY.nav('plan'); }"); pg.wait_for_timeout(600)
        pg.screenshot(path=os.path.join(SHOTS, '1-plan.png'), full_page=False)
        pg.evaluate("()=>{ ACADEMY.nav('lessons-pay--pay-guide'); }"); pg.wait_for_timeout(400)
        pg.evaluate("()=>document.getElementById('ac-L-pay-guide').scrollIntoView()"); pg.wait_for_timeout(200)
        pg.screenshot(path=os.path.join(SHOTS, '2-lesson.png'), full_page=False)
        pg.evaluate("()=>{ (0,eval)(\"ME={ email:'samantha@mo-care.com', name:'Samantha Troutman', shift:'day' };\"); switchTab('mywork'); switchTab('cctraining'); setTimeout(()=>ACADEMY.nav('trainer'),300); }"); pg.wait_for_timeout(900)
        pg.evaluate("()=>document.getElementById('acad').scrollIntoView()"); pg.wait_for_timeout(200)
        pg.screenshot(path=os.path.join(SHOTS, '3-trainer.png'), full_page=False)
        pg.set_viewport_size({'width': 390, 'height': 860}); pg.evaluate("()=>{ (0,eval)(\"ME={ email:'mary@mo-care.com', name:'Mary Test', shift:'day' };\"); switchTab('mywork'); switchTab('cctraining'); setTimeout(()=>ACADEMY.nav('plan'),300); }"); pg.wait_for_timeout(900)
        pg.evaluate("()=>document.getElementById('acad').scrollIntoView()"); pg.wait_for_timeout(200)
        pg.screenshot(path=os.path.join(SHOTS, '4-phone.png'), full_page=False)
    b.close()
for s_, n, d in R: print(s_, '·', n, '' if s_ == 'PASS' else d)
print(sum(r[0] == 'PASS' for r in R), '/', len(R))
sys.exit(0 if all(r[0] == 'PASS' for r in R) else 1)
