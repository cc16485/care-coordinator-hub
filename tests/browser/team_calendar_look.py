"""Calendar on the Operations Board (2026-12-16, her ask: "Calendar/My calendar as a main tab under operations where we can
see the whole teams calendar as well as individuals for new client meetings, marketing, interviews" and "who is on-call
weekend"). The real Hub page, offline, Wed Dec 16 2026 10 AM Missouri, a made-up database.
(python3 tests/browser/team_calendar_look.py; SHOTS=<dir> for a picture)"""
import os, pathlib
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).resolve()
src = (HERE.parent / 'hub_offline.py').read_text()
g = {'__file__': str(HERE.parent / 'hub_offline.py')}; exec(src, g)
SHOTS = os.environ.get('SHOTS')
SETUP = r"""
()=>{
  window.T={
    coordinators:[ { id:'co_k', name:'Krystal', email:'krystal@mo-care.com', active:true }, { id:'co_m', name:'Mae', email:'mary@mo-care.com', active:true } ],
    interview_bookings:[], job_applicants:[], coordinator_availability:[],
    coordinator_busy:[
      { id:'b1', coordinator_id:'co_k', source:'interview', source_id:'i1', starts_at:'2026-12-16T16:00:00Z', ends_at:'2026-12-16T16:30:00Z', label:'Interview: Rosa F.' },
      { id:'b2', coordinator_id:'co_m', source:'hub_assessment', source_id:'a1', starts_at:'2026-12-17T19:00:00Z', ends_at:'2026-12-17T20:30:00Z', label:'Home visit: Fake family' },
      { id:'b3', coordinator_id:'co_m', source:'manual', source_id:'manual-marketing-co_m-2026-12-18-13:00', starts_at:'2026-12-18T19:00:00Z', ends_at:'2026-12-18T21:00:00Z', label:'Cox South drop-by: Mae' } ] };
  window.__w=[];
  const q=(table)=>{ const f=[]; let op='select', rows=null;
    const p={ select(){return p;}, order(){return p;}, limit(){return p;},
      eq(k,v){ f.push(r=>String(r[k])===String(v)); return p; }, in(k,v){ f.push(r=>v.map(String).includes(String(r[k]))); return p; },
      gte(k,v){ f.push(r=>String(r[k])>=String(v)); return p; }, lt(k,v){ f.push(r=>String(r[k])<String(v)); return p; }, like(){ return p; },
      upsert(r){ op='upsert'; rows=r; return p; }, delete(){ op='delete'; return p; }, maybeSingle:async()=>({ data:null, error:null }),
      then(a){ let out;
        if(op==='upsert'){ window.__w.push([table,JSON.parse(JSON.stringify(rows))]); rows.forEach(r=>T[table].push(Object.assign({id:'n'+T[table].length},r))); out={ data:null, error:null }; }
        else out={ data:(T[table]||[]).filter(r=>f.every(fn=>fn(r))), error:null };
        return Promise.resolve(out).then(a); } }; return p; };
  (0,eval)('sb').from=q;
  DATA.coordinator_staff=[ { name:'Krystal Land', email:'krystal@mo-care.com', active:true }, { name:'Mae Evxley', email:'mary@mo-care.com', active:true }, { name:'Samantha Troutman', email:'samantha@mo-care.com', active:true } ];
  DATA.ops_settings=Object.assign({}, DATA.ops_settings||{}, { after_hours_weeknights_only:['mary@mo-care.com'] });
  DATA.on_call_schedule=[ { id:'oc1', name:'Samantha Troutman', email:'samantha@mo-care.com', start_date:'2026-07-28', end_date:'2027-10-29', created_at:'2026-07-29T00:00:00Z' } ];
  window.__saves=[]; window.ccMergeSave=async(key,apply)=>{ const m=JSON.parse(JSON.stringify(DATA[key]||{})); const ch=apply(m, DATA[key]||{})||[]; window.__saves.push([key,ch]); return { changed:ch, error:null }; };
  (0,eval)("ME={ email:'mary@mo-care.com', name:'Mae Evxley', shift:'day' };"); (0,eval)('ccIsOwner=function(){ return false; }');
  document.getElementById('appScreen').classList.add('on'); document.getElementById('signinScreen').style.display='none';
}
"""
T = r"""
async()=>{
  const R=[], ok=(n,c,d)=>R.push([c?'PASS':'FAIL',n,c?'':JSON.stringify(d===undefined?'':d).slice(0,500)]); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const $=id=>document.getElementById(id), body=()=>$('calBody').innerText, act=()=>(0,eval)('activeTab');
  switchTab('mywork'); await sleep(200);
  const strip=()=>[...$('fsub2').querySelectorAll('.fpill2')].map(p=>p.getAttribute('data-tab'));
  const row=[...document.querySelectorAll('#fsub-today .fpill')].map(p=>p.dataset.tab||p.dataset.parent).filter(Boolean);
  ok('Calendar is its own tab, after Operations Board and Team Line (2026-12-19)', row.indexOf('calendar')===row.indexOf('myworkgrp')+2 && row.indexOf('teamline')===row.indexOf('myworkgrp')+1 && !strip().includes('calendar'), row);
  ok('My interviews is not a tab any more', !strip().includes('myinterviews') && !$('tab-myinterviews'));
  switchTab('myinterviews'); await sleep(500);
  ok('old My interviews links open the Calendar', act()==='calendar', act());
  ok('it opens on Mae\'s own calendar', $('calWho').value==='co_m', $('calWho').value);
  ok('Mae sees her home visit and her marketing visit, not Krystal\'s interview', /Fake family/.test(body()) && /Cox South drop-by/.test(body()) && !/Rosa F\./.test(body()), body().slice(0,400));
  $('calWho').value=''; calRender(); await sleep(50);
  ok('Everyone shows the whole team', /Rosa F\./.test(body()) && /Fake family/.test(body()) && /Cox South/.test(body()));
  const tones=[...$('calBody').querySelectorAll('[title]')].filter(e=>/Cox South|Fake family|Rosa/.test(e.title)).map(e=>e.style.borderLeftColor);
  ok('each kind has its own color', new Set(tones).size===3, tones);
  ok('the key names the kinds', /Interviews/.test($('calLegend').innerText) && /New client home visits/.test($('calLegend').innerText) && /Marketing/.test($('calLegend').innerText) && /On call/.test($('calLegend').innerText));
  const oc=[...$('calBody').querySelectorAll('.cal-oncall')].map(e=>e.innerText.trim());
  ok('weeknights say Mae is on call, Mon to Fri', oc.length===7 && oc.slice(1,6).every(x=>/Mae/.test(x)), oc);
  ok('the weekend shows the standing on-call person', /Samantha/.test(oc[0]) && /Samantha/.test(oc[6]), oc);
  ok('a coordinator cannot change the weekend', !$('calBody').querySelector('.cal-oncall select'));
  (0,eval)('ccIsOwner=function(){ return true; }'); calRender(); await sleep(50);
  const sel=$('calBody').querySelector('.cal-oncall select'); ok('an owner gets a picker on Saturday', !!sel && /Krystal/.test(sel.innerText) && /Mae/.test(sel.innerText));
  sel.value='krystal@mo-care.com'; sel.dispatchEvent(new Event('change')); await sleep(150);
  const oc2=[...$('calBody').querySelectorAll('.cal-oncall')];
  ok('picking Krystal saves that weekend only (Sat Dec 19)', window.__saves.length===1 && window.__saves[0][0]==='ops_settings' && DATA.ops_settings.weekend_oncall['2026-12-19'].email==='krystal@mo-care.com', [window.__saves, DATA.ops_settings.weekend_oncall]);
  ok('Saturday shows Krystal picked', oc2[6].querySelector('select').value==='krystal@mo-care.com');
  ok('the alert list is untouched', JSON.stringify(DATA.ops_settings.after_hours_weeknights_only)==='["mary@mo-care.com"]');
  calSetView('month'); await sleep(300);
  ok('the month shows who is on call each weekend', /☎ Krystal/.test(body()) && /☎ Samantha/.test(body()), body().slice(0,300));
  calSetView('week'); await sleep(300);
  calAdd(); await sleep(80);
  ok('+ Add opens the form with a kind', $('ivBlockForm').style.display==='block' && !!$('ivBlockKind'));
  $('ivBlockKind').value='client'; $('ivBlockWho').value='co_m'; $('ivBlockWhy').value='Meet the Fake family'; $('ivBlockFrom').value='2026-12-21'; $('ivBlockTo').value='2026-12-21';
  $('ivBlockAllDay').checked=false; ivBlockToggle(); $('ivBlockStart').value='13:00'; $('ivBlockEnd').value='14:00';
  await ivBlockSave(document.createElement('button')); await sleep(200);
  const w=(window.__w.find(x=>x[0]==='coordinator_busy')||[])[1]||[];
  ok('it saves one item for Mae with its kind, 1 to 2 PM Missouri', w.length===1 && w[0].coordinator_id==='co_m' && /^manual-client-co_m-2026-12-21-13:00$/.test(w[0].source_id) && w[0].starts_at==='2026-12-21T19:00:00.000Z' && w[0].ends_at==='2026-12-21T20:00:00.000Z', w);
  /* 2026-12-17: Time off marks the person out */
  calAdd(); await sleep(80);
  ok('the out-for-leads note is hidden for other kinds', $('ivBlockOffNote').style.display==='none');
  $('ivBlockKind').value='off'; $('ivBlockKind').dispatchEvent(new Event('change'));
  ok('Time off says it marks the person out for new leads', $('ivBlockOffNote').style.display==='block' && /out for new leads/.test($('ivBlockOffNote').innerText), $('ivBlockOffNote').innerText);
  $('ivBlockWho').value='co_k'; $('ivBlockWhy').value=''; $('ivBlockFrom').value='2026-12-22'; $('ivBlockTo').value='2026-12-23'; $('ivBlockAllDay').checked=true; ivBlockToggle();
  window.__w.length=0; await ivBlockSave(document.createElement('button')); await sleep(200);
  const wo=(window.__w.find(x=>x[0]==='coordinator_busy')||[])[1]||[];
  ok('time off saves with no name typed, one whole day each, in the shape the server reads', wo.length===2 && wo[0].source_id==='manual-off-co_k-2026-12-22-00:00' && wo[1].source_id==='manual-off-co_k-2026-12-23-00:00' && /^Time off: Krystal/.test(wo[0].label) && (Date.parse(wo[0].ends_at)-Date.parse(wo[0].starts_at))===864e5, wo);
  ok('nobody shows as out before the team list says so', !$('calBody').querySelector('.cal-out'));
  DATA.coordinator_staff[0].out_from='2026-12-17'; DATA.coordinator_staff[0].out_until='2026-12-18'; calRender(); await sleep(60);
  const outs=[...$('calBody').querySelectorAll('.cal-out')].map(e=>e.innerText.trim());
  ok('the days someone is out say so on the calendar (Thu and Fri only)', outs.length===2 && outs.every(x=>x==='Out: Krystal'), outs);
  delete DATA.coordinator_staff[0].out_from; delete DATA.coordinator_staff[0].out_until;
  DATA.coordinator_staff[1].out_from='2026-12-15'; DATA.coordinator_staff[1].out_until='2026-12-15'; calRender(); await sleep(60);
  const oc3=[...$('calBody').querySelectorAll('.cal-oncall')].map(e=>e.innerText.trim());
  ok('a day off covers that night: Tuesday shows the standing on-call person, not Mae', /Samantha/.test(oc3[2]) && !/Mae/.test(oc3[2]) && /Mae/.test(oc3[1]) && /Mae/.test(oc3[3]), oc3);
  delete DATA.coordinator_staff[1].out_from; delete DATA.coordinator_staff[1].out_until;
  ok('My interviews sits under the calendar', !!$('tab-calendar').querySelector('#mivWrap') && /interviews/i.test($('mivWrap').innerText), $('mivWrap').innerText.slice(0,120));
  return R;
}
"""
with sync_playwright() as pw:
    b, pg, errs = g['page'](pw, '2026-12-16T10:00:00-06:00', tz='America/Chicago')
    pg.evaluate(SETUP)
    R = pg.evaluate(T); R.append(['PASS' if not errs else 'FAIL', 'no page errors', errs[:3]])
    if SHOTS:
        os.makedirs(SHOTS, exist_ok=True)
        pg.evaluate("async()=>{ calAnchor=new Date(); document.getElementById('ivBlockForm').style.display='none'; document.getElementById('calWho').value=''; calSetView('week'); await new Promise(r=>setTimeout(r,300)); window.scrollTo(0,0); }")
        pg.locator('#tab-calendar .card').first.screenshot(path=os.path.join(SHOTS, 'team-calendar.png'))
    b.close()
for s_, n, d in R: print(s_, '·', n, '' if s_ == 'PASS' else d)
print(sum(r[0] == 'PASS' for r in R), '/', len(R))
import sys; sys.exit(0 if all(r[0] == 'PASS' for r in R) else 1)
