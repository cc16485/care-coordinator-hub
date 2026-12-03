"""Monday huddle and Friday wrap-up in Team Meetings (2026-12-02, Samantha's "Yes, build it"). The real Hub page, offline:
files are served from this folder through the browser (no server), every Supabase read is answered from an in-memory
copy, huddle-week answers with fake AxisCare numbers, and every save lands in memory. Nothing reaches the live Hub and
nobody is texted or emailed. python3 tests/browser/meeting_huddle_look.py"""
import os, mimetypes
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))) + '/'
HUB = open(ROOT + 'index.html').read()
SB = open(ROOT + 'standup-board.js').read()
MH = open(ROOT + 'meeting-huddle.js').read()

STUB = r"""
(()=>{
  const W=window, ymd=d=>new Date(Date.now()+d*864e5).toLocaleDateString('en-CA',{timeZone:'America/Chicago'});
  W.__log={ writes:[], fn:[], toasts:[] };
  const K='kim@office.test', M='mia@office.test';
  W.__store={ standup_notes:[
      { id:'c_tick', summary:'Talk with Ana about weekends', category:'Meeting action', assigned_to_email:K, status:'open', created_at:new Date(Date.now()-5*864e5).toISOString(), measure:{ kind:'tick' } },
      { id:'c_cover', summary:'Cover the Sunday evening visits for Dot', category:'Meeting action', assigned_to_email:K, status:'open', created_at:new Date(Date.now()-5*864e5).toISOString(), measure:{ kind:'cover_client', target_id:'41', baseline:3 } },
      { id:'c_first', summary:'First shift for Fay', category:'Meeting action', assigned_to_email:M, status:'open', created_at:new Date(Date.now()-5*864e5).toISOString(), measure:{ kind:'first_shift', target_id:'700' } },
      { id:'plain', summary:'Not a commitment', category:'General', status:'open' } ],
    team_meetings:[], ops_settings:{ team_video_room:{ room_name:'CaringCompanions-Team-test1234' } } };
  const clone=x=>JSON.parse(JSON.stringify(x));
  const APPL=[ { status:'new', created_at:ymd(-3)+'T10:00:00', first_name:'A' }, { status:'offer', created_at:ymd(-20)+'T10:00:00', offer_sent_at:ymd(-3)+'T10:00:00', first_name:'B' },
    { status:'hired', created_at:ymd(-30)+'T10:00:00', hired_at:ymd(-10)+'T10:00:00', axiscare_id:700, first_name:'Fay' },
    { status:'hired', created_at:ymd(-9)+'T10:00:00', hired_at:ymd(-4)+'T10:00:00', first_name:'Gil', last_name:'Waiting' },
    { status:'hired', created_at:ymd(-20)+'T10:00:00', hired_at:ymd(-15)+'T10:00:00', first_name:'Ada', last_name:'Test' } ];
  function q(table){
    const st={ key:null };
    const res=(one)=>{
      if(table==='app_data') return { data: W.__store[st.key]!==undefined ? { data: clone(W.__store[st.key]) } : null, error:null };
      if(table==='kind_words') return { data:[{ quote:'Ana was so patient with Mom', who:'Keith', about:'Ana Care', status:'suggested', created_at:new Date().toISOString() }], error:null };
      if(table==='job_applicants') return W.__noApplicants ? { data:null, error:{ message:'no' } } : { data: clone(APPL), error:null };
      return { data: one?null:[], error:null }; };
    const p=new Proxy(function(){}, { get(_,k){
      if(k==='then') return (a,b)=>Promise.resolve(res(false)).then(a,b);
      if(k==='maybeSingle'||k==='single') return ()=>Promise.resolve(res(true));
      return (...args)=>{ if(k==='eq'&&args[0]==='key') st.key=args[1]; return p; }; } });
    return p;
  }
  (0,eval)("sb={ from:(t)=>window.__q(t), rpc:()=>Promise.resolve({data:null,error:null}), auth:{ getSession:async()=>({data:{session:{access_token:'t'}}}), getUser:async()=>({data:{user:null}}) } }");
  W.__q=q;
  W.persist=async(k,item)=>{ W.__log.writes.push(k+':'+item.id); const a=W.__store[k]=W.__store[k]||[]; const i=a.findIndex(x=>x.id===item.id); const c=clone(item); if(i>=0) a[i]=c; else a.push(c); };
  W.ccActor=()=>({ email:K, name:'Kim Office' });
  W.roleEveryone=()=>[{ email:K, name:'Kim Office', shift:'day' },{ email:M, name:'Mia Office' },{ email:'owner@office.test', name:'Owner Test', shift:'manager' },{ email:'eve@office.test', name:'Evening Desk', shift:'evening' }];
  W.ccToast=(m)=>W.__log.toasts.push(m);
  W.tmVideo=()=>{ W.__video=(W.__video||0)+1; };
  const wk=(o)=>Object.assign({ visits:0, covered:0, open:0, covered_pct:null, hours:0, active_clients:0, by_caregiver:[], over_40:[], open_list:[], checks:{ caregivers:{}, clients:{} } }, o);
  W.fetch=async(u,init)=>{
    const body=JSON.parse((init&&init.body)||'{}'); W.__log.fn.push(String(u)+' '+body.from+'..'+body.to);
    if(!/huddle-week/.test(String(u))) return new Response('{}',{status:200});
    if(W.__axisDown) return new Response(JSON.stringify({ ok:false, error:'AxisCare is not connected on this project.' }),{status:200});
    const days=(Date.parse(body.to)-Date.parse(body.from))/864e5;
    let week;
    if(body.caregiver_ids||body.client_ids){ const cg={}; (body.caregiver_ids||[]).forEach(i=>cg[i]={ visits: i==='700'?1:0, clocked: i==='700'?1:0 }); week=wk({ checks:{ caregivers:cg, clients:{} } }); }
    else if(days===13) week=wk({ visits:60, covered:57, open:3, covered_pct:95, open_list:[{ date:ymd(3), start:ymd(3)+' 16:00:00', end:ymd(3)+' 20:00:00', client_id:'41', client:'Dot Demo' },{ date:ymd(5), start:ymd(5)+' 08:00:00', end:'', client_id:'27', client:'Eve Example' },{ date:ymd(10), start:ymd(10)+' 22:00:00', end:ymd(11)+' 06:00:00', client_id:'41', client:'Dot Demo' }] });
    else if(days===2) week=wk({ visits:42, covered:41, open:1, covered_pct:97.6, open_list:[{ date:ymd(2), start:ymd(2)+' 16:00:00', end:ymd(2)+' 20:00:00', client_id:'41', client:'Dot Demo' }], by_caregiver:[{ id:'55', name:'Shaky Caregiver', hours:8, visits:1 }] });
    else week=wk({ visits:120, covered:118, open:2, covered_pct:98.3, hours: body.from<ymd(-13)?520.4:532.37, live_in_hours: body.from<ymd(-13)?0:144.2, active_clients:24, over_40:[{ id:'619', name:'Ada Test', hours:46 }], by_caregiver:[{ id:'619', name:'Ada Test', hours:46, visits:11 }] });
    return new Response(JSON.stringify({ ok:true, from:body.from, to:body.to, week }),{status:200});
  };
  W.__DATA_FAKE=({ leads:[ { id:'l1', status:'New', created_at:ymd(-4)+'T09:00:00', first_human_attempt_at:ymd(-4)+'T11:00:00', client_name:'Late Lead', follow_up_due:ymd(-2), lead_temp:'warm', assessment_at:new Date(Date.now()+2*864e5).toLocaleString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/Chicago'}) },
      { id:'l2', status:'Lost', lost_at:ymd(-8)+'T10:00:00', client_name:'Gone Family', lost_reason:'price' }, { id:'l3', status:'Contacted', desired_start:ymd(4), axiscare_client_id:301, client_name:'Family Test', said_yes_at:ymd(-3)+'T10:00:00', assigned_coordinator:'Kim' },
      { id:'l4', status:'Contacted', client_name:'Hot Lead', lead_temp:{ v:'hot', by:'kim@office.test' }, created_at:ymd(-1)+'T09:00:00', first_human_attempt_at:ymd(-1)+'T09:03:00', first_human_contact_at:ymd(-1)+'T09:03:00', last_contacted_at:ymd(-1)+'T09:00:00', contact_events:[1,2] }, { id:'l5', status:'Converted', converted_at:ymd(-9)+'T09:00:00', client_name:'Started Family' } ],
    attendance_events:[ { type:'callin', shift_date:ymd(-6), axiscare_caregiver_id:'55' }, { type:'callin', shift_date:ymd(-12), axiscare_caregiver_id:'55' }, { type:'tardy', shift_date:ymd(-5) } ],
    ops_items:[ { id:'o1', status:'open', kind:'client_issue', about:'Family worried about meals' } ] });
  (0,eval)('Object.assign(DATA, window.__DATA_FAKE)');
})();
"""

