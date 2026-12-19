"""Operations Board, the calls board (Samantha 2026-12-18: "i love the ai call reader - i almost only want cards to come
from calls, to-dos from calls we take, then list of clients onboarding"; "Yes, build it").
The real Hub page, offline, MADE-UP people only. Practice: owners see "Try the calls board" on the board they had,
coordinators don't. The calls board: three tabs with counts (Call to-dos, New families, Clients starting) and links to
Team Line, Meetings and Calendar. Call to-dos show only cards from calls: health first, people waiting next, then to-dos;
same person or same topic is one row; Looks done rows have Close it; a card older than 3 days asks Still needed? and Yes
saves still_needed_at. No family welcomes, confirm-times, journey or hiring cards. On (ops_board_calls_live): a coordinator
gets it with no practice banner. Phone width, no page errors.
Saves screenshots to SHOTS (default /tmp/opc_*.png). (python3 tests/browser/ops_board_calls_look.py; serves this checkout)"""
import re, os, sys, threading, functools, http.server, socketserver
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
STUB = re.search(r'STUB = r"""(.*?)"""', open(os.path.join(HERE, 'standup_look.py')).read(), re.S).group(1)
SHOTS = os.environ.get('SHOTS', '/tmp/opc_')
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT)); PORT = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
SETUP = r"""async(mode)=>{
  document.getElementById('appScreen').classList.add('on'); document.getElementById('signinScreen').style.display='none';
  const owner = mode!=='staff';
  (0,eval)(owner ? "ME={ email:'samantha@mo-care.com', name:'Samantha Troutman' };" : "ME={ email:'krystal@mo-care.com', name:'Krystal Smith' };");
  CC_ROLES = owner ? ['owner_admin'] : ['care_coordinator']; CC_ROLES_CHECKED=true;
  window.ccIsOwner=()=>owner; window.ccActor=()=>({ email:ME.email, name:ME.name }); window.opsMeKey=()=>ME.email;
  try{ ['opbF','opbLanes','opbToday','opbCalls','mwtLastClear'].forEach(k=>localStorage.removeItem(k)); }catch(e){}
  Object.assign(OPB.state, { tile:'', open:'', clean:false, appr:false, started:false, older:false, f:{ when:'', who:'', need:'', owner:'start' } });
  Object.assign(OPB.lanes, { who:'mine', bopen:'', oldOpen:false, week:[], weekAt:Date.now(), weekErr:'' });
  Object.assign(OPB.calls, { tab:'todo', more:false });
  DATA.ops_settings=Object.assign({}, DATA.ops_settings||{}, { ops_board_live:true, ops_board_live_since:new Date(Date.now()-20*864e5).toISOString(),
    ops_board_lanes_live:true, ops_board_calls_live: mode==='staff', cc_followups_live:true });
  const ago=h=>new Date(Date.now()-h*36e5).toISOString(), ahead=h=>new Date(Date.now()+h*36e5).toISOString();
  const S='samantha@mo-care.com', K='krystal@mo-care.com';
  const c=(id,kind,about,title,hrs,x)=>Object.assign({ id, kind, status:'open', owner:S, about, title, created_at:ago(hrs), due:ahead(4) }, x||{});
  DATA.ops_items=[
    c('cf_t1','call_followup','Example: Tamiko','Enter Example Tamiko manual EVV shifts in WellSky once system is back',5),
    c('cf_t2','call_followup','Example: Tracy','Enter Example Tracy EVV form hours into WellSky once it is back up',7),
    c('cf_t3','call_followup','Example: Anita','Enter caregivers outage-day shifts from EVV forms once WellSky is back up',3),
    c('cf_k1','call_followup','Example: Katie P.','Enter Example Katie overnights in AxisCare from Dec 26',4,{ contact_id:'k1' }),
    c('cf_k2','call_followup','Example: Katie P.','Reply to Example Katie with the client cares',4,{ contact_id:'k1' }),
    c('fu_1','reply_needed','Example: Linda P.','Call or text back Example: Linda P.',19,{ contact_id:'c1', detail:'Example: Linda P.: "Can the Thursday visit move to Friday?"' }),
    c('fu_9','reply_needed','Example: Carl B.','Call or text back Example: Carl B.',2,{ contact_id:'c9', detail:'Missed call. No voicemail.',
      needs_check:{ at:ago(1), why:'This call was answered after all (Krystal L., 6 min). The first look caught it while it was ringing.' } }),
    c('cf_h','call_followup','Example: Eddie M.','Review a possible mini stroke; check in with the family',30,{ domain:'client_care' }),
    c('cf_d','call_followup','Example: Joel','Call Example Joel to confirm no visit Saturday',2,{ looks_done:{ at:ago(1), why:'AxisCare shows the Saturday visit gone', source:'proof' } }),
    c('cf_o','call_followup','Example: Dixie K.','Confirm the Friday visit',24*5),
    c('cf_old','call_followup','Example: Joyce C.','Email Example Joyce the form',24*10),
    c('cf_kr','call_followup','Example: Rita G.','Call back Example: Rita',9,{ owner:K }),
    c('nf_1','new_family_call','Unknown caller','New family? Unknown caller',26,{ detail:'A man asked about overnight care for his wife.' }),
    c('fw_1','family_welcome','Example: Family One','Send the welcome',5,{ owner:'' }),
    c('pi_1','profile_intro','Example: Family Two','Introduce the caregiver',5,{ owner:'' }),
    c('ct_1','confirm_times','Example: Harold J.','Confirm the times',12,{ domain:'scheduling_coverage' }),
    c('jr_1','journey','Example: Start Family','NEEDS ATTENTION: Follow up',12,{ domain:'client_onboarding' }),
    c('hb_1','hepb_check','Example: New Hire','Hep B check',12),
    c('sp_1','send_problem','Example: Walt S.','The text did not go out',6)
  ];
  window.cjStartingCount=()=>2;
  window.cjStartingHtml=()=>'<div class="card" id="fakeStarting">Example: Ruth K. Step 4 of 9 · Example: Hal B. Step 6 of 9</div>';
  window.discMayApproveAny=()=>false; window.discForMe=()=>[];
  window.__saved=[]; window.persist=async(k,it)=>{ window.__saved.push([k, it && it.id, it && it.still_needed_at]); };
  window.opEvent=()=>{}; window.ccToast=()=>{};
  window.ccOpsRefresh=()=>{}; window.ccRecentFetch=async()=>{}; try{ CC_RECENT.tried=Date.now(); }catch(e){}
  window.trainHubTok=async()=>'tok';
  switchTab('mywork'); myWorkGo('board'); await new Promise(r=>setTimeout(r,150));
  return true;
}"""
OWNER = r"""async()=>{
  const R=[], ok=(n,c,d)=>R.push([c?'PASS':'FAIL',n,c?'':JSON.stringify(d===undefined?'':d).slice(0,700)]); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const W=()=>document.getElementById('myWorkWrap').innerText;
  ok('until you try it, the board you had is still the board', !document.getElementById('opcTodo'));
  ok('owners see "Try the calls board" on the board they had', /Try the calls board/.test(W()), W().slice(0,300));
  OPB.callsTry(true); await sleep(200);
  ok('Try the calls board draws it and remembers it', !!document.getElementById('opcTodo') && localStorage.getItem('opbCalls')==='1');
  ok('practice banner: only you see it, nothing closed, a way back', /Calls board, practice/.test(W()) && /Nothing was closed or changed/.test(W()) && /Back to the board you had/.test(W()), W().slice(0,300));
  const tabs=[...document.querySelectorAll('.opc-tab')].map(b=>b.innerText.replace(/\s+/g,' ').trim());
  ok('three tabs with counts: Call to-dos 8 (one folded), New families 1, Clients starting 2', JSON.stringify(tabs)===JSON.stringify(['Call to-dos8','New families1','Clients starting2']) || JSON.stringify(tabs)===JSON.stringify(['Call to-dos 8','New families 1','Clients starting 2']), tabs);
  ok('links to Team Line, Meetings and Calendar', /Team Line/.test(W()) && /Meetings/.test(W()) && /Calendar/.test(W()));
  ok('only cards from calls: no welcomes, intros, confirm-times, journey, Hep B or send problems',
    !/Send the welcome|Introduce the caregiver|Confirm the times|NEEDS ATTENTION|Hep B|did not go out/.test(W()), W());
  ok('Krystal\'s card is not in my list until Show everyone; the team line says she has 1', !document.querySelector('[data-id="cf_kr"]') && /Team: Krystal 1/.test(W()), W().slice(-300));
  const order=[...document.querySelectorAll('#opcTodo .opc-row')].map(r=>r.dataset.id);
  ok('health first, then Linda waiting to hear back, Looks done last', order[0]==='cf_h' && order[1]==='fu_1' && order[order.length-1]==='cf_d', order);
  const wsk=document.querySelector('#opcTodo .opc-row[data-n="3"]');
  ok('the three WellSky outage cards are one row, same topic, with See all 3, named by first names', !!wsk && /same topic/.test(wsk.innerText) && /See all 3/.test(wsk.innerText) && /Tracy, Tamiko, Anita/.test(wsk.innerText), wsk && wsk.innerText);
  ok('the old How this page works box (about the lanes) is hidden on the calls board', !document.querySelector('#tab-mywork > .ht-tabhelp') || document.querySelector('#tab-mywork > .ht-tabhelp').style.display==='none');
  const kt=document.querySelector('#opcTodo .opc-row[data-n="2"]');
  ok('Katie\'s two cards are one row', !!kt && /Example: Katie P\./.test(kt.innerText) && /2 things/.test(kt.innerText), kt && kt.innerText);
  const dn=document.querySelector('#opcTodo .opc-row[data-id="cf_d"]');
  ok('a Looks done row says why, with Close it and Not yet', !!dn && /Looks done: AxisCare shows the Saturday visit gone/.test(dn.innerText) && /Close it/.test(dn.innerText) && /Not yet/.test(dn.innerText), dn && dn.innerText);
  const st=document.querySelector('#opcTodo .opc-ask[data-still="cf_o"]');
  ok('a 5-day-old card asks Still needed? with Yes and No', !!st && /Still needed\?/.test(st.innerText) && /Yes, keep it/.test(st.innerText) && /No, close it/.test(st.innerText), st && st.innerText);
  const fa=document.querySelector('#opcTodo .opc-ask[data-still="fu_9"]');
  ok('a call answered after all asks Still needed? right away, with the reason and Yes and No', !!fa && /Still needed\?/.test(fa.innerText) && /answered after all \(Krystal L\., 6 min\)/.test(fa.innerText) && /Yes, keep it/.test(fa.innerText) && /No, close it/.test(fa.innerText), fa && fa.innerText);
  await OPB.stillYes('fu_9'); await sleep(150);
  ok('Yes keeps it: saved on the card, the question goes away, the row stays', window.__saved.some(s=>s[1]==='fu_9' && s[2]) && !document.querySelector('.opc-ask[data-still="fu_9"]') && !!document.querySelector('#opcTodo .opc-row[data-id="fu_9"]'), window.__saved);
  await OPB.stillYes('cf_o'); await sleep(150);
  ok('Yes, keep it saves still_needed_at on the card and the question goes away', window.__saved.some(s=>s[1]==='cf_o' && s[2]) && !document.querySelector('.opc-ask[data-still="cf_o"]'), window.__saved);
  wsk.querySelector('button.primary').click(); await sleep(150);
  ok('See all 3 opens the three cards under the row', document.querySelectorAll('#opcTodo .opt-in .opl-row').length===3);
  const ol=document.querySelector('#opcTodo .opt-line[data-list="older"]');
  ok('a 10-day-old call to-do is folded under one Older call to-dos line, not in the list', !!ol && /^1\s*Older call to-dos/.test(ol.innerText) && !document.querySelector('#opcTodo > .opc-row[data-id="cf_old"]'), ol && ol.innerText);
  ol.click(); await sleep(150);
  ok('opening it shows the older row with Still needed?', !!document.querySelector('#opcOld .opc-row[data-id="cf_old"]') && !!document.querySelector('#opcOld .opc-ask[data-still="cf_old"]'));
  OPB.callsTab('fam'); await sleep(150);
  ok('New families tab: the caller and what they asked for, Make a lead', !!document.getElementById('opcFam') && /overnight care for his wife/.test(W()) && /Make a lead/.test(W()), W().slice(0,600));
  OPB.callsTab('clients'); await sleep(150);
  ok('Clients starting tab shows the Starting care list', !!document.getElementById('fakeStarting') && /Clients starting care/.test(W()));
  OPB.callsTab('todo'); await sleep(100);
  return R; }"""
