"""On call now (oncall-now.js on the Hub): an open shift shows who is on call. The PRN Team page half of this test went with
the page (2026-12-11 HER WORD: everyone looks in AxisCare for open shifts). Offline, made-up data; every
server call is answered here, nothing is sent or saved. (PORT=<static server port> python3 tests/browser/prn_oncall_look.py)"""
import os, json
from playwright.sync_api import sync_playwright
PORT = os.environ.get('PORT', '8811')
TERMS = "PRN CNA On-Call Expectations\nWhen you sign up for an on-call shift, families are counting on you.\n1. On call comes in two shifts: daytime, 7am to 7pm, and overnight, 7pm to 7am.\n2. Keep your phone on and with you. Answer the office, or call back, within 15 minutes.\n3. Be ready to start a shift within 1 hour.\n4. If the office calls you about an open shift during your on-call time, you cover it.\n5. If you don't answer the office within 15 minutes, or you don't cover the shift, you won't be paid for that on-call shift, and you won't be able to sign up for on call again.\n6. If something comes up, call the office at least 24 hours before your on-call shift starts. To stop an every-week on-call shift, call the office at least 24 hours before the next one starts."  # her approved words, all six points (the server sends these)
def slots():
    out = []
    for i in range(28):
        d = f'2026-{10 if i < 3 else 11}-{29 + i if i < 3 else i - 2:02d}'
        r = { 'date': d, 'day': { 'state': 'open' }, 'overnight': { 'state': 'open' } }
        if i == 0: r = dict(r, day={ 'state': 'past' })
        if i == 2: r = dict(r, day={ 'state': 'mine', 'can_give_back': True }, overnight={ 'state': 'taken' })
        if i == 3: r = dict(r, overnight={ 'state': 'asked', 'id': 41 })
        if i == 5: r = dict(r, overnight={ 'state': 'closed' })   # 2026-10-30: not offered
        out.append(r)
    return out
def view(**su):
    base = { 'ready': True, 'waiting': False, 'terms': TERMS, 'version': 'v1234abcd', 'signed': True, 'signed_before': True, 'blocked': False, 'days': 28, 'give_back_hours': 24, 'slots': slots() }
    base.update(su)
    return { 'ok': True, 'preview': False, 'live': True, 'today': '2026-10-29', 'first': 'Grace', 'team': 'cna', 'team_label': 'PRN CNA Team', 'since': '2026-03-14', 'on_schedule': True,
      'looking': { 'on': False }, 'offered': [], 'clients': [], 'thanks': [], 'courses': [], 'office': '(417) 234-8494',
      'hours': { 'windows': {}, 'target_hours': None, 'outside_ok': False, 'updated_at': None, 'short_notice_ok': None, 'break_until': None },
      'oncall': { 'pattern': None, 'confirmed': [], 'patterns': { 'every_weekend': 'Every weekend' }, 'words': 'On call comes in two shifts: daytime, 7am to 7pm, and overnight, 7pm to 7am the next morning.', 'signup': base } }
R = []; ok = lambda n, c, d='': R.append(('PASS' if c else 'FAIL', n, '' if c else str(d)[:500]))

