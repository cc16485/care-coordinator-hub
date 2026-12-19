"""Growth sources (2026-12-18): the referral source scorecard on Leads > Reports and the VA authorizations list on the Leads page.
The real page, offline, made-up families and partners, the clock frozen at Fri Dec 18 2026 10:00 am Chicago. Proves: with both
switches off nothing new shows; with them on, the scorecard reads the partner, the website visit (from= and page) and the
heard-about answer, shows the known share and the unknown honestly, marks best and weakest, uses the ad spend list and the AxisCare
schedule hours; the VA list starts empty, saves an authorization on the veteran's lead (no new storage slot), and warns when one was
received and not started in 7 days or ends within 30. Settings > Growth sources holds both switches and the spend list.
(python3 tests/browser/growth_sources_look.py, static server on 8765 or HUB_URL; writes growth-sources.png and va-tracker.png)"""
import os
from playwright.sync_api import sync_playwright
STUB = r"""
(()=>{
  const W=window; W.__log={ writes:[], merges:[], glance:[] };
  (0,eval)(`window.__RealDate=Date; window.__NOW=new __RealDate('2026-12-18T16:00:00Z').getTime();
    Date=class extends __RealDate{ constructor(...a){ if(a.length) super(...a); else super(window.__NOW); } static now(){ return window.__NOW; } };`);
  W.__EVENTS=[ { created_at:'2026-12-01T10:00:01Z', path:'/pricing', props:{ from:'google-ads', form:'contact' } },
    { created_at:'2026-12-03T02:00:00Z', path:'/hartwell/', props:{ from:'fb', form:'contact' } },
    { created_at:'2026-12-04T02:00:00Z', path:'/hartwell/', props:{ from:'fb', form:'contact' } },
    { created_at:'2026-12-05T02:00:00Z', path:'/veterans', props:{ from:'ig', form:'contact' } } ];
  (0,eval)(`sb={ from:(t)=>{ const p={ select(){return p;}, eq(){return p;}, gte(){return p;}, in(){return p;}, not(){return p;}, order(){return p;}, limit(){return p;}, range(){return p;},
      maybeSingle:async()=>({data:null,error:null}), then(a){ return Promise.resolve({data:t==='website_events'?window.__EVENTS:[],error:null}).then(a); } }; return p; },
    rpc:async()=>({data:null,error:null}), auth:{ getSession:async()=>({data:{session:{access_token:'t'}}}) }, functions:{ invoke:async()=>({data:null,error:null}) } };`);
  const realFetch=W.fetch.bind(W);
  W.fetch=async(u,o)=>{ if(/client-glance/.test(String(u))){ const b=JSON.parse(o.body); W.__log.glance.push(b.axiscare_client_id);
      return new Response(JSON.stringify({ schedule:{ weekly_hours: b.axiscare_client_id==='901'?20:b.axiscare_client_id==='903'?12:0, lines:[] } }), { status:200 }); }
    return realFetch(u,o); };
  W.persist=async(k,v)=>{ W.__log.writes.push({ k, v:JSON.parse(JSON.stringify(v)) }); };
  W.tkMerge=async(apply,what)=>{ const m=DATA.ops_settings; const ch=apply(m, JSON.parse(JSON.stringify(m)))||[]; W.__log.merges.push({ what, ch }); return { changed:ch, error:null }; };
  W.ccConfirm=async()=>true; W.ccToast=()=>{}; W.opEvent=()=>{}; W.lsLoadFacts=async()=>{ LS.facts={ epOf:{}, scOf:{}, planOf:{} }; };
  W.ccIsOwner=()=>true; (0,eval)('ccIsOwner=window.ccIsOwner');
  (0,eval)("ME={ email:'owner@example.com', name:'Pat Owner' }; OPS_PEOPLE=[{ primary_email:'owner@example.com', full_name:'Pat Owner' }];");
  try{ localStorage.removeItem('cc_ref_scorecard_preview'); localStorage.removeItem('cc_va_tracker_preview'); }catch(e){}
  DATA.ops_settings={ lead_response_hours:{ days:[1,2,3,4,5], start:'08:00', end:'16:00' }, ad_spend:[ { month:'2026-12', channel:'facebook', dollars:293 }, { month:'2026-12', channel:'google_ads', dollars:620 } ] };
  DATA.referral_orgs=[ { id:'o1', name:'Maple Hospice', type:'Hospice' }, { id:'o2', name:'Lee Example', type:'Friends & Family' } ];
  DATA.care_assessments=[]; DATA.care_plans=[]; DATA.post_call_followups=[]; DATA.ops_items=[]; DATA.caregivers=[]; DATA.caregiver_availability=[];
  const web=(id,at,ref,extra)=>Object.assign({ id, first_name:'Web', last_name:id, phone:'4175550100', source:'Website', status:'New', created_at:at, assigned_coordinator:'Mary',
    contact_events:[{ at, channel:'web', direction:'in', outcome:'inquiry', actor:'family', ref:ref||'' }] }, extra||{});
  DATA.leads=[
    { id:'p1', first_name:'Ann', last_name:'Partner', client_first_name:'Opal', client_last_name:'Partner', source:'Referral', referral_org_id:'o1', status:'Converted', axiscare_client_id:'901', assessment_at:'2026-12-03T15:00:00Z', created_at:'2026-12-01T15:00:00Z' },
    { id:'p2', first_name:'Bea', last_name:'Partner', source:'Referral', referral_org_id:'o1', status:'Assessment Scheduled', assessment_at:'2026-12-22T15:00:00Z', created_at:'2026-12-02T15:00:00Z' },
    { id:'w1', first_name:'Cal', last_name:'Friend', source:'Phone', referral_org_id:'o2', status:'Converted', axiscare_client_id:'903', created_at:'2026-12-02T16:00:00Z' },
    web('g1','2026-12-01T10:00:00Z','Asked for a call from the Pricing page.'),
    web('f1','2026-12-03T02:00:00Z','Asked for a call from the website home page.'), web('f2','2026-12-04T02:00:00Z',''),
    web('f3','2026-12-05T02:00:00Z','VA COMMUNITY CARE. From the Veterans page. They said: example'),
    web('nomatch','2026-12-09T03:00:00Z','Asked for a call from the Wellness Care page.'),
    { id:'h1', first_name:'Dee', last_name:'Heard', source:'Phone', heard_about:'print', status:'Contacted', created_at:'2026-12-06T15:00:00Z' },
    { id:'u1', first_name:'Eve', last_name:'Unknown', source:'Phone', status:'Contacted', created_at:'2026-12-07T15:00:00Z' },
    { id:'u2', first_name:'Fay', last_name:'Unknown', source:'Phone', status:'Lost', created_at:'2026-12-08T15:00:00Z' },
    { id:'v1', first_name:'Gil', last_name:'Family', client_first_name:'Hank', client_last_name:'Veteran', source:'Phone', status:'Contacted', program_check:{ veteran:'yes' }, va_referral:{ enrolled:'yes' }, created_at:'2026-12-01T18:00:00Z' },
    { id:'s1', first_name:'Spam', last_name:'Seller', source:'Website', status:'New', spam:{ at:'2026-12-10T16:00:00Z', by:'owner@example.com' }, created_at:'2026-12-10T15:00:00Z' } ];
})();
"""
T = r"""
async()=>{
  const R=[], ok=(n,c,d)=>R.push([c?'PASS':'FAIL',n,c?'':JSON.stringify(d===undefined?'':d).slice(0,900)]); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  document.getElementById('appScreen').classList.add('on'); document.getElementById('signinScreen').style.display='none';
  const $=id=>document.getElementById(id);
  /* both switches OFF */
  switchTab('reports'); await sleep(400);
  ok('off: the Reports page has no scorecard', $('repScorecardCard').style.display==='none' && !$('repScorecard').innerText.trim());
  switchTab('leadsstarts'); await sleep(400);
  ok('off: the Leads page has no VA list', $('vatHost').style.display==='none' && !$('vatHost').innerHTML);
  /* scorecard ON */
  DATA.ops_settings.referral_scorecard_live=true;
  switchTab('reports'); $('reportRange').value='30'; renderReports(); await sleep(900);
  const card=()=>$('repScorecard').innerText;
  ok('on: the scorecard card shows on Reports', $('repScorecardCard').style.display==='' && /We know where/.test(card()), card().slice(0,300));
  ok('known share: 9 of 12 leads (75%), 3 unknown (a veteran who called with nothing recorded stays unknown), spam left out', /We know where 9 of 12 leads came from \(75%\)/.test(card()) && /3 unknown/.test(card()), card().slice(0,300));
  const sp=ch=>'$'+Math.round(RefScore.spendFor(DATA.ops_settings.ad_spend, ch, new Date(Date.now()-30*864e5).toISOString(), new Date().toISOString())).toLocaleString('en-US');
  const row=k=>document.querySelector('#repScorecard tr.rsc-g[data-g="'+k+'"]');
  ok('referral partners: 2 leads, 2 visits, 1 started, 20 hours from the AxisCare schedule', row('partner') && /^Referral partners/.test(row('partner').cells[0].innerText.replace(/^[▸▾]\s*/,'')) && row('partner').cells[1].innerText.startsWith('2') && row('partner').cells[3].innerText.startsWith('1') && row('partner').cells[4].innerText.trim()==='20', row('partner')&&row('partner').innerText);
  ok('a Friends & Family record is word of mouth, 12 hours', row('word') && row('word').cells[4].innerText.trim()==='12', row('word')&&row('word').innerText);
  ok('Google Ads matched from the website visit; December spend shared over the 30 days; 1 lead so cost per lead = spend', row('google_ads') && row('google_ads').cells[5].innerText.trim()===sp('google_ads') && row('google_ads').cells[6].innerText.trim()===sp('google_ads'), [row('google_ads')&&row('google_ads').innerText, sp('google_ads')]);
  ok('Facebook / Instagram: 3 leads, its share of $293, no starts said in red', row('facebook') && row('facebook').cells[1].innerText.startsWith('3') && row('facebook').cells[5].innerText.trim()===sp('facebook') && /no starts/.test(row('facebook').innerText), [row('facebook')&&row('facebook').innerText, sp('facebook')]);
  const cls=k=>(row(k)||{}).className||'';
  ok('best is marked green (partners and word of mouth), weakest red (the two paid channels that started nobody)', /rsc-best/.test(cls('partner')) && /rsc-best/.test(cls('word')) && /rsc-weak/.test(cls('facebook')) && /rsc-weak/.test(cls('google_ads')) && document.querySelectorAll('#repScorecard .rsc-chip.rsc-weak').length>=1, card());
  ok('Unknown shows with its own color, never ranked', row('unknown') && /rsc-unknown/.test(cls('unknown')) && row('unknown').cells[1].innerText.startsWith('3') && !/rsc-best|rsc-weak/.test(cls('unknown')), card());
  ok('the AxisCare hours were read through client-glance for the two clients only', window.__log.glance.slice().sort().join()==='901,903', window.__log.glance);
  RefScore.toggle('facebook'); await sleep(150);
  ok('open Facebook: the Hartwell page (2) and the Veterans page (1), the page each landed on', /Hartwell \(live-in\) page/.test(card()) && /Veterans page/.test(card()), card());
  RefScore.toggle('web'); await sleep(150);
  ok('an unmatched website form is shown by the page in its words', /Wellness care page/i.test(card()));
  /* VA tracker ON */
  DATA.ops_settings.va_tracker_live=true;
  switchTab('leadsstarts'); await sleep(500);
  const V=()=>$('vatHost').innerText;
  ok('on: the VA list shows on the Leads page, empty to start', $('vatHost').style.display==='' && /VA authorizations/.test(V()) && /none yet/.test(V()), V().slice(0,300));
  $('vatHost').querySelector('details').open=true; VaTrack.add(); await sleep(150);
  const opts=[...$('vat_lead').options].map(o=>o.textContent);
  ok('Add: the picker lists the veteran first, from the lead records', /Hank Veteran · veteran/.test(opts[1]), opts.slice(0,4));
  $('vat_lead').value='v1'; $('vat_hours').value='9'; $('vat_received').value='2026-12-08'; $('vat_end').value='2027-01-10'; $('vat_contact').value='Community care nurse';
  await VaTrack.save(document.createElement('button')); await sleep(200);
  const w=window.__log.writes.slice(-1)[0];
  ok('saved ON the veteran\'s lead (leads, va_auths), not a new slot', w && w.k==='leads' && w.v.id==='v1' && w.v.va_auths.length===1 && w.v.va_auths[0].hours_week===9 && w.v.va_auths[0].status==='received', w);
  ok('...the row links to the lead and both warnings show: not started in 10 days, ends in 23 days', /Hank Veteran/.test(V()) && /Received 10 days ago and not started/.test(V()) && /Ends in 23 days/.test(V()) && /1 needs attention/.test(V()), V());
  VaTrack.edit('v1', w.v.va_auths[0].id); await sleep(150);
  $('vat_status').value='started'; $('vat_start').value='2026-12-15'; await VaTrack.save(document.createElement('button')); await sleep(200);
  ok('marked Started: the not-started warning goes, the ending one stays', !/not started/.test(V()) && /Ends in 23 days/.test(V()), V());
  /* Settings */
  switchTab('settings'); await sleep(300); RefScore.settingsFill(); VaTrack.settingsFill();
  ok('Settings > Growth sources: both switches say On', /On\./.test($('rscSetNow').innerText) && /On\./.test($('vatSetNow').innerText));
  ok('the spend list shows the two December lines', $('rscSpendList').querySelectorAll('.rsc-spend-row').length===2);
  RefScore.spendAdd(); await sleep(50); const r0=$('rscSpendList').querySelector('.rsc-spend-row');
  r0.querySelector('select').value='facebook'; r0.querySelector('select').dispatchEvent(new Event('change')); r0.querySelector('input[type=month]').value='2026-12'; r0.querySelector('input[type=month]').dispatchEvent(new Event('change'));
  r0.querySelector('input[type=number]').value='50'; r0.querySelector('input[type=number]').dispatchEvent(new Event('change'));
  await RefScore.spendSave(document.createElement('button')); await sleep(50);
  ok('a second December line for Facebook is refused in her words', /two lines for 2026-12/.test($('rscSpendSaved').innerText), $('rscSpendSaved').innerText);
  RefScore.spendRemove(0); await sleep(50); r0.remove; const r1=$('rscSpendList').querySelector('.rsc-spend-row input[type=number]'); r1.value='300'; r1.dispatchEvent(new Event('change'));
  await RefScore.spendSave(document.createElement('button')); await sleep(50);
  ok('saving the list goes through the settings merge', /Saved/.test($('rscSpendSaved').innerText) && window.__log.merges.some(m=>m.what==='Growth sources'), [$('rscSpendSaved').innerText, window.__log.merges]);
  DATA.ops_settings.referral_scorecard_live=false; DATA.ops_settings.va_tracker_live=false; RefScore.settingsFill(); VaTrack.settingsFill();
  ok('off reads "as it was"', /Off\.\s*Leads > Reports is as it was/.test($('rscSetNow').innerText) && /Off\.\s*The Leads page is as it was/.test($('vatSetNow').innerText), [$('rscSetNow').innerText, $('vatSetNow').innerText]);
  RefScore.togglePreview(); VaTrack.togglePreview();
  ok('an owner can preview while off', RefScore.previewOn() && /only me|Stop previewing/.test($('rscPreviewBtn').innerText));
  DATA.ops_settings.referral_scorecard_live=true; DATA.ops_settings.va_tracker_live=true;
  return R;
}
"""
with sync_playwright() as pw:
    b = pw.chromium.launch(); pg = b.new_page(viewport={'width': 1360, 'height': 1000})
    pg.route('**/*', lambda r: r.abort() if 'supabase.co' in r.request.url else r.continue_())
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto(os.environ.get('HUB_URL', 'http://localhost:8765') + '/index.html?proof=growth'); pg.wait_for_timeout(1200)
    pg.evaluate('s=>(0,eval)(s)', STUB)
    R = pg.evaluate(T)
    pg.evaluate("async()=>{ switchTab('reports'); document.getElementById('reportRange').value='30'; renderReports(); }"); pg.wait_for_timeout(900)
    el = pg.query_selector('#repScorecardCard')
    if el: el.screenshot(path='tests/browser/growth-sources.png')
    pg.evaluate("async()=>{ switchTab('leadsstarts'); }"); pg.wait_for_timeout(600)
    pg.evaluate("()=>{ const d=document.querySelector('#vatHost details'); if(d) d.open=true; }")
    el = pg.query_selector('#vatHost')
    if el: el.screenshot(path='tests/browser/va-tracker.png')
    pg.evaluate("()=>{ try{ localStorage.removeItem('cc_ref_scorecard_preview'); localStorage.removeItem('cc_va_tracker_preview'); }catch(e){} }")
    R.append(['PASS' if not [e for e in errs if 'supabase' not in e] else 'FAIL', 'no page errors', errs[:3]]); b.close()
for s_, n, d in R: print(s_, '·', n, '' if s_ == 'PASS' else d)
print(sum(r[0] == 'PASS' for r in R), '/', len(R))
import sys; sys.exit(0 if all(r[0] == 'PASS' for r in R) else 1)
