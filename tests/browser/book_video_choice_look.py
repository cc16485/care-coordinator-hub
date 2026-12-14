"""2026-12-14 · Book/Move asks "video or in person?" first (Samantha's build pick from 12-04, Krystal's ask).
Offline, made-up applicant, every server answer faked. Serves this folder itself on a free port.
(python3 tests/browser/book_video_choice_look.py)"""
import os, threading, functools, http.server, socketserver
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
H = open(os.environ.get('HUB_HARNESS', '/Users/samantha/Claude/Projects/cc-hub-live/.claude/g1a_harness.js')).read()
srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:%d' % srv.server_address[1]
T = r"""
async()=>{
  const R=[], ok=(n,c,d)=>R.push([c?'PASS':'FAIL',n,c?'':JSON.stringify(d===undefined?'':d).slice(0,700)]); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  window.__RPC=[];
  const day=(n,h)=>{ const d=new Date(); d.setDate(d.getDate()+n); d.setHours(h,0,0,0); return d.toISOString(); };
  window.__OLD=day(1,10); window.__V1=day(2,9); window.__V2=day(3,18); window.__O1=day(2,14);
  (0,eval)(`AP_ROWS=[{ id:'n1', first_name:'Pat', last_name:'Test', status:'reviewing' }];
    AP_BOOK={ n1:{ status:'booked', starts_at: window.__OLD, video: true } };
    AP_PROF={ id:'n1', first_name:'Pat', last_name:'Test', status:'reviewing' };
    apLoad=async()=>{};
    sb.rpc=async(fn,a)=>{ window.__RPC.push([fn,a]);
      if(fn==='interview_open_slots') return { data:[{starts_at:window.__V1},{starts_at:window.__O1},{starts_at:window.__V2}], error:null };
      if(fn==='interview_video_times') return { data:[{starts_at:window.__V1},{starts_at:window.__V2}], error:null };
      return { data:null, error:null }; };`);
  const slots=document.getElementById('apBookSlots');
  const shown=()=>[...slots.querySelectorAll('.apHowTime')].filter(b=>b.style.display!=='none' && b.closest('.apHowDay').style.display!=='none').map(b=>b.dataset.video);
  await apBookFor('n1'); await sleep(150);
  ok('the picker asks "video or in person?" with three choices', /Ask them: video or in person\?/.test(slots.innerText) && slots.querySelectorAll('.apHowBtn').length===3, slots.innerText);
  ok('moving a video interview starts on Video and says so', /booked as video now/.test(slots.innerText) && slots.querySelector('.apHowBtn[data-how="video"]').getAttribute('aria-pressed')==='true');
  ok('...and shows only the 2 video times', JSON.stringify(shown())==='["1","1"]', shown());
  apBookHow('office'); await sleep(30);
  ok('In person shows only the office time', JSON.stringify(shown())==='["0"]', shown());
  apBookHow('either'); await sleep(30);
  ok('Either shows all 3', shown().length===3, shown());
  apBookHow('office'); slots.querySelector('.apHowTime[data-video="0"]').click(); await sleep(80);
  const ask=document.getElementById('apBookAsk');
  ok('the confirm says in person', /\(🏢 in person\)\?/.test(ask.innerText), ask.innerText);
  document.getElementById('apBookYes').click(); await sleep(150);
  const mv=window.__RPC.find(r=>r[0]==='interview_reschedule');
  ok('Move it moves to the in-person time (p_by office)', mv && mv[1].p_starts===window.__O1 && mv[1].p_by==='office', window.__RPC);
  /* no video hours at all: no question, every time shown */
  (0,eval)(`AP_BOOK={}; const o=sb.rpc; sb.rpc=async(fn,a)=> fn==='interview_video_times' ? { data:[], error:null } : o(fn,a);`);
  await apBookFor('n1'); await sleep(150);
  ok('with no video hours the question is not asked and every time shows', !/video or in person/.test(slots.textContent) && shown().length===3 && document.getElementById('apHowNone').style.display==='none', slots.textContent);
  slots.querySelector('.apHowTime').click(); await sleep(80);
  ok('...booking confirm still reads Book Pat in for ...?', /Book Pat in for .+\?/.test(document.getElementById('apBookAsk').innerText));
  ok('no em dashes', !/—/.test(document.getElementById('apBookCard').innerText));
  return R;
}
"""
with sync_playwright() as pw:
    b = pw.chromium.launch(); pg = b.new_page()
    pg.route('**/*', lambda r: r.abort() if 'supabase.co' in r.request.url else r.continue_())
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto(URL + '/index.html?proof=bookvideo'); pg.wait_for_timeout(1500)
    pg.evaluate('s=>(0,eval)(s)', H)
    R = pg.evaluate(T); R.append(['PASS' if not errs else 'FAIL', 'no page errors', errs[:3]]); b.close()
srv.shutdown()
for s_, n, d in R: print(s_, '·', n, '' if s_ == 'PASS' else d)
print(sum(r[0] == 'PASS' for r in R), '/', len(R))