with sync_playwright() as pw:
    # 26: "On call now" on an open shift (oncall-now.js on the Hub)
    b = pw.chromium.launch(); pg = b.new_page(viewport={'width': 1300, 'height': 1000}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.route('**/*', lambda r: r.abort() if 'supabase.co/rest' in r.request.url or 'supabase.co/auth' in r.request.url else r.continue_())
    pg.goto(f'http://localhost:{PORT}/index.html?proof=oncallnow'); pg.wait_for_timeout(1500)
    out = pg.evaluate("""async () => {
      const R=[], ok=(n,c,d)=>R.push([c?'PASS':'FAIL',n,c?'':JSON.stringify(d===undefined?'':d).slice(0,500)]); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
      window.ccConfirm=async()=>true; (0,eval)('ccConfirm=window.ccConfirm'); let alerted=''; window.ccAlert=(m)=>{alerted=m}; (0,eval)('ccAlert=window.ccAlert');
      (0,eval)("ME={ email:'samantha@mo-care.com', name:'Samantha Troutman' };"); CC_ROLES=['owner_admin']; CC_ROLES_CHECKED=true; CC_ROLE_BY_EMAIL['samantha@mo-care.com']=['owner_admin'];
      sb.auth.getSession=async()=>({ data:{ session:{ access_token:'t' } } });
      let NOW={ ok:true, live:false, cases:[{ case_id:'cv1', oncall_id:7, applicant_id:'g', name:'Grace Hill', first:'Grace', date:'2026-11-02', slot:'day', slot_word:'Daytime, 7am to 7pm', phone:'+14175550101', outcome:null, hold_until:null }] };
      const CALLS=[]; const real=window.fetch;
      window.fetch=async(u,o)=>{ if(String(u).includes('/functions/v1/prn-week')){ const b=JSON.parse(o.body); CALLS.push(b);
        if(b.action==='oncall_now') return new Response(JSON.stringify(NOW),{status:200});
        if(b.action==='oncall_mark') return new Response(JSON.stringify(b.kind==='covering'?{outcome:'covering',on_case:'added',linked:true}:{outcome:'missed',name:'Grace Hill',taken_back:[{date:'2026-11-07',shift:'overnight',kind:'confirmed'}],failed:[]}),{status:200}); }
        return real(u,o); };
      const c={ id:'cv1', status:'open', client:'Ruth Lane', shift_date:'2026-11-02', shift_time:'09:00-13:00', asked:[] };
      ok('nothing before it has loaded', ONC.html(c)==='');
      await ONC.load(true); await sleep(30);
      let h=ONC.html(c), d=document.createElement('div'); d.innerHTML=h; document.body.appendChild(d);
      ok('switch off, owner: "On call now: Grace Hill", marked practice, nothing waits', /On call now: Grace Hill/.test(d.innerText) && /Practice: only owners see this, and nothing waits/.test(d.innerText) && /\\(daytime, 7am to 7pm\\)/.test(d.innerText), d.innerText);
      ok('...Call from the office line (the Hub call button), and the three outcomes', !!d.querySelector('[data-oc-phone="+14175550101"]') && /Covering it/.test(d.innerText) && /Didn't answer in 15 minutes/.test(d.innerText) && /Didn't cover the shift/.test(d.innerText), d.innerHTML.slice(0,600));
      ok('...a closed case or another case: nothing', ONC.html(Object.assign({},c,{status:'filled'}))==='' && ONC.html(Object.assign({},c,{id:'cv2'}))==='');
      CC_ROLES=['care_coordinator']; CC_ROLE_BY_EMAIL['samantha@mo-care.com']=['care_coordinator'];
      ok('...switch off, not an owner: nothing', ONC.html(c)==='');
      NOW.live=true; NOW.cases[0].hold_until='2026-11-02T14:20:00Z'; await ONC.load(true); d.innerHTML=ONC.html(c);
      ok('switch on: everyone sees it, no practice; the texts wait until a time', /On call now/.test(d.innerText) && !/Practice/.test(d.innerText) && /The automatic texts wait until \\d/.test(d.innerText), d.innerText);
      await ONC.mark('cv1',7,'covering'); await sleep(30);
      ok('Covering it sends it for this case', CALLS.some(x=>x.action==='oncall_mark' && x.kind==='covering' && x.case_id==='cv1' && x.oncall_id===7));
      NOW.cases[0].outcome={ kind:'covering', word:'Covering it', by:'Krystal', at:'2026-11-02T14:05:00Z' }; NOW.cases[0].hold_until=null; await ONC.load(true); d.innerHTML=ONC.html(c);
      ok('...then it shows "Covering it", who recorded it, and only "Didn\\'t cover the shift after all"', /Covering it/.test(d.innerText) && /recorded by Krystal/.test(d.innerText) && /Didn't cover the shift after all/.test(d.innerText) && !/Didn't answer in 15/.test(d.innerText), d.innerText);
      await ONC.mark('cv1',7,'not_covered'); await sleep(30);
      ok('a miss: sent, then says what was taken back and to call them', CALLS.some(x=>x.action==='oncall_mark' && x.kind==='not_covered') && /Taken back: Nov 7 overnight/.test(alerted) && /Call them/.test(alerted), alerted);
      return R; }""")
    R += [tuple(x) for x in out]
    ok('no page errors (Hub)', not errs, errs); b.close()
for s, n, d in R: print(s, '·', n, d)
print(f"{sum(1 for r in R if r[0] == 'PASS')} / {len(R)}")