T = r"""
async(kind)=>{
  const R=[], ok=(n,c,d)=>R.push([c?'PASS':'FAIL',kind+': '+n,c?'':JSON.stringify(d===undefined?'':d).slice(0,500)]); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const $=s=>document.querySelector(s), txt=()=>($('#mhView')||{}).innerText||'';
  ok('meeting-huddle.js loaded', !!window.MH && typeof MH.open==='function');
  { const w0=MH.T.windows('monday').week[0], A=MH.T.add;   /* attendance inside last week whatever weekday the test runs */
    (0,eval)("DATA.attendance_events=[{ type:'callin', shift_date:'"+A(w0,1)+"', axiscare_caregiver_id:'55' }, { type:'callin', shift_date:'"+A(w0,2)+"', axiscare_caregiver_id:'55' }, { type:'tardy', shift_date:'"+A(w0,3)+"' }]"); }
  { const ww=MH.T.windows(kind).week; const mid=MH.T.add(ww[0],1)+'T15:00:00Z';
    (0,eval)("DATA.coverage_cases=[{ id:'cc1', status:'resolved', covered_by:'Bea Sample', resolved_at:'"+mid+"', resolved_by:'kim@office.test' },{ id:'cc2', status:'resolved', covered_by:'Bea Sample', resolved_at:'"+mid+"' },{ id:'cc3', status:'open' }]");
    const l5=DATA.leads.find(l=>l.id==='l5'); if(l5) l5.converted_at=mid; }
  await MH.open(kind); await sleep(150);
  ok('the meeting view opens', !!$('#mhView'), txt().slice(0,200));
  ok('Join video opens the team room button', (()=>{ const b=[...document.querySelectorAll('#mhView button')].find(x=>x.textContent==='Join video'); if(!b) return false; b.click(); return window.__video===1; })());
  ok('commitments show, and a plain Stand-Up item does not', /Talk with Ana/.test(txt()) && /Cover the Sunday evening/.test(txt()) && !/Not a commitment/.test(txt()), txt().slice(0,800));
  ok('first shift worked = Done', /First shift for Fay[\s\S]{0,200}worked a visit/.test(txt()) , txt().slice(0,900));
  ok('cover the client: still 2 open of 3 = Partly', /2 open, was 3/.test(txt()) && /Partly/.test(txt()), txt().slice(0,600));
  ok('no em dash anywhere on the screen', !/—/.test(txt()));
  ok('wins come first: started care, shifts covered with who to thank, kind words', /(Wins to celebrate|Wins this week)[\s\S]{0,40}Started[\s\S]{0,20}Started care: Started Family/.test(txt()) && /2 open shifts covered · thank Bea \(2\)/.test(txt()) && /"Ana was so patient with Mom" \(Keith\) about Ana Care/.test(txt()), txt().slice(0,900));
  if(kind==='monday'){
    ok('last week tiles: hours rounded, clients, covered, call-offs', /Hours of care\s*532\b/.test(txt()) && /24/.test(txt()) && /98\.3%/.test(txt()) && /2 · 1/.test(txt()) && !/532\.37/.test(txt()), txt().slice(txt().indexOf('2 ·'), txt().indexOf('3 ·')));
    ok('compared with the week before, and live-in hours shown apart (rounded)', /up 12 hours from the week before · 144 of them live-in/.test(txt()), txt().slice(0,900));
    ok('next 14 days: unfilled visits named with a 12-hour time', /3 open/.test(txt()) && /Dot Demo [A-Z][a-z]{2}, [A-Z][a-z]{2} \d+ 4:00 PM/.test(txt()), txt());
    ok('headed past 40 hours', /Ada Test 46 h/.test(txt()));
    ok('new families: tiles for active, new, said yes, started, late', /Active leads\s*3/.test(txt()) && /Said yes, not started\s*1/.test(txt()) && /Started last week\s*1/.test(txt()) && /Follow-ups late\s*1/.test(txt()), txt().slice(txt().indexOf('4 ·'), txt().indexOf('4 ·')+700));
    ok('said yes: get them started, with owner and start date', /Said yes: get them started[\s\S]{0,80}Family Test[\s\S]{0,40}Kim · wants to start/.test(txt()), txt().slice(txt().indexOf('Said yes'), txt().indexOf('Said yes')+300));
    ok('next moves: the late follow-up comes first, then the hot lead', txt().indexOf('Late Lead') > 0 && txt().indexOf('Late Lead') < txt().indexOf('Hot Lead'));
    ok('a hot lead stored as a record {v} shows Hot', /Hot\s*Hot Lead/.test(txt()) && /Active leads\s*3\s*1 hot/.test(txt()), txt().slice(txt().indexOf('Next moves'), txt().indexOf('Next moves')+500));
    ok('speed scorecard: within 5 minutes, over an hour, reached within a day, quiet 3+ days (team only)', /First try within 5 minutes\s*50%\s*1 of 2 new families · goal 100%/.test(txt()) && /Waited over an hour\s*1/.test(txt()) && /Talked with them within a day\s*50%/.test(txt()) && /Open, no word in 3\+ days\s*2\s*2 never reached · 2 with no next step/.test(txt()), txt().slice(txt().indexOf('How fast'), txt().indexOf('How fast')+500));
    ok('each lead shows its tries and whether its follow-up is late', /Late Lead[\s\S]{0,120}0 tries · follow-up [A-Z][a-z]{2}, [A-Z][a-z]{2} \d+ \(late\)/.test(txt()) && /Hot Lead[\s\S]{0,120}2 tries · no next step set/.test(txt()));
    ok('lost last week with the reason', /Lost last week: Gone Family \(price\)/.test(txt()));
    ok('assessment dates written in words are read', /1 assessments booked in the Hub/.test(txt()), txt().slice(txt().indexOf('Next moves'), txt().indexOf('5 ·')));
    ok('hiring gaps: open hours, overtime, hire for, pipeline', /Open hours, next 14 days\s*12/.test(txt()) && /Hours over 40 this week\s*6/.test(txt()) && /Hire for about\s*12 h a week/.test(txt()) && /In the pipeline\s*1 new · 1 offers/.test(txt()), txt().slice(txt().indexOf('5 ·'), txt().indexOf('5 ·')+900));
    ok('where the open hours are, by time of day and weekend', /(Weekday|Weekend) overnights/.test(txt()) && /(Weekday|Weekend) afternoons/.test(txt()));
    ok('a client open twice needs a regular caregiver', /Clients who need a regular caregiver[\s\S]{0,40}Dot Demo/.test(txt()));
    ok('the hire-for sentence', /Hire for about 12 hours a week, mostly/.test(txt()) && /pipeline is thin/.test(txt()));
    ok('a hire with no AxisCare number who has visits (Ada) is not listed; one with none (Gil) is', /1 hired, no visits found under their name: Gil W\./.test(txt()) && !/Ada T\./.test(txt()), txt().slice(txt().indexOf('Applications'), txt().indexOf('Applications')+300));
    ok('the CDS evening desk is not in the owner list or who was here', ![...$('#mhWho').options].some(o=>/Evening Desk/.test(o.textContent)) && ![...document.querySelectorAll('.mhAtt')].some(x=>x.value==='eve@office.test'));
    /* add a commitment the Hub can check: cover a client with open visits */
    $('#mhWhat').value='Cover Eve on Friday'; $('#mhWho').value='mia@office.test'; $('#mhKind').value='cover_client'; MH.kindChange();
    ok('the pick list offers clients with open visits', [...$('#mhTarget').options].some(o=>o.value==='27'));
    $('#mhTarget').value='27'; await MH.addCommit(); await sleep(50);
    const made=window.__store.standup_notes.find(x=>x.summary==='Cover Eve on Friday');
    ok('saved on the Stand-Up list as a Meeting action with its measure and starting number', made && made.category==='Meeting action' && made.measure.kind==='cover_client' && made.measure.target_id==='27' && made.measure.baseline===1 && made.assigned_to_email==='mia@office.test', made);
    /* the guard: nothing picked */
    $('#mhWhat').value='No target'; $('#mhWho').value='mia@office.test'; $('#mhKind').value='first_shift'; MH.kindChange(); $('#mhTarget').value=''; await MH.addCommit();
    ok('a checkable commitment needs its pick', /Pick which one/.test($('#mhAddMsg').textContent) && !window.__store.standup_notes.some(x=>x.summary==='No target'));
    await MH.done('c_tick'); await sleep(30);
    ok('Mark done saves through the Stand-Up safe change, with history', (()=>{ const t=window.__store.standup_notes.find(x=>x.id==='c_tick'); return t.status==='done' && t.history.some(h=>/Monday huddle/.test(h.what)); })());
  } else {
    ok('weekend tiles', /Weekend visits/.test(txt()) && /42/.test(txt()) && /41 covered/.test(txt()));
    ok('jump in: the open weekend visit', /Dot Demo, [A-Z][a-z]{2}, [A-Z][a-z]{2} \d+ 4:00 PM to 8:00 PM/.test(txt()), txt());
    ok('jump in: a caregiver with 2 call-offs who works this weekend', /Shaky Caregiver works this weekend/.test(txt()));
    ok('jump in: open client concern', /Family worried about meals/.test(txt()));
    ok('new starts coming up on Friday, with the late follow-ups', /New starts coming up[\s\S]{0,60}Family Test/.test(txt()) && /Lead follow-ups late/.test(txt()), txt().slice(txt().indexOf('4 ·'), txt().indexOf('4 ·')+400));
  }
  document.querySelector('.mhAtt').checked=true; $('#mhNotes').value='Good week.';
  await MH.log(); await sleep(50);
  const m=window.__store.team_meetings.slice(-1)[0];
  ok('Log saves the meeting in Team Meetings with notes, people, numbers and commitments', m && m.meeting_name===(kind==='friday'?'Friday wrap-up':'Monday huddle') && /Good week/.test(m.notes) && /Commitments:/.test(m.notes) && m.attendees==='Kim Office' && m.numbers && m.source==='huddle', m);
  ok('the view closes after logging', !$('#mhView'));
  ok('nothing but the meeting numbers was fetched', window.__log.fn.every(x=>/huddle-week/.test(x)), window.__log.fn);
  /* AxisCare down: the numbers say "not known yet", never 0 */
  window.__axisDown=true; await MH.open(kind); await sleep(100);
  ok('AxisCare down: "not known yet" and why, never a made-up 0', /not known yet/.test(txt()) && /AxisCare is not connected/.test(txt()) && !/Hours of care\s*0\b/.test(txt()), txt().slice(0,600));
  MH.close(); window.__axisDown=false;
  return R;
}
"""

