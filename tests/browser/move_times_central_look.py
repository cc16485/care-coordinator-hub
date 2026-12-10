"""2026-12-09 · Move Interview shows Missouri (Central) time on a computer set to Vietnam time (Katlin: "make interview
times the time it would be for the applicant not the time in vietnam"). Offline, every server answer faked, browser
clock set to Asia/Ho_Chi_Minh. (python3 tests/browser/move_times_central_look.py)
HUB_URL defaults to http://localhost:8765; point it at your own copy if that port serves another folder."""
import os
from playwright.sync_api import sync_playwright
H = open(os.environ.get('HUB_HARNESS', '/Users/samantha/Claude/Projects/cc-hub-live/.claude/g1a_harness.js')).read()
URL = os.environ.get('HUB_URL', 'http://localhost:8765')
T = r"""
async()=>{
  const R=[], ok=(n,c,d)=>R.push([c?'PASS':'FAIL',n,c?'':JSON.stringify(d===undefined?'':d).slice(0,700)]); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  /* Tue Dec 15 2026 4:30 PM Central = 22:30 UTC = Wed 5:30 AM Vietnam; 2:00 PM Central = 20:00 UTC = Wed 3:00 AM Vietnam */
  window.__V='2026-12-15T22:30:00Z'; window.__D='2026-12-15T20:00:00Z';
  (0,eval)(`AP_ROWS=[{ id:'k1', first_name:'Kay', last_name:'Test', status:'reviewing' }];
    AP_BOOK={ k1:{ status:'booked', starts_at:'2026-12-14T22:30:00Z' } };
    AP_PROF={ id:'k1', first_name:'Kay', last_name:'Test', status:'reviewing' };
    sb.rpc=async(fn,a)=>{ if(fn==='interview_open_slots') return { data:[{ starts_at: window.__D },{ starts_at: window.__V }], error:null };
      if(fn==='interview_video_times') return { data:[{ starts_at: window.__V }], error:null };
      return { data:null, error:null }; };`);
  const slots=document.getElementById('apBookSlots');
  await apBookFor('k1'); await sleep(150);
  const txt=slots.innerText, btns=[...slots.querySelectorAll('button.fb')].map(b=>b.innerText.trim());
  ok('the browser really is on Vietnam time', new Date(window.__D).getHours()===3 && new Date().getTimezoneOffset()===-420, [new Date(window.__D).getHours(), new Date().getTimezoneOffset()]);
  ok('says the times are Central (Missouri) time', /Central \(Missouri\) time/.test(txt), txt);
  ok('day is the Missouri day (Tuesday), not Wednesday in Vietnam', /Tuesday, Dec 15/.test(txt) && !/Wednesday/.test(txt), txt);
  ok('2:00 PM shows as 2:00 PM, not 3:00 AM', btns.includes('2:00 PM') && !/3:00 AM/.test(txt), btns);
  ok('4:30 PM video time is marked with the camera', btns.includes('4:30 PM 🎥'), btns);
  slots.querySelectorAll('button.fb')[1].click(); await sleep(80);
  const ask=document.getElementById('apBookAsk').innerText;
  ok('the move question says the Central times too', /Monday, December 14.*4:30 PM/.test(ask) && /Tuesday, December 15.*4:30 PM/.test(ask), ask);
  return R;
}
"""
with sync_playwright() as pw:
    b = pw.chromium.launch(); ctx = b.new_context(timezone_id='Asia/Ho_Chi_Minh'); pg = ctx.new_page()
    pg.route('**/*', lambda r: r.abort() if 'supabase.co' in r.request.url else r.continue_())
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto(URL + '/index.html?proof=movecentral'); pg.wait_for_timeout(1200)
    pg.evaluate('s=>(0,eval)(s)', H)
    R = pg.evaluate(T); R.append(['PASS' if not errs else 'FAIL', 'no page errors', errs[:3]]); b.close()
for s_, n, d in R: print(s_, '·', n, '' if s_ == 'PASS' else d)
print(sum(r[0] == 'PASS' for r in R), '/', len(R))
