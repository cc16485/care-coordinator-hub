"""FIRST 90, phase 2 (2026-12-05, Samantha: "start phase 2"). The real first90-talk.js + first90-tab.js offline with
made-up caregivers: the check-in form, its questions, saving a conversation, commitments as My Work cards, hours they want,
an attempt that does not count, paused and withdrew. Nothing real is read or saved.
python3 tests/browser/first90_look.py <out dir>"""
from playwright.sync_api import sync_playwright
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
TALK = open(os.path.join(HERE, '..', '..', 'first90-talk.js')).read()
TAB = open(os.path.join(HERE, '..', '..', 'first90-tab.js')).read()
SETUP = r"""
const ymd=d=>new Date(Date.now()+d*864e5).toLocaleDateString('en-CA',{timeZone:'America/Chicago'});
const visit=(cg,d,client,done)=>({visit_id:cg+'_'+d+client,caregiver_id:cg,date:ymd(d),time:'08:00',end:'12:00',client,clock_in:done?'08:01':null,clock_out:done?'12:00':null});
let OVERLAY_DB=[{id:'cgov_301',axiscare_id:'301',skills:['Dementia']},{id:'cgov_305',axiscare_id:'305',f90_graduated:{day90:'2026-04-10',first_shift:'2026-01-10',waited:3,visits:64,hours:410},f90_talks:[{id:'o1',at:'2026-03-01T15:00:00Z',kind:'day_60',reached:true,by_name:'Mary',mood:'great',note:'Loves her clients'},{id:'o2',at:'2026-02-01T15:00:00Z',kind:'day_30',reached:false,attempt:'no'}]}];
let DATA={ ops_settings:{}, caregivers:[
   {id:'c1',first:'Jess',last:'Madeup',axiscare_id:'301',active:true,approved_to_work_at:ymd(-40)+'T09:00:00Z',phone:'4175550101'},
   {id:'c2',first:'Wanda',last:'Waiting',axiscare_id:'302',active:true,approved_to_work_at:ymd(-10)+'T09:00:00Z',phone:'4175550102'},
   {id:'c3',first:'Pat',last:'Paused',axiscare_id:'303',active:true,approved_to_work_at:ymd(-20)+'T09:00:00Z',phone:'4175550103'},
   {id:'c4',first:'Angela',last:'Grad',axiscare_id:'304',active:true,approved_to_work_at:ymd(-100)+'T09:00:00Z',phone:'4175550104'},
   {id:'c5',first:'Olive',last:'Older',axiscare_id:'305',active:true,approved_to_work_at:ymd(-300)+'T09:00:00Z',phone:'4175550105'},
   {id:'c6',first:'Vera',last:'Veteran',axiscare_id:'306',active:true,hire_date:ymd(-900)}],
  caregiver_overlay:JSON.parse(JSON.stringify(OVERLAY_DB)),
  caregiver_availability:[{id:'av1',axiscare_id:'301',target_hours:30,updated_at:ymd(-30)+'T10:00:00Z',windows:{mon:['morning'],tue:['morning']}},
                          {id:'av2',axiscare_id:'302',target_hours:20,updated_at:ymd(-2)+'T10:00:00Z',windows:{wed:['afternoon']}}],
  ops_items:[] };
const VISITS=[visit('301',-31,'Carol Sample',true),visit('301',-10,'Carol Sample',true),visit('301',-5,'Dan Davis',true),visit('301',2,'Carol Sample',false),
  visit('304',-95,'Eve Client',true),visit('304',-60,'Eve Client',true),visit('304',-20,'Eve Client',true),visit('304',3,'Eve Client',false)];
const KIND=[{id:'kw1',quote:'She treats Mom like her own mother.',who:'Eve\u2019s daughter',about:'Angela G.',said_on:ymd(-30)}];
let ME={email:'mary@example.com',name:'Mary',shift:'day'};
const CONFIG={supabase_url:'https://sb.test'};
let SAVED=[], EVENTS=[], MARKS=[];
window.fetch=async(url,o)=>{ const b=JSON.parse(o.body||'{}'); const rows=VISITS.filter(v=>v.date>=b.start&&v.date<=b.end); return { ok:true, status:200, json:async()=>({rows}) }; };
window.sb={ auth:{ getSession:async()=>({data:{session:{access_token:'t'}}}) },
  from:(t)=>({ select:()=>({ in:()=>({ neq:async()=>({data:[]}) }),
    eq:(c,k)=> t==='kind_words' ? ({ eq:()=>({ order:()=>({ limit:async()=>({data:KIND,error:null}) }) }) }) : ({ maybeSingle:async()=>({data:{data: k==='kind_tells'?[]:OVERLAY_DB},error:null}) }) }) }) };
async function persist(key,item){ SAVED.push([key,JSON.parse(JSON.stringify(item))]);
  if(key==='caregiver_overlay'){ const i=OVERLAY_DB.findIndex(o=>o.axiscare_id===item.axiscare_id); if(i>=0) OVERLAY_DB[i]=item; else OVERLAY_DB.push(item); } }
function opEvent(v,o){ EVENTS.push([v,o&&o.summary]); }
const OPS_PEOPLE=[{full_name:'Mary',primary_email:'mary@example.com'},{full_name:'Krystal',primary_email:'krystal@example.com'}];
function opsStaffOptions(sel){ return '<option value="">Unassigned</option>'+OPS_PEOPLE.map(p=>'<option value="'+p.primary_email+'"'+(p.primary_email===sel?' selected':'')+'>'+p.full_name+'</option>').join(''); }
function opsOwnerName(e){ const p=OPS_PEOPLE.find(x=>x.primary_email===e); return p?p.full_name:''; }
function opsDueFromChoice(c,d){ return d+'T23:59:00-06:00'; }
function ccToast(m){ window.TOAST=m; }
function ccIsOwner(){ return true; }
function ocAttrs(ph){ return ' href="tel:'+ph+'"'; }
function openCaregiverProfile(){}
function switchTab(){}
async function prnLoad(){ return {tracks:[]}; }
window.CHK={ VIEW:{ data:{ people:[{axiscare_id:'301',checkins:[{id:'k1',kind:'first_shift',label:'First shift with Carol',sent_at:ymd(-30)+'T14:00:00Z',reply:{at:ymd(-30)+'T15:00:00Z',body:'It was hard, she yelled'},mark:{state:'call'}}]}], links:[] } },
  needsYou:c=>c.mark&&c.mark.state==='call', linkNeeds:()=>false, stateOf:c=>c.mark&&c.mark.state==='call'?'concern':'fine',
  mark:async(id,state)=>{ MARKS.push([id,state]); for(const p of CHK.VIEW.data.people) for(const c of p.checkins) if(c.id===id) c.mark={state}; }, load:async()=>{} };
"""
T = r"""
async()=>{
  const R=[], ok=(n,c,d)=>R.push([c?'PASS':'FAIL',n,c?'':JSON.stringify(d===undefined?'':d).slice(0,600)]);
  const wait=ms=>new Promise(r=>setTimeout(r,ms)), box=()=>document.getElementById('f90Mount'), txt=()=>box().textContent;
  F90.mount(); for(let i=0;i<50&&!F90.ST.people;i++) await wait(40);
  ok('loads four made-up caregivers (the long-ago and the never ones are not read)', F90.ST.people && F90.ST.people.length===4, F90.ST.err);
  const jess=()=>F90.ST.people.find(p=>p.ax==='301');
  ok('Jess: working day 31, a check-in answer flagged for a call comes first', jess().stage==='settle' && jess().why[0][0]==='checkin', jess().why);
  /* open Jess and start a check-in */
  F90.talk('301'); await wait(30);
  ok('the opened view shows the form', !!document.getElementById('f90Form'));
  const form=()=>document.getElementById('f90Form').textContent;
  ok('suggested kind fits her: the day 30 check-in is due', /Day 30/.test(document.querySelector('#f90Form select').selectedOptions[0].textContent), document.querySelector('#f90Form select').value);
  ok('questions built from her: the new client Dan Davis', /first visits with Dan Davis/.test(form()), form());
  ok('each question says why', /Why: New client since/.test(form()));
  ok('check-ins box: first shift done by the text she answered, day 30 due', /After the first shift[^]*Done, text answered/.test(txt()) && /Day 30[^]*Due now/.test(txt()), txt());
  document.querySelector('.f90-save').click(); await wait(20);
  ok('saving with nothing picked says what is missing', /Pick whether you reached them/.test(form()));
  /* a call nobody answered */
  document.querySelector('input[name=reached][value=no]').click(); await wait(20);
  ok('no answer: says it will not count', /does not count as a check-in/.test(form()));
  document.querySelector('.f90-save').click(); await wait(60);
  const t1=OVERLAY_DB.find(o=>o.axiscare_id==='301').f90_talks;
  ok('the attempt is saved on her record, not reached', t1 && t1.length===1 && t1[0].reached===false && t1[0].attempt==='no', t1);
  ok('skills on her record are kept', OVERLAY_DB.find(o=>o.axiscare_id==='301').skills[0]==='Dementia');
  ok('the attempt does not count: day 30 still due, 1 try not counted', /Day 30[^]*Due now · 1 try not counted/.test(txt()), txt());
  ok('the journey shows the attempt as Not counted', /no answer Not counted/.test(txt()), txt());
  ok('no flag was cleared by the attempt', MARKS.length===0);
  /* the real conversation */
  F90.talk('301','day_30'); await wait(30);
  document.querySelector('input[name=reached][value=yes]').click(); await wait(20);
  document.querySelector('input[name=mood][value=concerns]').click();
  document.querySelector('input[name=sched][value=more]').click();
  const hrs=document.querySelector('#f90Form input[type=number]'); hrs.value='32'; hrs.dispatchEvent(new Event('input'));
  const note=document.querySelector('#f90Form textarea'); note.value='Loves Carol. Dog jumps on her. Wants Tue/Thu hours.'; note.dispatchEvent(new Event('input'));
  [...document.querySelectorAll('#f90Form button')].find(b=>/Add a commitment/.test(b.textContent)).click(); await wait(20);
  const row=document.querySelector('.f90-crow');
  row.querySelector('input').value='Ask the family to keep the dog in'; row.querySelector('input').dispatchEvent(new Event('input'));
  row.querySelector('select').value=''; row.querySelector('select').dispatchEvent(new Event('change'));
  document.querySelector('.f90-save').click(); await wait(30);
  ok('a commitment without an owner is refused', /Pick who owns each commitment/.test(form()), form());
  row.querySelector('select').value='krystal@example.com'; row.querySelector('select').dispatchEvent(new Event('change'));
  document.querySelector('.f90-save').click(); await wait(80);
  ok('form closes after saving', !document.getElementById('f90Form'), txt().slice(0,300));
  const card=SAVED.find(s=>s[0]==='ops_items');
  ok('the commitment is a My Work card for Krystal, due in 7 days, linked to Jess', card && card[1].kind==='request' && card[1].owner==='krystal@example.com' && card[1].owner_name==='Krystal' && card[1].f90_ax==='301' && /^\d{4}-\d\d-\d\d/.test(card[1].due) && card[1].status==='open', card);
  const talks=OVERLAY_DB.find(o=>o.axiscare_id==='301').f90_talks, t2=talks[1];
  ok('the conversation is saved with her: reached, mood, schedule, hours, note, and the card id', t2 && t2.reached && t2.mood==='concerns' && t2.sched==='more' && t2.hours===32 && /Dog jumps/.test(t2.note) && t2.commits[0]===card[1].id && t2.kind==='day_30', t2);
  const av=SAVED.find(s=>s[0]==='caregiver_availability');
  ok('hours they want go into the availability record, marked from the office', av && av[1].target_hours===32 && av[1].hours_source==='office' && av[1].hours_by==='mary@example.com', av);
  ok('the reply that needed a call is marked Called in the check-in program', MARKS.length===1 && MARKS[0][0]==='k1' && MARKS[0][1]==='called', MARKS);
  ok('day 30 is done by the conversation', /Day 30[^]*Done, conversation/.test(txt()), txt());
  ok('our commitments shows it open, Krystal, due date', /Our commitments to Jess[^]*Ask the family to keep the dog in[^]*Krystal ·[^]*Open/.test(txt()), txt());
  ok('the journey shows the conversation and its commitment', /Day 30 with Mary: a few concerns, wants more hours, wants 32 h[^]*Dog jumps on her[^]*1 commitment on My Work/.test(txt()), txt());
  ok('a toast says it saved and where the commitment went', /Commitments are on My Work/.test(window.TOAST||''), window.TOAST);
  /* the card is checked off on My Work, late: it shows as kept, late */
  card[1].status='done'; card[1].closed_at=new Date(Date.now()+9*864e5).toISOString(); DATA.ops_items=[card[1]]; F90.redraw(); await wait(20);
  ok('checked off on My Work after the due date shows Done, days late', /Done [A-Z][a-z]{2} \d+, \d+ days late/.test(txt()), txt());
  /* next time, the open questions remember */
  card[1].status='open'; delete card[1].closed_at; F90.redraw(); F90.talk('301','other'); await wait(20);
  ok('next check-in asks about the open commitment and what she said last time', /Last time you asked for "Ask the family to keep the dog in"/.test(form()) && /Last time \([A-Z][a-z]{2} \d+\) you said: "Loves Carol/.test(form()), form());
  F90T.close(); await wait(10);
  document.querySelector('[data-shot]') ; await wait(10);
  /* paused */
  F90.open('303'); await wait(10); F90T.status('303'); await wait(10);
  document.querySelector('input[name=st][value=paused]').click(); await wait(10);
  document.querySelector('.f90-save').click(); await wait(20);
  ok('paused needs a return date', /Pick the date they are back/.test(document.getElementById('f90Form').textContent));
  const d=document.querySelector('#f90Form input[type=date]'); d.value=new Date(Date.now()+14*864e5).toLocaleDateString('en-CA',{timeZone:'America/Chicago'}); d.dispatchEvent(new Event('change'));
  document.querySelector('#f90Form select').value='Health or surgery'; document.querySelector('#f90Form select').dispatchEvent(new Event('change'));
  document.querySelector('.f90-save').click(); await wait(60);
  const pat=()=>F90.ST.people.find(p=>p.ax==='303');
  ok('paused: saved on his record with the reason, pill says until when', OVERLAY_DB.find(o=>o.axiscare_id==='303').f90_status.state==='paused' && /Paused until/.test(txt()), OVERLAY_DB.find(o=>o.axiscare_id==='303'));
  ok('paused: no flags, no action', pat().why.length===0 && F90.action(pat())===null);
  /* withdrew */
  F90T.status('302'); F90.open('302'); F90T.status('302'); await wait(10);
  document.querySelector('input[name=st][value=withdrew]').click(); await wait(10);
  document.querySelector('#f90Form select').value='Took another job'; document.querySelector('#f90Form select').dispatchEvent(new Event('change'));
  document.querySelector('.f90-save').click(); await wait(60);
  F90.open(''); await wait(10);
  ok('withdrew: off the cards, listed below with the reason', ![...document.querySelectorAll('.f90-nm')].some(e=>/Wanda/.test(e.textContent)) && /Withdrew or left before day 90 · 1/.test(txt()) && /Took another job/.test(txt()), txt());
  ok('every save left an activity line', EVENTS.filter(e=>e[0]==='caregiver_checkin').length===4 && EVENTS.some(e=>e[0]==='item_created'), EVENTS);
  /* phase 3: made it to 90 */
  await wait(80);
  const ang=OVERLAY_DB.find(o=>o.axiscare_id==='304');
  ok('graduation record kept on her caregiver record, once', ang && ang.f90_graduated && ang.f90_graduated.visits===3 && ang.f90_graduated.hours===12 && ang.f90_graduated.first_shift===VISITS.find(v=>v.caregiver_id==='304').date, ang);
  ok('the graduation record went through the caregiver record save, not a new key', SAVED.filter(s=>s[0]==='caregiver_overlay' && s[1].axiscare_id==='304').length===1);
  F90.open(''); F90.pick('grad'); await wait(20);
  ok('Made it to 90 tile counts her and the graduate kept from long ago', /2Made it to 90/.test(document.querySelector('.f90-stages').textContent), document.querySelector('.f90-stages').textContent);
  const gc=document.querySelector('.f90-grad');
  ok('milestone card: visits, hours, current clients', gc && /3visits completed/.test(gc.textContent) && /12hours of care/.test(gc.textContent) && /1current client/.test(gc.textContent) && /Eve Client/.test(gc.textContent), gc && gc.textContent);
  ok('milestone card: schedule not asked yet, family words', /Schedule: not asked yet/.test(gc.textContent) && /She treats Mom like her own mother/.test(gc.textContent), gc.textContent);
  ok('day 90 check-in is the button while it is due', /Day 90 check-in/.test(gc.textContent));
  ok('gallery shows both, the long-ago one from her kept record', /🎓 Made it to 90 · 2/.test(txt()) && document.querySelectorAll('.f90-gal > div').length===2 && /Olive O./.test(txt()));
  ok('she is not on the First 90 cards any more', (F90.pick('all'), ![...document.querySelectorAll('.f90-card:not(.f90-grad) .f90-nm')].some(e=>/Angela/.test(e.textContent))));
  F90.open('304'); await wait(20);
  ok('her journey is kept, with the handoff to the regular check-ins', /Graduated from First 90 on/.test(txt()) && /check-in program sends their form every 3 months/.test(txt()) && /First completed shift with Eve Client/.test(txt()) && /Made it to 90/.test(txt()), txt());
  ok('family words are on the journey from Kind Words', /She treats Mom like her own mother[^]*Kind Words/.test(txt()));
  F90.open('');
  /* on their ongoing profile */
  const pf=(ax)=>{ const d=document.createElement('div'); d.innerHTML=F90.profileHtml(ax); return d.textContent; };
  ok('profile, in First 90: the same check-ins, commitments and journey, with Log a check-in', /Log a check-in/.test(pf('301')) && /Check-ins/.test(pf('301')) && /Our commitments to Jess/.test(pf('301')) && /First 90 journey/.test(pf('301')), pf('301'));
  ok('profile, graduated: the Made it to 90 card and the handoff', /Made it to 90/.test(pf('304')) && /Graduated from First 90 on/.test(pf('304')) && /every 3 months/.test(pf('304')), pf('304'));
  ok('profile, graduated long ago: the record kept with them', /Made it to 90 on Apr 10/.test(pf('305')) && /64visits completed/.test(pf('305')) && /410hours of care/.test(pf('305')), pf('305'));
  ok('profile, long ago: conversations kept, with the attempt not counted', /Day 60 with Mary: going great/.test(pf('305')) && /Loves her clients/.test(pf('305')) && /Day 30: no answer Not counted/.test(pf('305')), pf('305'));
  ok('profile, never in First 90: says so plainly', /Not part of First 90/.test(pf('306')), pf('306'));
  const host=document.createElement('div'); host.id='cgdF90'; host.dataset.ax='301'; document.body.appendChild(host); F90.render(); await wait(10);
  ok('the profile section redraws with the tab', /First 90 journey/.test(host.textContent)); host.remove();
  ok('nothing private is read: no owner tables touched', !/owner/.test(JSON.stringify(SAVED.map(s=>s[0]))));
  return R;
}"""
PAGE = '<!doctype html><html><head><meta charset="utf-8"><style>:root{--navy:#0D365F;--border:#E4E1D8;--text-muted:#55677a}body{font-family:-apple-system,sans-serif;padding:16px;background:#F7F4EE}.fb{border:1px solid #ccc;background:#fff;border-radius:6px;padding:4px 10px;font:inherit;font-size:13px}.field-note{font-size:12.5px;color:#55677a}</style></head><body><span id="syncPill">Synced</span><div id="f90Mount"></div></body></html>'
with sync_playwright() as pw:
    b = pw.chromium.launch(); pg = b.new_page(viewport={'width': 1000, 'height': 900})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.route('http://hub.test/', lambda r: r.fulfill(status=200, content_type='text/html', body=PAGE))
    pg.goto('http://hub.test/')
    pg.add_script_tag(content=SETUP); pg.add_script_tag(content=TALK); pg.add_script_tag(content=TAB)
    R = pg.evaluate(T)
    pg.evaluate("()=>{ F90.open('301'); F90.talk('301','day_30'); document.querySelector('input[name=reached][value=yes]').click(); }")
    pg.wait_for_timeout(100)
    pg.screenshot(path=os.path.join(OUT, 'first90_checkin.png'), full_page=True)
    pg.evaluate("()=>{ F90T.close(); F90.open(''); F90.pick('grad'); }")
    pg.wait_for_timeout(100)
    pg.screenshot(path=os.path.join(OUT, 'first90_made_it.png'), full_page=True)
    R.append(['PASS' if not errs else 'FAIL', 'no page errors', errs[:3]]); b.close()
for s_, n, d in R: print(s_, '·', n, '' if s_ == 'PASS' else d)
print(sum(r[0] == 'PASS' for r in R), '/', len(R))
sys.exit(0 if all(r[0] == 'PASS' for r in R) else 1)
