"""Team scorecard and one-on-ones in Team Meetings (2026-12-03, Reports & Insights Phase 3). The real Hub page, offline:
files served from this folder through the browser, fake Supabase answers, fake huddle-week. Made-up names only.
Nothing reaches the live Hub. python3 tests/browser/team_month_look.py"""
import os, mimetypes
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))) + '/'
HUB = open(ROOT + 'index.html').read()
TM = open(ROOT + 'team-month.js').read()
SB = open(ROOT + 'standup-board.js').read()

STUB = r"""
(()=>{
  const W=window, ymd=d=>new Date(Date.now()+d*864e5).toLocaleDateString('en-CA',{timeZone:'America/Chicago'});
  const K='kim@office.test', M='mia@office.test', O='owner@office.test';
  W.__who={ email:K, name:'Kim Office' }; W.__owner=false; W.__rpc=[]; W.__notesMissing=false;
  W.__notes=[{ staff:K, month:ymd(0).slice(0,7), body:'Great month on calls.', by_name:'Owner Test', by_email:O, created_at:new Date().toISOString() },
             { staff:M, month:ymd(0).slice(0,7), body:'Mia private note', by_name:'Owner Test', by_email:O, created_at:new Date().toISOString() }];
  W.__grades=[{ staff:K, msg_at:new Date().toISOString(), status:'graded', strength:'Lets families tell their story first', tip:{ words:'Offer two times for the in-home meeting' } },
              { staff:M, msg_at:new Date().toISOString(), status:'graded', strength:'MIA STRENGTH', tip:{ words:'MIA TIP' } }];
  function q(table){
    const st={ eq:{} };
    const res=()=>{
      /* the server's privacy rule, as the database applies it: owners see every row, a coordinator only her own */
      const mine=r=>W.__owner || r.staff===W.__who.email;
      if(table==='one_on_one_notes'){ if(W.__notesMissing) return { data:null, error:{ message:'relation "public.one_on_one_notes" does not exist' } };
        return { data: W.__notes.filter(mine).filter(r=>!st.eq.staff||r.staff===st.eq.staff).filter(r=>!st.eq.month||r.month===st.eq.month), error:null }; }
      if(table==='call_grades') return { data: W.__grades.filter(mine).filter(r=>!st.eq.staff||r.staff===st.eq.staff), error:null };
      if(table==='job_applicants') return { data:[{ hired_at:ymd(-20)+'T10:00:00', first_name:'Ada', last_name:'Test' },{ hired_at:ymd(-18)+'T10:00:00', first_name:'Gil', last_name:'Waiting' }], error:null };
      if(table==='app_data') return { data:null, error:null };
      return { data:[], error:null }; };
    const p=new Proxy(function(){}, { get(_,k){
      if(k==='then') return (a,b)=>Promise.resolve(res()).then(a,b);
      if(k==='maybeSingle'||k==='single') return ()=>Promise.resolve(res());
      return (...args)=>{ if(k==='eq') st.eq[args[0]]=args[1]; return p; }; } });
    return p;
  }
  (0,eval)("sb={ from:(t)=>window.__q(t), rpc:async(n,a)=>{ window.__rpc.push([n,a]); if(n==='one_on_one_note_add'){ if(!window.__owner && a.p_staff!==window.__who.email) return { data:null, error:{ message:'you can only add notes to your own page' } }; window.__notes.push({ staff:a.p_staff, month:a.p_month, body:a.p_body, by_name:a.p_by_name, by_email:window.__who.email, created_at:new Date().toISOString() }); return { data:'id', error:null }; } return { data:null, error:null }; }, auth:{ getSession:async()=>({data:{session:{access_token:'t'}}}) } }");
  W.__q=q;
  W.ccActor=()=>W.__who; W.ccCan=(p)=>p==='manage_settings'&&W.__owner;
  W.roleEveryone=()=>[{ email:K, name:'Kim Office', shift:'day' },{ email:M, name:'Mia Office' },{ email:O, name:'Owner Test', shift:'manager' },{ email:'eve@office.test', name:'Evening Desk', shift:'evening' }];
  W.__calls=0;
  W.fetch=async(u,init)=>{ const b=JSON.parse((init&&init.body)||'{}'); if(!/huddle-week/.test(String(u))) return new Response('{}',{status:200}); W.__calls++;
    return new Response(JSON.stringify({ ok:true, week:{ visits:100, covered:95, hours:500, live_in_hours:100, active_clients:18, over_40:[{ name:'Ada Test', hours:44 }], by_caregiver:[{ name:'Ada Test', hours:44 }], open_list:[] } }),{status:200}); };
  W.__F=({ leads:[
      { id:'a', status:'Contacted', assigned_coordinator:'Kim', client_name:'Quiet Family', created_at:ymd(-2)+'T10:00:00Z', first_human_attempt_at:ymd(-2)+'T10:03:00Z' },
      { id:'b', status:'Converted', assigned_coordinator:'Kim', client_name:'Started Family', created_at:ymd(-40)+'T10:00:00Z', converted_at:ymd(0)+'T10:00:00Z' },
      { id:'c', status:'New', assigned_coordinator:'Mia', client_name:'Mia Family', created_at:ymd(-1)+'T10:00:00Z', first_human_attempt_at:ymd(-1)+'T12:00:00Z' } ],
    attendance_events:[{ type:'callin', shift_date:ymd(0) }], client_checkins:[{ checkin_date:ymd(0), coordinator:'Kim' }],
    ops_items:[{ id:'o1', status:'open', owner:'kim@office.test', due:new Date(Date.now()-864e5).toISOString(), about:'Overdue card' }] });
  (0,eval)('Object.assign(DATA, window.__F)');
})();
"""

