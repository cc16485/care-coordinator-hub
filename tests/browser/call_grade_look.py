"""Call coaching (call-grade.js, 2026-12-01, her mockup YXtVmvRDKySYHcwbisMhU9 and "Yes, build it"): the six checks on each call
with a family on the lead page, no letter grade, the owner's change and Call of the Week, the coaching page (owner: everyone side by
side; a coordinator: her own), the switches. The real page, offline, made-up people only, page clock pinned (clock_pin.py). The
database is faked: the rows a coordinator may read are decided by the database itself, not here.
(python3 tests/browser/call_grade_look.py; CG_SHOTS=<folder> saves screenshots too)"""
import os, re, sys, mimetypes
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
SHOTS = os.environ.get('CG_SHOTS', '')
STUB = re.search(r'STUB = r"""(.*?)"""', open(os.path.join(HERE, 'lead_table_look.py')).read(), re.S).group(1)
EXTRA = r"""
(()=>{
  const W=window, H=3600e3, D=24*H, ago=ms=>new Date(Date.now()-ms).toISOString();
  W.__log.sms=[]; W.commsCall=async(b)=>{ W.__log.sms.push(JSON.parse(JSON.stringify(Object.assign({ to:(commsLead||{}).phone }, b)))); return { status:'sent' }; };
  DATA.coordinator_staff=[{ email:'kry@mo-care.com', name:'Krystal Land' }, { email:'mar@mo-care.com', name:'Mary Example' }, { email:'sam@mo-care.com', name:'Samantha T' }];
  DATA.ops_settings={ lead_shifts:{ live:true, people:[{ name:'Krystal', start:'06:00', end:'12:00', days:[1,2,3,4,5] }, { name:'Mary', start:'12:00', end:'17:00', days:[1,2,3,4,5] }] } };
  const vm=(ms,o)=>Object.assign({ at:ago(ms), channel:'call', direction:'out', actor:'human', outcome:'voicemail', by:'kry@mo-care.com' }, o||{});
  DATA.leads=[
    { id:'K1', first_name:'Dana', last_name:'Example', phone:'4175550201', email:'dana@example.com', source:'Website', status:'New', assigned_coordinator:'Krystal', created_at:ago(2*D),
      why_called:'Care for her dad after a hospital stay.', contact_events:[{ at:ago(2*D), channel:'web', direction:'in', actor:'family', outcome:'inquiry' }, vm(2*D-H)] },
    { id:'K2', first_name:'', last_name:'', phone:'4175550202', source:'Phone', status:'Contacted', assigned_coordinator:'Krystal', created_at:ago(3*D), first_human_contact_at:ago(3*D),
      interest_notes:'Overnight care for a 95-year-old on hospice.', contact_events:[vm(3*D, { outcome:'connected', channel:'call', direction:'in', actor:'family' })],
      call_ended:{ words:'She was gathering prices to talk over with her family.', from:'Oct 4 call' },
      contact_wish:{ how:'text', start:'09:00', end:'17:00', said:'text me, I am at work', from:'Oct 4 call', by:'hub' }, lead_temp:{ v:'hot', by:'hub' } },
    { id:'M1', first_name:'Lee', last_name:'Sample', phone:'4175550203', source:'Website', status:'Contacted', assigned_coordinator:'Mary', created_at:ago(9*D), first_human_contact_at:ago(9*D),
      client_first_name:'Rose', interest_notes:'Mom has dementia.', our_promise:{ words:'to call back after the hearing', done:false, from:'Sep 28 call' },
      contact_events:[vm(9*D, { outcome:'connected' })], close_suggest:{ key:'price', said:'we cannot afford it', from:'Oct 6 call' } },
    { id:'M2', first_name:'Pat', last_name:'Gone', phone:'4175550204', source:'Phone', status:'Lost', lost_reason:'Hospice or passed away', lost_reason_key:'hospice_deceased', assigned_coordinator:'Mary', created_at:ago(5*D),
      hub_closed:{ key:'hospice_deceased', said:'he passed away last week', from:'Oct 6 call', prev_status:'Contacted' }, contact_events:[] }
  ];
  try{ localStorage.removeItem('ltuPreview'); }catch(e){}
})();
"""

