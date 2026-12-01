"""The visit-to-caregivers chain (Samantha 2026-11-30: "I want this to happen automatically every time a care coordinator
completed a home assessment"; her yes to A, B, C). The real Hub page, offline, made-up families, a pretend drafting service,
a pretend AxisCare and a pretend packet service (the same stubs as careplan_v_look.py). Checks: the draft request names the
plan and version so the server keeps it; a draft stuck at Drafting is started again once by the next coordinator who looks;
Approve's chain creates the AxisCare client when nothing in AxisCare matches (same Create in AxisCare steps), sends the
tasks and builds the caregiver packet; a possible match in AxisCare, or the agreement not signed, stops the AxisCare part
with a card and nothing is created; a packet with no fitting topic is saved but not ready, and says what to do.
(python3 tests/browser/visit_auto_chain_look.py)"""
import os, sys, re, pathlib
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).resolve().parent
SRC = (HERE / 'careplan_v_look.py').read_text()
STUB = re.search(r'STUB = r"""(.*?)\n"""', SRC, re.S).group(1)
ROOT = HERE.parents[1]
exec(SRC[SRC.index('MIME = ') if 'MIME = ' in SRC else SRC.index('def serve'):SRC.index('with sync_playwright')])   # MIME, serve, overflow
T = r"""
async()=>{
  const R=[], ok=(n,c,d)=>R.push([c?'PASS':'FAIL',n,c?'':JSON.stringify(d===undefined?'':d).slice(0,700)]); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const L=window.__log, card=id=>(DATA.ops_items||[]).filter(x=>x.id&&x.id.indexOf(id)===0).slice(-1)[0];
  const CV={ calls:[], preview:null, convert:null, found:{ clients:[], note:'' } };
  window.__CV=CV;
  (0,eval)(`ckFind=async()=>window.__CV.found; ccvCall=async(b)=>{ window.__CV.calls.push(b); return b.action==='preview'?window.__CV.preview:window.__CV.convert; };
    jcConnect=async()=>({ text:'ok' }); socReadyCheck=async()=>{}; renderLeads=()=>{};`);
  try{
  /* the draft names its plan and version, so the server keeps it */
  await HV.open({ leadId:'lead_urgent' }); await sleep(150);
  const a=HV._st.a; a.visit.allergies='Penicillin'; a.visit.story.called='Ruthie'; a.visit.home={ pets_note:'Two cats, keep them in the bedroom', parking:'Driveway', entry_note:'Lockbox 4321 by the back door' };
  if(!DATA.care_assessments.includes(a)) DATA.care_assessments.push(a);
  HV.close && await HV.close();
  await CPV.draft(a,{ from:'visit' }); await sleep(100);
  const p=CPV._plan(a), d0=L.drafts.slice(-1)[0];
  ok('the draft request names the plan and its version (the server keeps the draft itself)', d0 && d0.plan_id===p.id && d0.version===1, d0&&{ plan_id:d0.plan_id, version:d0.version });
  /* a stuck draft (as happened 11-30) */
  const v=p.versions[0]; v.status='drafting'; v.tasks=[]; v.drafting_since=new Date(Date.now()-10*6e4).toISOString();
  const n0=L.drafts.length; CPV.label(a); await sleep(200);
  ok('a draft stuck at Drafting for over 6 minutes starts again by itself when a coordinator looks', L.drafts.length===n0+1 && p.versions[0].status==='draft' && p.versions[0].tasks.length>0, { n:L.drafts.length-n0, st:p.versions[0].status });
  p.versions[0].status='drafting'; p.versions[0].tasks=[]; CPV.label(a); await sleep(150);
  ok('...only once in 15 minutes (never a loop of drafts)', L.drafts.length===n0+1, L.drafts.length-n0);
  const fresh=new Date().toISOString(); p.versions[0].drafting_since=fresh; p.versions[0].status='draft';
  (0,eval)("ME={ email:'val@mo-care.com', name:'Val' };");
  const p2v={ status:'drafting', tasks:[], drafting_since:new Date(Date.now()-10*6e4).toISOString() };
  /* B: the client is created in AxisCare when nothing there matches */
  (0,eval)("ME={ email:'krystal@mo-care.com', name:'Krystal Land' };");
  const lead=DATA.leads.find(l=>l.id==='lead_urgent');
  const ver=p.versions[0]; ver.status='approved'; ver.approved_by='Krystal Land'; ver.approved_at=new Date().toISOString();
  CV.preview={ plan:{ ok:true, client:{ homePhone:'4175550190', firstName:'Ruth' }, client_name:'Ruth Dunn (fake)', blockers:[], missing:[], notes:[] } };
  CV.convert={ outcome:'created', axiscare_client_id:'901', record:{ at:'x' }, hand_steps:['Set the start date'] };
  L.pk.length=0; window.__pk=null;
  await CPV.chain(a, p, ver); await sleep(100);
  ok('Approve: no match in AxisCare, agreement OK: the client is created (home phone), the lead is Converted and linked', CV.calls.some(x=>x.action==='convert' && x.phone_type==='home') && lead.axiscare_client_id==='901' && lead.status==='Converted' && a.axiscare_client_id==='901', { calls:CV.calls, st:lead.status });
  ok('...then the tasks go to that client in AxisCare and read back (Active)', ver.chain.steps.tasks.ok && ver.status==='active' && L.cpt.some(x=>x.action==='push'), ver.chain.steps.tasks);
  const sv=L.pk.find(x=>x.action==='save')||{};
  ok('...then the caregiver packet: for client 901, ready, sends itself', sv.ax==='901' && sv.ready===true && L.pk.some(x=>x.action==='auto_set' && x.on) && ver.chain.done===true, ver.chain);
  ok('...the packet says what to call her, the allergy, the pets; never the lockbox code, the health list or medicines', /What they like to be called: Ruthie/.test(sv.about) && /Allergies: Penicillin/.test(sv.about) && /Two cats/.test(sv.about) && !/4321/.test(sv.about) && !/MEDICINES|HEALTH:/.test(sv.about), sv.about);
  ok('...the plan screen lists what happened next', (()=>{ CPV.open(a.id); const t=document.querySelector('#cpvRoot').innerText; CPV.close(); return /What happened next/.test(t) && /created in AxisCare \(#901\)/.test(t) && /Still by hand in AxisCare: Set the start date/.test(t); })());
  /* a possible match in AxisCare: nothing is created, a person picks */
  await HV.open({ leadId:'lead_mcd' }); await sleep(150);
  const b=HV._st.a; if(!DATA.care_assessments.includes(b)) DATA.care_assessments.push(b); HV.close && await HV.close();
  await CPV.draft(b,{ from:'visit' }); await sleep(100);
  const pb=CPV._plan(b), vb=pb.versions[0]; vb.status='approved'; vb.approved_by='Krystal Land'; vb.approved_at=new Date().toISOString();
  CV.calls.length=0; CV.found={ clients:[{ name:'Ann Lee', axiscare_client_id:'55', active:false }], note:'' };
  await CPV.chain(b, pb, vb); await sleep(100);
  ok('a possible match already in AxisCare: nothing is created; the card says to pick the right record', !CV.calls.some(x=>x.action==='convert') && !vb.chain.steps.client.ok && /may already have this client/.test(vb.chain.steps.client.why) && card('ops_cp_chain_'+pb.id).status==='open' && /AxisCare client/.test(card('ops_cp_chain_'+pb.id).detail), vb.chain);
  ok('...the tasks wait for the client; the packet is still built from the lead', !vb.chain.steps.tasks.ok && /Waits for the client/.test(vb.chain.steps.tasks.why) && L.pk.some(x=>x.action==='save' && x.lead_id==='lead_mcd' && !x.ax), vb.chain);
  /* the agreement is not signed yet: held back, said plainly */
  CV.found={ clients:[], note:'' }; CV.preview={ plan:{ ok:false, blockers:['The Client Care Agreement is not signed yet.'], client:{}, missing:[], notes:[] } };
  await CPV.chain(b, pb, vb); await sleep(100);
  ok('agreement not signed: not created; the card says why', !CV.calls.some(x=>x.action==='convert') && /Client Care Agreement is not signed/.test(card('ops_cp_chain_'+pb.id).detail), card('ops_cp_chain_'+pb.id));
  /* no topic fits: saved, not ready, told what to do */
  window.__pk=null; const keep=window.__pkStub;
  window.__pkStub=async(fn,x)=>{ if(x.action==='suggest') return { status:200, data:{ outcome:'ok', suggestions:[] } }; return keep(fn,x); };
  (0,eval)('callAction=window.__pkStub');
  await CPV.chain(b, pb, vb); await sleep(100);
  ok('no how-to topic fits: the packet is saved but not ready, and the card says to pick one', !vb.chain.steps.packet.ok && /pick at least one topic/.test(vb.chain.steps.packet.why) && L.pk.some(x=>x.action==='save' && x.ready===false), vb.chain.steps.packet);
  ok('no "AI" and no em dashes in what the chain writes', !/\bAI\b|—/.test(JSON.stringify([ver.chain, vb.chain, card('ops_cp_chain_'+pb.id)])));
  }catch(e){ ok('the walk-through stopped: '+e.message+' '+String(e.stack||'').split('\n')[1], false); }
  return R;
}
"""
with sync_playwright() as pw:
    b = pw.chromium.launch(); cx = b.new_context(viewport={'width': 1180, 'height': 820}, timezone_id='America/Chicago'); pg = cx.new_page()
    pg.route('**/*', serve)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto('http://hv.local/index.html?proof=chain'); pg.wait_for_timeout(1500)
    pg.evaluate('s=>(0,eval)(s)', STUB)
    R = pg.evaluate(T)
    R.append(['PASS' if not errs else 'FAIL', 'no page errors', errs[:3]])
    b.close()
for s_, n, d in R: print(s_, '·', n, '' if s_ == 'PASS' else d)
print(sum(r[0] == 'PASS' for r in R), '/', len(R))
sys.exit(0 if all(r[0] == 'PASS' for r in R) else 1)
