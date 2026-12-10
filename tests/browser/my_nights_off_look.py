"""My nights (2026-12-10, Samantha: "are our video interviews set up for her to ... easily block a night that she is not
available ahead of time"). The real Hub page, offline, on a computer in VIETNAM, Thursday Dec 10 2026 at 6:00 AM there
(Wed Dec 9, 5:00 PM Missouri). A made-up database: Katlin's interview hours Sun-Thu 4:30-7:00 PM Missouri, one booking on
Sunday Dec 13. Checks: My nights lists her next nights in Missouri time with her Vietnam time, Take this night off writes
one block for exactly 4:30-7:00 PM Missouri that night (CST, and CDT after the March clock change), a night with a booking
warns, Undo removes the block, and the Team Calendar's Block off time blocks Missouri days from a Vietnam computer.
(python3 tests/browser/my_nights_off_look.py)"""
import os, pathlib
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).resolve()
src = (HERE.parent / 'hub_offline.py').read_text()
g = {'__file__': str(HERE.parent / 'hub_offline.py')}; exec(src, g)
SHOTS = os.environ.get('SHOTS')

SETUP = r"""
()=>{
  const av = d => ({ id:'av'+d, coordinator_id:'co_k', activity:'interview', day_of_week:d, start_time:'16:30:00', end_time:'19:00:00', active:true, video:true });
  window.T={
    coordinators:[ { id:'co_k', name:'Katlin', email:'katlin@mo-care.com', meeting_link:'https://meet.google.com/kat-kat-kat', active:true } ],
    interview_bookings:[ { id:'b1', applicant_id:'a1', coordinator_id:'co_k', starts_at:'2026-12-13T23:00:00Z', ends_at:'2026-12-13T23:30:00Z', status:'booked', video:true } ],
    job_applicants:[ { id:'a1', first_name:'Kim', last_name:'Fakeapplicant', posting_title:'Caregiver' } ],
    coordinator_availability:[0,1,2,3,4].map(av),
    coordinator_busy:[] };
  window.__w=[];
  const q=(table)=>{ const f=[]; let op='select', rows=null;
    const p={ select(){return p;}, order(){return p;}, limit(){return p;},
      eq(k,v){ f.push(r=>String(r[k])===String(v)); return p; }, in(k,v){ f.push(r=>v.map(String).includes(String(r[k]))); return p; },
      gte(k,v){ f.push(r=>String(r[k])>=String(v)); return p; },
      like(k,v){ const re=new RegExp('^'+String(v).replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/%/g,'.*')+'$'); f.push(r=>re.test(String(r[k]||''))); return p; },
      upsert(r){ op='upsert'; rows=r; return p; }, delete(){ op='delete'; return p; },
      maybeSingle:async()=>({ data:null, error:null }),
      then(a){ let out;
        if(op==='upsert'){ window.__w.push([table,'upsert',JSON.parse(JSON.stringify(rows))]);
          rows.forEach(r=>{ const i=T[table].findIndex(x=>x.source===r.source&&x.source_id===r.source_id); if(i>=0) T[table][i]=Object.assign({id:T[table][i].id},r); else T[table].push(Object.assign({id:'busy'+T[table].length},r)); });
          out={ data:null, error:null }; }
        else if(op==='delete'){ const keep=T[table].filter(r=>!f.every(fn=>fn(r))); window.__w.push([table,'delete',T[table].length-keep.length]); T[table]=keep; out={ data:null, error:null }; }
        else out={ data:(T[table]||[]).filter(r=>f.every(fn=>fn(r))), error:null };
        return Promise.resolve(out).then(a); } }; return p; };
  (0,eval)('sb').from=q;
  window.__asked=[]; window.ccConfirm=async m=>{ window.__asked.push(m); return true; };
  (0,eval)("ME={ email:'katlin@mo-care.com', name:'Katlin Fake', shift:'night' };"); (0,eval)('ccIsOwner=function(){ return false; }');
  document.getElementById('appScreen').classList.add('on'); document.getElementById('signinScreen').style.display='none';
}
"""
T = r"""
async()=>{
  const R=[], ok=(n,c,d)=>R.push([c?'PASS':'FAIL',n,c?'':JSON.stringify(d===undefined?'':d).slice(0,700)]); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const txt=()=>(document.getElementById('mivWrap')||{}).innerText||'';
  const night=d=>[...document.querySelectorAll('#mivWrap .mv-night')].find(x=>x.innerText.includes(d));
  ok('this computer really is on Vietnam time', new Date().getTimezoneOffset()===-420);
  MIV._s.coords=null; MIV._s.who=''; MIV._s.list=null; MIV._s.loadedFor='';
  switchTab('myinterviews'); await sleep(500);
  ok('My nights shows, with how to take a night off', /My nights, next 4 weeks/.test(txt()) && /Take this night off ahead of time/.test(txt()), txt().slice(-900));
  ok('tonight (Wed Dec 9, 4:30 to 7:00 PM Missouri) is still listed, with her Vietnam morning', /Wednesday, Dec 9 · 4:30 PM to 7:00 PM Missouri/.test(txt()) && /Thu, Dec 10, 5:30 AM in Vietnam/.test(txt()), txt().slice(-1500));
  ok('Friday and Saturday are not her nights', !/Friday, Dec 11|Saturday, Dec 12/.test(txt()));
  const sun=night('Sunday, Dec 13');
  ok('Sunday Dec 13 shows its booked interview', sun && /1 already booked/.test(sun.innerText), sun && sun.innerText);
  await MIV.nightOff('2026-12-13'); await sleep(200);
  const w=window.__w.find(x=>x[0]==='coordinator_busy'&&x[1]==='upsert'), row=w&&w[2][0];
  ok('it asked first and said the booked interview is not moved', /Take Sunday, Dec 13 off\?/.test(window.__asked[0]||'') && /1 interview is already booked that night\. This does not move it/.test(window.__asked[0]||''), window.__asked);
  ok('Take this night off blocks exactly 4:30 to 7:00 PM Missouri that Sunday (22:30 to 01:00 UTC)', row && row.coordinator_id==='co_k' && row.source==='manual' && row.source_id==='nightoff-co_k-2026-12-13' && row.starts_at==='2026-12-13T22:30:00.000Z' && row.ends_at==='2026-12-14T01:00:00.000Z' && row.label==='Night off: Katlin', row);
  const sun2=night('Sunday, Dec 13');
  ok('the night now says Night off, with Undo, and to move the booked one', sun2 && /Night off: no interviews offered/.test(sun2.innerText) && /move it to another night/.test(sun2.innerText) && /Undo/.test(sun2.innerText), sun2 && sun2.innerText);
  await MIV.nightOn('2026-12-13'); await sleep(200);
  ok('Undo removes the block', T.coordinator_busy.length===0 && /Take this night off/.test(night('Sunday, Dec 13').innerText), T.coordinator_busy);
  /* after the March clock change: 4:30 PM CDT = 21:30 UTC */
  MIV._s.offs=[]; const n=MIV._rules.nightsAhead(T.coordinator_availability,'2027-03-14',1)[0];
  ok('after the clock change the same night is 4:30 PM CDT (21:30 UTC)', MIV._rules.moIso(n.day,n.start)==='2027-03-14T21:30:00.000Z' && MIV._rules.moIso(n.day,n.end)==='2027-03-15T00:00:00.000Z', n);
  /* Team Calendar Block off time from Vietnam: a whole Missouri Sunday */
  window.__w=[];
  ivBlockOff('co_k'); await sleep(50);
  document.getElementById('ivBlockWhy').value='Away'; document.getElementById('ivBlockFrom').value='2026-12-13'; document.getElementById('ivBlockTo').value='2026-12-13';
  document.getElementById('ivBlockAllDay').checked=true;
  await ivBlockSave(document.createElement('button')); await sleep(100);
  const bw=window.__w.find(x=>x[0]==='coordinator_busy'&&x[1]==='upsert'), br=bw&&bw[2][0];
  ok('Block off time from Vietnam blocks the whole Missouri Sunday (06:00 Sun to 06:00 Mon UTC)', br && br.starts_at==='2026-12-13T06:00:00.000Z' && br.ends_at==='2026-12-14T06:00:00.000Z', br);
  return R;
}
"""
with sync_playwright() as pw:
    b, pg, errs = g['page'](pw, '2026-12-10T06:00:00+07:00')   # Katlin's computer, in Vietnam
    pg.evaluate(SETUP)
    R = pg.evaluate(T); R.append(['PASS' if not errs else 'FAIL', 'no page errors', errs[:3]])
    if SHOTS:
        os.makedirs(SHOTS, exist_ok=True)
        pg.evaluate("async()=>{ T.coordinator_busy=[]; await MIV.nightOff('2026-12-14'); document.querySelector('#mivWrap .mv-nights').scrollIntoView(); }"); pg.wait_for_timeout(300)
        pg.locator('#mivWrap .mv-nights').screenshot(path=os.path.join(SHOTS, 'my-nights.png'))
    b.close()
for s_, n, d in R: print(s_, '·', n, '' if s_ == 'PASS' else d)
print(sum(r[0] == 'PASS' for r in R), '/', len(R))