R = []
def static(n, c): R.append(['PASS' if c else 'FAIL', 'static: ' + n, ''])
static('meeting-huddle.js is loaded right after standup-board.js', '<script src="standup-board.js?v=17"></script>\n<script src="meeting-huddle.js?v=8"></script>' in HUB)
static('Team Meetings shows Monday huddle, Friday wrap-up and Join video', "MH.open(\\'monday\\')" in SB and "MH.open(\\'friday\\')" in SB and 'onclick="tmVideo()">Join video' in SB)
static('nothing in the meeting view sends a text or an email', not any(w in MH for w in ('ghl', 'send_message', 'sendSms', 'mailto:')))
static('the meeting numbers come only from huddle-week', MH.count('functions/v1/') == 1 and 'functions/v1/huddle-week' in MH)

def serve(route):
    url = route.request.url
    if 'supabase.co' in url: return route.abort()
    if url.startswith('http://hub.test/'):
        p = ROOT + url[len('http://hub.test/'):].split('?')[0]
        if os.path.isfile(p):
            return route.fulfill(status=200, body=open(p, 'rb').read(), headers={'Content-Type': mimetypes.guess_type(p)[0] or 'application/octet-stream'})
        return route.fulfill(status=404, body='')
    return route.continue_()

with sync_playwright() as pw:
    b = pw.chromium.launch()
    for name, size in (('desktop', {'width': 1360, 'height': 900}), ('phone', {'width': 390, 'height': 844})):
        for kind in ('monday', 'friday'):
            pg = b.new_page(viewport=size)
            pg.route('**/*', serve)
            errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
            pg.goto('http://hub.test/index.html?proof=huddle'); pg.wait_for_timeout(1000)
            pg.evaluate('s=>(0,eval)(s)', STUB)
            out = pg.evaluate(T, kind)
            if name == 'phone':
                wide = pg.evaluate("async()=>{ await MH.open('monday'); await new Promise(r=>setTimeout(r,100)); const w=document.documentElement.scrollWidth; MH.close(); return w; }")
                out.append(['PASS' if wide <= 400 else 'FAIL', 'phone: no sideways scrolling', wide])
            out.append(['PASS' if not errs else 'FAIL', name + ' ' + kind + ': no page errors', errs[:3]])
            R += [[s, name + ' ' + n, d] for s, n, d in out]
            pg.close()
    b.close()
for s_, n, d in R: print(s_, '·', n, '' if s_ == 'PASS' else d)
print(sum(r[0] == 'PASS' for r in R), '/', len(R))