STAFF = r"""async()=>{
  const R=[], ok=(n,c,d)=>R.push([c?'PASS':'FAIL',n,c?'':JSON.stringify(d===undefined?'':d).slice(0,700)]);
  const W=()=>document.getElementById('myWorkWrap').innerText;
  ok('switched on: a coordinator gets the calls board with no practice banner', !!document.getElementById('opcTodo') && !/practice/i.test(W()), W().slice(0,300));
  ok('a coordinator sees her own call card and nobody\'s, not Samantha\'s', !!document.querySelector('[data-id="cf_kr"]') && !document.querySelector('[data-id="cf_h"]'));
  ok('coordinators get no Try line, no team line and no Show everyone', !/Try the calls board/.test(W()) && !/Team:/.test(W()) && !/Show everyone/.test(W()));
  return R; }"""
R = []
with sync_playwright() as pw:
    sys.path.insert(0, HERE)
    from clock_pin import pin
    b = pw.chromium.launch(); errs = []
    def page():
        pg = b.new_page(viewport={'width': 1360, 'height': 1000}); pin(pg)
        pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
        pg.route('**/*', lambda r: r.abort() if 'supabase.co' in r.request.url else r.continue_())
        pg.goto(f'http://127.0.0.1:{PORT}/index.html?proof=opc'); pg.wait_for_timeout(1500)
        pg.evaluate('s=>(0,eval)(s)', STUB); return pg
    pg = page(); pg.evaluate(SETUP, 'practice'); R += pg.evaluate(OWNER)
    pg.wait_for_timeout(150); pg.screenshot(path=SHOTS + 'owner.png', full_page=True)
    pg.set_viewport_size({'width': 400, 'height': 900}); pg.wait_for_timeout(200)
    wv = pg.evaluate("()=>document.documentElement.scrollWidth")
    R.append(['PASS' if wv <= 410 else 'FAIL', 'phone width: the page does not scroll sideways', wv])
    pg.screenshot(path=SHOTS + 'phone.png', full_page=True)
    pg = page(); pg.evaluate(SETUP, 'staff'); R += pg.evaluate(STAFF); pg.screenshot(path=SHOTS + 'staff.png', full_page=True)
    R.append(['PASS' if not errs else 'FAIL', 'no page errors', errs[:3]]); b.close()
srv.shutdown()
for st, n, d in R: print(st + '  ' + n + ('' if st == 'PASS' else '  ' + str(d)))
print(f"{sum(1 for r in R if r[0]=='PASS')}/{len(R)} passed")
sys.exit(0 if all(r[0] == 'PASS' for r in R) else 1)
