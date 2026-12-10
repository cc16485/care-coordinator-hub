"""2026-12-09 · Send tomorrow at 8 AM on the offer form (Katlin: "mark it right after interview and it does not send the
hiring texts and email until the next morning"). Offline, made-up data; every server call is answered here, nothing is
sent or saved. (HUB_URL=file://<this folder> python3 tests/browser/offer_morning_look.py)"""
import os
from playwright.sync_api import sync_playwright
H = open('/Users/samantha/Claude/Projects/cc-hub-live/.claude/g1a_harness.js').read()
URL = os.environ.get('HUB_URL', 'http://localhost:8765')
SHOTS = os.environ.get('SHOTS', '/tmp')
T = r"""
async()=>{
  const R=[], ok=(n,c,d)=>R.push([c?'PASS':'FAIL',n,c?'':JSON.stringify(d===undefined?'':d).slice(0,500)]); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  document.getElementById('appScreen').classList.add('on'); document.getElementById('signinScreen').style.display='none'; await sleep(600);
  (0,eval)("ME={ email:'katlin@mo-care.com', name:'Katlin' };"); CC_ROLES=['care_coordinator']; CC_ROLES_CHECKED=true;
  (0,eval)(`AP_POS = [ { key:'caregiver', label:'Caregiver', active:true, pay_min:16, sort:1 } ];
    AP_ROWS = [ { id:'00000000-0000-4000-8000-000000000001', first_name:'Alex', last_name:'Sample', phone:'5735550101', position:'caregiver', job_type:'Part time' } ];
    DATA.pay_rates = [ { id:'rates', rates:{ caregiver:{min:16} } } ];
    if(typeof trainHubTok==='function') trainHubTok = async()=>'t';`);
  sb.auth.getSession=async()=>({ data:{ session:{ access_token:'t' } } });
  const sent=[]; const realFetch=window.fetch;
  window.fetch=async(u,o)=>{ const s=String(u);
    if(s.includes('/functions/v1/job-offer')){ const b=JSON.parse(o.body); sent.push(b);
      const morning=b.offer.send_morning===true;
      return new Response(JSON.stringify({ id:'off1', onboarding_path:'new', offer_sent: morning
        ? { sms:false, email:false, held:true, practice:false, send_at:'2026-12-10T14:00:00.000Z' }
        : { sms:true, email:true, held:false, practice:false } }),{status:200}); }
    return realFetch(u,o); };
  const $=id=>document.getElementById(id), vis=id=>{ const el=$(id); return !!(el && el.offsetParent!==null); };

  apToOffer('00000000-0000-4000-8000-000000000001'); await sleep(700);
  ok('the offer form has the Send tomorrow at 8 AM box, not ticked', vis('jo_morning') && !$('jo_morning').checked && /Send tomorrow at 8 AM \(Central\)/.test($('jo_morning').parentElement.innerText));
  $('jo_morning').checked=true; $('jo_morning').scrollIntoView({block:'center'});
  $('jo_morning').dispatchEvent(new Event('change'));
  ok('...ticking it changes the button to Save offer, send at 8 AM', $('jo_send').textContent==='Save offer, send at 8 AM', $('jo_send').textContent);
  await submitJobOffer(); await sleep(400);
  ok('ticked: the offer goes with send_morning true', sent[0] && sent[0].offer.send_morning===true, sent[0] && sent[0].offer);
  const st=$('jo_steps').innerText;
  ok('...the done list says when, in Central, and that nothing went tonight', /Their offer letter text and email go at Thursday.* 8:00 AM Central\. Nothing was sent tonight\./.test(st), st);
  ok('...and does not claim it was sent', !/Offer letter link sent by/.test(st), st);
  joReset();
  ok('a new offer starts with the box unticked again', !$('jo_morning').checked);
  /* sending reloads the applicants (offline: none), so the made-up row is put back */
  (0,eval)(`AP_ROWS = [ { id:'00000000-0000-4000-8000-000000000001', first_name:'Alex', last_name:'Sample', phone:'5735550101', position:'caregiver', job_type:'Part time' } ];`);
  sent.length=0; apToOffer('00000000-0000-4000-8000-000000000001'); await sleep(700);
  await submitJobOffer(); await sleep(400);
  ok('unticked: send_morning false, sent straight away as before', sent[0] && sent[0].offer.send_morning===false && /Offer letter link sent by text \+ email/.test($('jo_steps').innerText), [sent[0] && sent[0].offer.send_morning, $('jo_steps').innerText]);
  return R;
}
"""
with sync_playwright() as pw:
    b = pw.chromium.launch(); pg = b.new_page(viewport={'width': 1300, 'height': 1000})
    pg.route('**/*', lambda r: r.abort() if 'supabase.co/rest' in r.request.url or 'supabase.co/auth' in r.request.url else r.continue_())
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto(URL + '/index.html?proof=offermorning'); pg.wait_for_timeout(1200)
    pg.evaluate('s=>(0,eval)(s)', H)
    R = pg.evaluate(T); R.append(['PASS' if not errs else 'FAIL', 'no page errors', errs[:3]])
    pg.evaluate("()=>{ (0,eval)(\"AP_ROWS=[{ id:'00000000-0000-4000-8000-000000000001', first_name:'Alex', last_name:'Sample', phone:'5735550101', position:'caregiver', job_type:'Part time' }]\"); apToOffer('00000000-0000-4000-8000-000000000001'); }"); pg.wait_for_timeout(900)
    pg.evaluate("()=>{ const m=document.getElementById('jo_morning'); m.checked=true; m.scrollIntoView({block:'center'}); }"); pg.wait_for_timeout(200)
    pg.screenshot(path=os.path.join(SHOTS, 'offer_morning_box.png'))
    b.close()
for s_, n, d in R: print(s_, '·', n, '' if s_ == 'PASS' else d)
print(sum(r[0] == 'PASS' for r in R), '/', len(R))