T = r"""
async()=>{
  const R=[], ok=(n,c,d)=>R.push([c?'PASS':'FAIL',n,c?'':JSON.stringify(d===undefined?'':d).slice(0,500)]); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const txt=()=>(document.getElementById('tmoView')||{}).innerText||'';
  ok('team-month.js loaded', !!window.TMO);
  /* pure: the weeks of a month and the month rows */
  ok('each week belongs to the month of its Sunday; the week still going is cut at today', (()=>{ const n=TMO.T.weeksOf('2026-11','2026-12-03'), d=TMO.T.weeksOf('2026-12','2026-12-03'); return n.length===5 && n[0][0]==='2026-10-26' && n[4][1]==='2026-11-29' && d.length===1 && d[0][0]==='2026-11-30' && d[0][1]==='2026-12-03'; })(), [TMO.T.weeksOf('2026-11','2026-12-03'), TMO.T.weeksOf('2026-12','2026-12-03')]);
  ok('three months, oldest first', TMO.T.lastMonths(3,'2026-12-03').join(',')==='2026-10,2026-11,2026-12');
  const row=TMO.T.monthRow('2026-11',[{ hours:500, live_in_hours:100, visits:100, covered:95, over_40:[{hours:44}] },null],{ leads:[], events:[], checkins:[], hires:[] });
  ok('a month with any unread week: AxisCare numbers are unknown, never 0', row.hours===null && row.covered===null && row.ot_share===null, row);
  const row2=TMO.T.monthRow('2026-11',[{ hours:500, live_in_hours:100, visits:100, covered:95, over_40:[{hours:44}] }],{ leads:[], events:[], checkins:[], hires:[] });
  ok('overtime share counts hourly care only (live-in left out)', row2.ot_share===1 && row2.hours===500 && row2.covered===95, row2);
  /* the scorecard */
  const rows=await TMO.scorecard(); await sleep(80);
  ok('scorecard: nine numbers, three months, goals blank but first try 100%', /Care hours a week/.test(txt()) && /Hires who worked a visit/.test(txt()) && /First try within 5 minutes[\s\S]{0,80}100%/.test(txt()) && (txt().match(/set after 3 months/g)||[]).length===7, txt().slice(0,900));
  ok('scorecard: one huddle-week call per FINISHED week only (none for the week still going)', window.__calls>=8 && window.__calls<=10, window.__calls);
  ok('scorecard: hires matched by name to visits (Ada worked, Gil did not)', /1 of 2/.test(txt()), txt());
  ok('scorecard: check-ins counted while the Hub keeps them', /Client check-ins done[\s\S]{0,40}1/.test(txt()), txt());
  ok('scorecard: no names, no dollars', !/\$/.test(txt()) && !/Kim|Mia|Quiet Family/.test(txt()));
  TMO.close();
  (0,eval)('DATA.client_checkins=[{ at:"2026-09-18T10:00:00Z", by:"Kim" }]'); await TMO.scorecard(); await sleep(60);
  ok('check-ins the Hub stopped recording: not known yet (kept in AxisCare now), never 0', /Client check-ins done\s*not known yet \(kept in AxisCare now\)/.test(txt()), txt().slice(0,900));
  TMO.close(); (0,eval)('DATA.client_checkins=window.__F.client_checkins');
  /* one-on-one as a coordinator: her own page only */
  window.__owner=false; await TMO.one('mia@office.test'); await sleep(80);
  ok('a coordinator asking for someone else gets her own page', /One-on-one · Kim Office/.test(txt()) && !/Mia Family|MIA STRENGTH|Mia private note/.test(txt()), txt().slice(0,400));
  ok('no person picker for a coordinator', !document.querySelector('#tmoView select'));
  ok('her numbers: families owned, first try, started, quiet', /Families she owns\s*1/.test(txt()) && /First try within 5 minutes\s*1 of 1/.test(txt()) && /Started care\s*1\s*Started Family/.test(txt()) && /Quiet 3\+ days\s*1/.test(txt()), txt().slice(0,700));
  ok('her graded call strength and tip', /Lets families tell their story first/.test(txt()) && /Offer two times/.test(txt()));
  ok('follow-through: overdue cards and check-ins', /1 overdue My Work cards · 1 check-ins done/.test(txt()));
  ok('her notes show', /Great month on calls\./.test(txt()));
  document.getElementById('tmoNote').value='I will call Quiet Family Monday.'; await TMO.note(); await sleep(60);
  ok('she can add a note on her own page', window.__rpc.some(r=>r[0]==='one_on_one_note_add'&&r[1].p_staff==='kim@office.test') && /I will call Quiet Family Monday\./.test(txt()));
  TMO.close();
  /* as an owner: anyone's page */
  window.__owner=true; window.__who={ email:'owner@office.test', name:'Owner Test' };
  await TMO.one('mia@office.test'); await sleep(80);
  ok('an owner opens Mia\'s page, with a picker of the office team (not owners, not the CDS evening desk)', /One-on-one · Mia Office/.test(txt()) && /MIA STRENGTH/.test(txt()) && /Mia private note/.test(txt()) && ![...document.querySelectorAll('#tmoView select option')].some(o=>/Owner Test|Evening Desk/.test(o.textContent)), txt().slice(0,500));
  /* notes not installed yet */
  window.__notesMissing=true; await TMO.one('kim@office.test'); await sleep(60);
  ok('before the notes step runs: says so, no crash', /Notes open once the Desktop step for them has run\./.test(txt()));
  ok('no em dash anywhere', !/—/.test(txt()));
  TMO.close();
  return R;
}
"""