GRADES = r"""
(()=>{
  const W=window, ago=ms=>new Date(Date.now()-ms).toISOString(), H=3600e3;
  const ck=(st)=>['why_now','heard_about_us','story_first','real_picture','price_plan','next_step','send_info','follow_up_ok'].map((k,i)=>({ key:k, status:st[i], quote:st[i]==='yes'||st[i]==='partly'?'Coordinator: "What made today the day you reached out?" Family: "Mom fell Sunday."':'', note:st[i]==='missed'?'Not asked.':'' }));
  W.__grades=[
    { message_id:'g1', lead_id:'K2', status:'graded', staff:'kry@mo-care.com', staff_name:'Krystal', msg_at:ago(5*H), seconds:840, direction:'outbound', checks:ck(['yes','yes','yes','partly','na','missed','yes','na']),
      talk_share:0.41, next_step:'visit_booked', next_step_words:'Home visit Thu, Oct 8, 10:00 AM', stall:{ key:'family_decision', said:'My brother keeps saying she is fine.' },
      strength:'You asked what made today the day, then let her talk.', tip:{ check:'real_picture', words:'"Will your brother want a say in this?"', why:'So the visit is not the first he hears of it.' }, owner_checks:null, starred:false },
    { message_id:'g2', lead_id:'M1', status:'graded', staff:'mar@mo-care.com', staff_name:'Mary', msg_at:ago(26*H), seconds:420, direction:'inbound', checks:ck(['missed','missed','missed','partly','yes','missed','yes','partly']),
      talk_share:0.68, next_step:'none', stall:{ key:'price', said:'That is more than we thought.' }, strength:'You were honest about price.', tip:{ check:'why_now', words:'"What made today the day you reached out?"' }, owner_checks:null, starred:false } ];
  W.__rpc=[];
  (0,eval)(`sb={ from:(t)=>{ const st={ f:{} }; const p={ select(){return p;}, eq(k,v){ st.f[k]=v; return p;}, gte(){return p;}, in(){return p;}, not(){return p;}, is(){return p;}, order(){return p;}, limit(){return p;},
      then(a,b){ const rows=t==='call_grades'?window.__grades.filter(g=>Object.keys(st.f).every(k=>String(g[k])===String(st.f[k]))):[]; return Promise.resolve({ data:JSON.parse(JSON.stringify(rows)), error:null }).then(a,b); } }; return p; },
    rpc:async(fn,a)=>{ window.__rpc.push([fn,a]); const g=window.__grades.find(x=>x.message_id===a.p_message_id);
      if(fn==='call_grade_owner_set'&&g){ g.owner_checks=(g.owner_checks||[]).filter(x=>x.key!==a.p_key).concat(a.p_status?[{ key:a.p_key, status:a.p_status, note:a.p_note||'' }]:[]); g.owner_at=new Date().toISOString(); }
      if(fn==='call_grade_star'&&g) g.starred=a.p_star; return { data:true, error:null }; },
    functions:{ invoke:async()=>({data:null,error:null}) }, auth:{ getSession:async()=>({data:{session:{access_token:'t'}}}) } };`);
  W.__owner=true; W.ccIsOwner=()=>W.__owner; W.ccActor=()=>W.__owner?{ name:'Samantha T', email:'sam@mo-care.com' }:{ name:'Krystal Land', email:'kry@mo-care.com' };
  try{ localStorage.removeItem('cgPreview'); }catch(e){}
})();
"""
T = r"""
async()=>{
  const R=[], ok=(n,c,d)=>R.push([c?'PASS':'FAIL',n,c?'':JSON.stringify(d===undefined?'':d).slice(0,700)]); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const $=id=>document.getElementById(id), txt=id=>(($(id)||{}).textContent||'');
  document.getElementById('appScreen').classList.add('on'); document.getElementById('signinScreen').style.display='none';
  DATA.ops_settings.lead_touches_live=true;
  switchTab('leadsstarts'); await sleep(200); renderLeadsStarts(); await sleep(200);
  ok('off · an owner sees "Preview call coaching" on the touches list', /Preview call coaching \(only you\)/.test(txt('ltuBox')), txt('ltuBox').slice(0,300));
  window.__realOpen('K2','summary'); await sleep(900);
  ok('off · nothing on the lead page', !/Call coaching/.test(txt('lwHost')));
  CallGrade.preview(true); await sleep(200); window.__realOpen('K2','summary'); await sleep(900);
  const h=txt('lwHost');
  ok('preview · the call on the lead page: who, the checks count, marked as owner preview', /Call coaching/.test(h) && /Call with Krystal/.test(h) && /4 of 6 checks/.test(h) && /1 partly, 1 missed/.test(h) && /Only you see this/.test(h), h.slice(0,600));
  ok('no letter grade anywhere', !!document.querySelector('.ccg-card') && !/Grade [A-F]\b|>[A-F][+-]?</.test(document.querySelector('.ccg-card').innerHTML), {on:CallGrade.on(), cache:JSON.stringify(CallGrade._cache).slice(0,300), owner:ccIsOwner(), pv:localStorage.getItem('cgPreview')});
  ok('eight checks with their pills and the words that earned them', document.querySelectorAll('.ccg-call[open] .ccg-row').length===8 && /What made today the day/.test(h) && /Missed/.test(h) && /n\/a/.test(h));
  ok('who talked, the next step, what held them back', /Krystal 41%/.test(h) && /the family 59%/.test(h) && /Home visit Thu, Oct 8, 10:00 AM/.test(h) && /need to talk to my family/.test(h) && /My brother keeps saying/.test(h));
  ok('what went well and one thing to try, with the exact words', /What went well/.test(h) && /One thing to try next time/.test(h) && /Will your brother want a say in this/.test(h));
  const chg=[...document.querySelectorAll('.ccg-call[open] button.linklike')].find(b=>/change/.test(b.textContent));
  CallGrade.change('g1','story_first',chg); await sleep(100);
  $('ccgSt').value='partly'; $('ccgNote').value='She pitched before the story.'; $('ccgGo').click(); await sleep(400);
  const rp=window.__rpc.find(r=>r[0]==='call_grade_owner_set');
  ok('owner · change a check: saved with her note', rp && rp[1].p_message_id==='g1' && rp[1].p_key==='story_first' && rp[1].p_status==='partly' && /pitched/.test(rp[1].p_note), window.__rpc);
  window.__realOpen('K2','summary'); await sleep(900);
  ok('owner · her change shows on the call and counts', /Samantha changed this from Yes: She pitched before the story/.test(txt('lwHost')) && /3 of 6 checks/.test(txt('lwHost')), txt('lwHost').slice(0,700));
  await CallGrade.star('g1', true, null); await sleep(400);
  ok('owner · Call of the Week', window.__rpc.some(r=>r[0]==='call_grade_star' && r[1].p_star===true));
  switchTab('leadsstarts'); renderLeadsStarts(); await sleep(200);
  ok('owner · "Call coaching" on the touches list', /Call coaching/.test(txt('ltuBox')));
  await CallGrade.open(); await sleep(300);
  const m=txt('ccgModal');
  ok('page · Krystal and Mary side by side, booked, who talked, each one\'s focus', /Krystal/.test(m) && /Mary/.test(m) && /home visits booked/.test(m) && /68%/.test(m) && /A focus shows once a check has come up on two calls/.test(m), m.slice(0,800));
  ok('page · the six checks table, where calls stall, teach the coach, Call of the Week, the switches', /The eight checks, side by side/.test(m) && /Where calls stall/.test(m) && /Price/.test(m) && /Teach the coach your standard/.test(m) && /1 of 5 calls reviewed/.test(m) && /Call of the Week/.test(m) && /Grade calls, only you see them/.test(m) && /Show each coordinator her own checks/.test(m) && /Friday coaching email/.test(m), m.slice(0,1500));
  const cb=[...document.querySelectorAll('#ccgModal input[type=checkbox]')][1]; cb.checked=true; await CallGrade.toggle('call_grade_live', cb); await sleep(300);
  ok('switch · grading on, with a start 14 days back so the last two weeks get checks', DATA.ops_settings.call_grade_live===true && !!DATA.ops_settings.call_grade_since && (Date.now()-Date.parse(DATA.ops_settings.call_grade_since))>13*864e5, DATA.ops_settings);
  CallGrade.close();
  // a coordinator: her own page, no change buttons
  window.__owner=false; window.__grades=window.__grades.filter(g=>g.staff==='kry@mo-care.com');
  switchTab('leadsstarts'); renderLeadsStarts(); await sleep(200);
  ok('coordinator · "My call checks" on her list', /My call checks/.test(txt('ltuBox')), txt('ltuBox').slice(0,300));
  Object.keys(CallGrade._cache).forEach(k=>delete CallGrade._cache[k]); window.__realOpen('K2','summary'); await sleep(900);
  ok('coordinator · sees her call, no change buttons, says she sees her own', /Call with Krystal/.test(txt('lwHost')) && !document.querySelector('.ccg-card button.linklike') && /You see your own calls/.test(txt('lwHost')) && !/Only you see this/.test(txt('lwHost')), txt('lwHost').slice(0,500));
  await CallGrade.open(); await sleep(300);
  ok('coordinator · her page: her own calls, no switches or side by side', /My call checks/.test(txt('ccgModal')) && !/Switches/.test(txt('ccgModal')) && !/Mary/.test(txt('ccgModal')), txt('ccgModal').slice(0,500));
  // the trial switch: the owner sees checks without the preview link, coordinators do not
  window.__owner=true; try{ localStorage.removeItem('cgPreview'); }catch(e){} DATA.ops_settings.call_grade_live=false; DATA.ops_settings.call_grade_trial=true;
  ok('trial · the owner sees call coaching without previewing', CallGrade.on());
  window.__owner=false;
  ok('trial · a coordinator does not see it yet', !CallGrade.on());
  return R;
}
"""

