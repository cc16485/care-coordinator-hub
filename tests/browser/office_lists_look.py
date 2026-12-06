"""OFFICE LISTS (2026-12-02, Samantha: shared check-off cards on My Work for driver updates, badges to mail, write-ups,
and lists owners start). The real office-lists.js offline with made-up people. python3 tests/browser/office_lists_look.py <out dir>"""
from playwright.sync_api import sync_playwright
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
SRC = open(os.path.join(HERE, '..', '..', 'office-lists.js')).read()
ENGINE = open(os.path.join(HERE, '..', '..', 'caregivers-engine.js')).read()
def cut(a, b): i = ENGINE.index(a); return ENGINE[i:ENGINE.index(b, i)]
BADGE = cut('const badgeIsTest = ', 'function badgeListHTML(){')
SETUP = r"""
const ago=d=>new Date(Date.now()-d*864e5).toISOString().slice(0,10);
let caregivers=[{first:'Ava',last:'Madeup',offer_id:'o1',hire_date:ago(9),axiscare_id:'901'},{first:'Ben',last:'Sample',offer_id:'o2',hire_date:ago(2),axiscare_id:'902'},
  {first:'Cy',last:'Trial',offer_id:'o3',badge_mailed_at:new Date().toISOString(),badge_mailed_by:'krystal@x'}];
let DATA={ ops_settings:{}, attendance_events:[] };
let ME={email:'krystal@example.com',name:'Krystal',shift:'day'};
let SETTINGS={attendance:{}}; window.sb={from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{data:SETTINGS},error:null})})})})};
let SAVE_FAIL=false, SAVES=0, MAILED=[];
function ccActor(){ return {email:ME.email,name:ME.name}; }
function ccIsOwner(){ return ME.shift==='manager'; }
async function ccMergeSave(key,apply){ if(SAVE_FAIL) return {changed:[],error:{message:'network down'}}; const m=JSON.parse(JSON.stringify(DATA.ops_settings)); const ch=apply(m,DATA.ops_settings); if(ch.length){ SAVES++; DATA.ops_settings=m; } return {changed:ch,error:null,data:m}; }
window.ccConfirm=async()=>true; window.ccPrompt=async()=>'Holiday cards to send';
async function ckdBadgeMailed(id){ MAILED.push(id); const g=caregivers.find(x=>x.offer_id===id); g.badge_mailed_at=new Date().toISOString(); g.badge_mailed_by='krystal@example.com'; }
window.openCaregiverProfile=()=>{};
window.DRV={ _call:async()=>({ok:true,data:{source:'axiscare',rows:[
  {name:'Dana Driver',axiscare_id:'11',status:'pending',done:false,left:['insurance expired 11/15/26']},
  {name:'Eli Done',axiscare_id:'12',status:'approved',done:true,left:[]},
  {name:'Fay Nothing',axiscare_id:'13',status:'none',done:false,left:['not set up']},
  {name:'Hal Expired',axiscare_id:'14',status:'pending',done:false,left:['The insurance is not verified'],insurance_expires:new Date(Date.now()-17*864e5).toISOString().slice(0,10),license_expires:'2030-01-01'},
  {name:'Ivy Soon',axiscare_id:'15',status:'pending',done:false,left:['The license is not verified'],license_expires:new Date(Date.now()+10*864e5).toISOString().slice(0,10)},
  {name:'Canceled Shift',axiscare_id:'618',status:'none',done:false,left:['not set up']}]}}) };
"""
T = r"""
async()=>{
  const R=[], ok=(n,c,d)=>R.push([c?'PASS':'FAIL',n,c?'':JSON.stringify(d===undefined?'':d).slice(0,500)]);
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  OFL.render(); await wait(50);
  const card=id=>document.querySelector('.ofl-c[data-list="'+id+'"]'), txt=id=>(card(id)||{}).textContent||'';
  ok('three cards: drivers, badges, write-ups', ['drivers','badges','writeups'].every(card));
  ok('drivers: only people not complete, placeholder left out, one plain next step, full list on hover', /Dana D\.\s*Office: check license/.test(txt('drivers')) && card('drivers').querySelector('[title*="insurance expired 11/15/26"]') && /Fay N\.\s*Not set up: ask if they drive/.test(txt('drivers')) && !/Eli|Canceled/.test(txt('drivers')), txt('drivers'));
  const drvNames=[...card('drivers').querySelectorAll('.ofl-i b')].map(b=>b.textContent);
  ok('drivers: expired first, then expiring soon, then A to Z', drvNames[0]==='Hal E.' && drvNames[1]==='Ivy S.', drvNames);
  ok('expired insurance says so with the date and the ask', /Hal E\.\s*Insurance expired [A-Z][a-z]{2} \d+\. Ask them for the new one\./.test(txt('drivers')), txt('drivers'));
  ok('license expiring in 10 days says so, then the next step', /Ivy S\.\s*License expires [A-Z][a-z]{2} \d+ \(10 days\)\. Office: check/.test(txt('drivers')), txt('drivers'));
  ok('badges: same list as Onboarding, oldest first, mailed lately shown', /Ava M\.[\s\S]*Ben S\./.test(txt('badges')) && /Checked lately: Cy T\./.test(txt('badges')), txt('badges'));
  ok('write-ups: start date not set says nothing counts yet', /start date is not set/.test(txt('writeups')), txt('writeups'));
  ok('no New list button for a coordinator', !/\+ New list/.test(document.getElementById('oflWrap').textContent));
  /* badge check = Mailed, the existing save */
  card('badges').querySelector('input[type=checkbox]').click(); await wait(30);
  ok('checking a badge records Mailed through the badge record', MAILED[0]==='o1' && !/Ava M\.\s*Added/.test(txt('badges')), [MAILED, txt('badges')]);
  /* driver check: saved with name + time, moves to Checked lately, Undo brings it back */
  [...card('drivers').querySelectorAll('.ofl-i')].find(r=>/Dana/.test(r.textContent)).querySelector('input').click(); await wait(30);
  const mk=DATA.ops_settings.office_lists.marks['drivers|11'];
  ok('driver check saves who and when and what was missing', mk && mk.by==='Krystal' && /^insurance expired 11\/15\/26/.test(mk.sig), mk);
  ok('checked driver moves to Checked lately', /Checked lately: Dana D\. \(Krystal/.test(txt('drivers')), txt('drivers'));
  /* the server later says something new is missing: back on the list */
  DRV._call=async()=>({ok:true,data:{rows:[{name:'Dana Driver',axiscare_id:'11',status:'pending',done:false,left:['license expired 1/2/27']}]}});
  await OFL.refresh(); await wait(30);
  ok('a new missing item brings the driver back unchecked', card('drivers').querySelector('[title*="license expired"]') && !/Checked lately: Dana/.test(txt('drivers')), txt('drivers'));
  /* hand item */
  OFL.addOpen('writeups'); const inp=document.getElementById('oflAddIn'); inp.value='Talk to Gina about Friday'; await OFL.add('writeups', inp); await wait(20);
  ok('anyone can add a hand item; it shows with who added it', /Talk to Gina about Friday/.test(txt('writeups')) && /Added by Krystal/.test(txt('writeups')), txt('writeups'));
  /* failed save is never silent */
  SAVE_FAIL=true; card('writeups').querySelector('input[type=checkbox]').click(); await wait(20);
  ok('a failed save says so and the item stays open', /Not saved: network down/.test(document.getElementById('oflWrap').textContent) && /Talk to Gina about Friday/.test(card('writeups').querySelector('.ofl-i').textContent), document.getElementById('oflWrap').textContent);
  SAVE_FAIL=false;
  card('writeups').querySelector('input[type=checkbox]').click(); await wait(20);
  ok('checked hand item goes to Checked lately', /Checked lately: Talk to Gina/.test(txt('writeups')), txt('writeups'));
  [...card('writeups').querySelectorAll('.ofl-done .ofl-a')].find(b=>b.textContent==='Undo').click(); await wait(20);
  ok('Undo puts it back', /Talk to Gina/.test(card('writeups').querySelector('.ofl-i').textContent));
  /* owner: new list */
  ME.shift='manager'; OFL.draw(); ok('owners see + New list', /\+ New list/.test(document.getElementById('oflWrap').textContent));
  await OFL.newList(); await wait(20);
  ok('a new list shows as a fourth card for everyone', /Holiday cards to send/.test(document.getElementById('oflWrap').textContent) && document.querySelectorAll('.ofl-c').length===4);
  /* write-up rules */
  const D0='2026-11-01', ev=(i,t,d,x)=>Object.assign({id:'e'+i,caregiver:'Gina Late',type:t,shift_date:d,shift_time:'10:00'},x||{});
  const s=OFL._steps([ev(1,'tardy','2026-10-20',{minutes_late:20}),ev(2,'tardy','2026-11-02',{minutes_late:5}),ev(3,'tardy','2026-11-03',{minutes_late:9}),ev(4,'tardy','2026-11-05',{minutes_late:12}),ev(5,'tardy','2026-11-07',{minutes_late:8})],D0);
  ok('lates: under 8 minutes and before the start date do not count; 3rd late is a step', s.length===1 && s[0].e.id==='e5', s.map(x=>x.e.id+':'+x.why));
  const s2=OFL._steps([ev(1,'callin','2026-11-02',{notice_hours:30}),ev(2,'tardy','2026-11-03',{minutes_late:9}),ev(3,'callin','2026-11-04',{notice_hours:30}),ev(4,'tardy','2026-11-06',{minutes_late:9})],D0);
  ok('combined: 4 lates + call-offs with notice in 90 days is a step', s2.length===1 && s2[0].e.id==='e4' && /4 lates and call-offs/.test(s2[0].why), s2.map(x=>x.why));
  const s3=OFL._steps([ev(1,'callin','2026-11-10',{notice_hours:2}),ev(2,'ncns','2026-11-11'),ev(3,'callin','2026-11-13',{shift_time:'08:00',notice_hours:14,reported_at:'2026-11-12T23:30:00Z'})],D0);
  ok('short notice, no call no show, and after 5 PM the day before a 7-9 AM shift are each a step', s3.length===3, s3.map(x=>x.why));
  ok('no start date: nothing counts', OFL._steps([ev(1,'ncns','2026-11-11')],'').length===0);
  SETTINGS.attendance.standard_start='2026-11-01'; OFL.state.start=undefined; OFL.draw(); await wait(30); DATA.attendance_events=[ev(9,'ncns',new Date().toISOString().slice(0,10),{axiscare_caregiver_id:'77'})]; OFL.draw();
  ok('write-up row links to the caregiver in AxisCare', /No call, no show/.test(txt('writeups')) && card('writeups').querySelector('a[href*="caregivers-profile.php&id=77"]'), txt('writeups'));
  /* 2026-12-05 her ask: a write-up for EVERY short-notice call-in, 5 PM rule kept */
  const s4=OFL._steps([ev(1,'callin','2026-12-07',{office_says:'short',notice_hours:6}),ev(2,'callin','2026-12-07',{office_says:'notice',timing_short:true,notice_hours:1.5}),
    ev(3,'callin','2026-12-08',{office_says:'notice',timing_short:false,notice_hours:20}),ev(4,'tardy','2026-12-08',{minutes_late:30}),ev(5,'callin','2026-12-09',{timing_short:true})],'','2026-12-06');
  ok('short-notice start only: every short call-in counts (AxisCare reason or timing), nothing else does', s4.map(x=>x.e.id).join()==='e1,e2,e5', s4.map(x=>x.e.id+':'+x.why));
  ok('AxisCare LESS-than-4-hours reason says so and "write-up every time"', /AxisCare: less than 4 hours notice\)\. Write-up every time/.test((s4.find(x=>x.e.id==='e1')||{}).why||''), s4.map(x=>x.why));
  ok('office picked 4+ but timing says short: a Check line, not silently dropped', /^Check: AxisCare says 4\+ hours notice, but it was entered 1\.5 hours before/.test((s4.find(x=>x.e.id==='e2')||{}).why||''), s4.map(x=>x.why));
  ok('short notice before the short-notice start does not count', OFL._steps([ev(1,'callin','2026-12-01',{office_says:'short'})],'','2026-12-06').length===0);
  SETTINGS.attendance={short_notice_start:'2026-12-01'}; OFL.state.start=undefined; DATA.attendance_events=[ev(10,'callin',new Date().toISOString().slice(0,10),{office_says:'short',caregiver:'Gina Madeup',axiscare_caregiver_id:'78'}),ev(11,'ncns',new Date().toISOString().slice(0,10))]; OFL.draw(); await wait(30); OFL.draw();
  /* 2026-12-06 "Yes, add the memo": the AxisCare memo shows on the row, and a memo call time is named in the Check line */
  const m5=OFL._steps([ev(20,'callin','2026-12-07',{office_says:'notice',timing_short:true,notice_hours:2.5,notice_from:'memo',called_at:'2026-12-07T19:30:00.000Z',memo:'Sue called at 1:30pm, car trouble'})],'','2026-12-06');
  ok('memo call time: the Check line says the memo time and hours', /^Check: AxisCare says 4\+ hours notice, but the memo says they called at 1:30 PM, 2\.5 hours before the shift/.test((m5[0]||{}).why||''), m5.map(x=>x.why));
  DATA.attendance_events=[ev(12,'callin',new Date().toISOString().slice(0,10),{office_says:'short',caregiver:'Hal Madeup',memo:'Hal called at 6:10am, <b>sick</b> kid, can\'t do 8-12'})]; OFL.draw();
  ok('the AxisCare memo shows on the row, as text (never HTML)', /AxisCare memo: \u201cHal called at 6:10am, <b>sick<\/b> kid/.test(txt('writeups')) && !card('writeups').querySelector('.ofl-m b'), txt('writeups'));
  DATA.attendance_events=[ev(10,'callin',new Date().toISOString().slice(0,10),{office_says:'short',caregiver:'Gina Madeup',axiscare_caregiver_id:'78'}),ev(11,'ncns',new Date().toISOString().slice(0,10))]; OFL.draw();
  ok('Operations Board card: short-notice row shows with no Standard start date, note says only short notice counts for now', /Gina M\./.test(txt('writeups')) && /only short-notice call-ins count/.test(txt('writeups')) && !/No call, no show/.test(txt('writeups')), txt('writeups'));
  return R;
}"""
PAGE = '<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:-apple-system,sans-serif;padding:16px;background:#F7F4EE}.ckd-go{background:#0D365F;color:#fff;border:0;border-radius:6px;padding:3px 10px}</style></head><body><div id="oflWrap"></div></body></html>'
with sync_playwright() as pw:
    b = pw.chromium.launch(); pg = b.new_page(viewport={'width': 1000, 'height': 500})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.route('http://hub.test/', lambda r: r.fulfill(status=200, content_type='text/html', body=PAGE))
    pg.goto('http://hub.test/')
    pg.add_script_tag(content=SETUP + '\n' + BADGE + '\nwindow.badgeToMail=badgeToMail; window.ckdBadgeMailed=ckdBadgeMailed;')
    pg.add_script_tag(content=SRC)
    R = pg.evaluate(T)
    pg.screenshot(path=os.path.join(OUT, 'office_lists.png'), full_page=True)
    R.append(['PASS' if not errs else 'FAIL', 'no page errors', errs[:3]]); b.close()
for s_, n, d in R: print(s_, '·', n, '' if s_ == 'PASS' else d)
print(sum(r[0] == 'PASS' for r in R), '/', len(R))
sys.exit(0 if all(r[0] == 'PASS' for r in R) else 1)