R = []
def static(n, c): R.append(['PASS' if c else 'FAIL', 'static: ' + n, ''])
static('team-month.js loads right after meeting-huddle.js', '<script src="meeting-huddle.js?v=8"></script>\n<script src="team-month.js?v=2"></script>' in HUB)
static('Team Meetings shows Team scorecard and One-on-ones', 'TMO.scorecard()' in SB and 'TMO.one()' in SB)
static('nothing here texts or emails anyone', not any(w in TM for w in ('send_message', 'ghl', 'mailto:', 'sendSms')))
static('notes go through the one_on_one_note_add function, never a direct insert', "rpc('one_on_one_note_add'" in TM and '.insert(' not in TM)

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
        pg = b.new_page(viewport=size); pg.route('**/*', serve)
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        pg.goto('http://hub.test/index.html?proof=team-month'); pg.wait_for_timeout(1000)
        pg.evaluate('s=>(0,eval)(s)', STUB)
        out = pg.evaluate(T)
        out.append(['PASS' if not errs else 'FAIL', 'no page errors', errs[:3]])
        R += [[s, name + ': ' + n, d] for s, n, d in out]
        pg.close()
    b.close()
for s_, n, d in R: print(s_, '·', n, '' if s_ == 'PASS' else d)
print(sum(r[0] == 'PASS' for r in R), '/', len(R))