def serve(route):
    path = route.request.url.split('://', 1)[1].split('/', 1)[1].split('?')[0] or 'index.html'
    f = os.path.join(ROOT, path)
    if os.path.isfile(f):
        route.fulfill(path=f, content_type=mimetypes.guess_type(f)[0] or 'application/octet-stream')
    else:
        route.fulfill(status=404, body='')
sys.path.insert(0, HERE)
from clock_pin import pin
with sync_playwright() as pw:
    b = pw.chromium.launch(); R = []
    for name, size in (('desktop', {'width': 1360, 'height': 1000}), ('phone', {'width': 390, 'height': 844})):
        pg = b.new_page(viewport=size); pin(pg)
        pg.route('**/*', lambda r: serve(r) if r.request.url.startswith('http://hub.test/') else (r.abort() if 'supabase.co' in r.request.url else r.continue_()))
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        pg.goto('http://hub.test/index.html?proof=callgrade-' + name); pg.wait_for_timeout(1500)
        pg.evaluate("()=>{ window.__realOpen=openLeadProfile; }")
        pg.evaluate('s=>(0,eval)(s)', STUB); pg.evaluate('s=>(0,eval)(s)', EXTRA); pg.evaluate('s=>(0,eval)(s)', GRADES)
        r = pg.evaluate(T); r.append(['PASS' if not errs else 'FAIL', 'no page errors', errs[:3]])
        R += [[a, name + ': ' + n, d] for a, n, d in r]
        if SHOTS:
            os.makedirs(SHOTS, exist_ok=True)
            pg.evaluate("()=>{ window.__owner=true; CallGrade.close(); window.__realOpen('K2','summary'); }"); pg.wait_for_timeout(1200)
            pg.evaluate("()=>{ const c=document.querySelector('.ccg-card'); if(c) c.scrollIntoView(); }"); pg.wait_for_timeout(300)
            pg.screenshot(path=os.path.join(SHOTS, 'call-grade-lead-' + name + '.png'), full_page=False)
            pg.evaluate("()=>{ CallGrade.open(); }"); pg.wait_for_timeout(600)
            pg.screenshot(path=os.path.join(SHOTS, 'call-grade-' + name + '.png'), full_page=False)
        pg.close()
    b.close()
for s_, n, d in R: print(s_, '·', n, '' if s_ == 'PASS' else d)
print(sum(r[0] == 'PASS' for r in R), '/', len(R))
