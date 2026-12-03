"""SOPs: how-to videos (2026-12-03, her ask: "rework the SOPs to add the videos in whenever we can").
The real Hub page, offline, with made-up procedures. Checks: the Procedures page shows a How-to videos row; each card opens
its procedure (or the Ride to Work page); a procedure with a video shows a "Video" tag in the list and the video at the top
when opened (loads only when played); one without a video shows none; every video and poster file is in the repo; the
Running Payroll page carries its video; no em dash. (python3 tests/browser/sop_videos_look.py)"""
import sys, pathlib, re
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[2]
src = (ROOT / 'tests/browser/team_work_look.py').read_text()
STUB = re.search(r'STUB = r"""(.*?)"""', src, re.S).group(1)
EXTRA = r"""
(()=>{
  DATA.sop_library=[
    { id:'sop_calloff', title:'A caregiver calls off: finding coverage', moment:'ongoing', status:'published', state:'MO', when:'Made-up when.', steps:['Made-up step'] },
    { id:'sop_separation', title:'Final warnings, terminations and caregiver offboarding', moment:'caregivers', status:'published', state:'MO', when:'Made-up when.', steps:['Made-up step'] },
    { id:'sop_fall', title:'A fall, injury or hospital trip', moment:'wrong', status:'published', state:'MO', when:'Made-up when.', steps:['Made-up step'] } ];
})();
"""
T = r"""
async()=>{
  const R=[], ok=(n,c,d)=>R.push([c?'PASS':'FAIL',n,c?'':JSON.stringify(d===undefined?'':d).slice(0,500)]); const sleep=ms=>new Promise(r=>setTimeout(r,ms)); const $=id=>document.getElementById(id);
  document.getElementById('appScreen').classList.add('on'); document.getElementById('signinScreen').style.display='none';
  (0,eval)("ME={ email:'mary@mo-care.com', name:'Mary Test', shift:'day' };");
  switchTab('sops'); await sleep(300);
  const cards=[...document.querySelectorAll('#sop-videos .sop-vid')];
  ok('Procedures shows a How-to videos row with six videos', /How-to videos/.test($('sop-videos').textContent) && cards.length===6, cards.length);
  const files=[]; cards.forEach(c=>files.push(c.querySelector('img').getAttribute('src')));
  const card=t=>[...document.querySelectorAll('#sop-doc-list .card')].find(c=>c.textContent.includes(t));
  ok('a procedure with a video is tagged in the list', /▶ Video/.test(card('calls off').textContent) && /▶ Video/.test(card('offboarding').textContent));
  ok('a procedure without one is not', !/▶ Video/.test(card('A fall').textContent));
  cards.find(c=>c.dataset.vid==='calloff').click(); await sleep(250);
  const v=document.querySelector('#sop-viewer-body video');
  ok('the call-off video card opens its procedure with the video at the top', /calls off/.test($('sop-viewer-body').textContent) && v && /academy-media\/video-calloff\.mp4$/.test(v.querySelector('source').getAttribute('src')) && v.getAttribute('preload')==='none' && v.compareDocumentPosition(document.querySelector('#sop-viewer-body ol'))===Node.DOCUMENT_POSITION_FOLLOWING);
  ok('...and says it is narrated by Samantha', /narrated by Samantha/.test(v.getAttribute('aria-label')));
  sopOpenDoc('sop_fall'); await sleep(150);
  ok('a procedure without a video shows none', !document.querySelector('#sop-viewer-body video'));
  sopCloseDoc(); await sleep(150);
  document.querySelector('#sop-videos .sop-vid[data-vid="ride"]').click(); await sleep(300);
  ok('the Ride to Work card opens the Ride to Work page', (0,eval)('activeTab')==='ridehelp');
  switchTab('sops'); await sleep(200);
  document.querySelector('#sop-videos .sop-vid[data-vid="payroll"]').click(); await sleep(300);
  ok('the payroll card opens the Running payroll page', $('sop-viewer-page').style.display==='block' && /payroll\.html/.test($('sop-viewer-page').src||$('sop-viewer-page').getAttribute('src')||''));
  const all=['academy-media/video-separation.mp4','academy-media/video-verify.mp4','academy-media/video-calloff.mp4','academy-media/video-payroll.mp4','prn-welcome.mp4','ride-video/booking-ride-to-work.mp4'].concat(files);
  const miss=[]; for(const f of all){ const r=await fetch(f,{method:'HEAD'}); if(!r.ok) miss.push(f); }
  ok('every video and poster is in the Hub repo', !miss.length, miss);
  const pay=await (await fetch('payroll.html')).text();
  ok('the Running Payroll page carries its video', /<source src="academy-media\/video-payroll\.mp4"/.test(pay) && /preload="none"/.test(pay));
  ok('no em or en dash in the videos row', !/[—–]/.test($('sop-videos').textContent));
  return R;
}
"""
MIME = {'.html':'text/html', '.js':'application/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.webp':'image/webp', '.mp4':'video/mp4', '.json':'application/json', '.webmanifest':'application/json'}
def serve(route):
    url = route.request.url
    if 'supabase.co' in url: return route.abort()
    if not url.startswith('http://teamwork.local/'): return route.continue_()
    p = (ROOT / url.split('http://teamwork.local/', 1)[1].split('?')[0].split('#')[0])
    if not p.is_file(): return route.fulfill(status=404, body='')
    route.fulfill(status=200, body=b'' if route.request.method == 'HEAD' else p.read_bytes(), content_type=MIME.get(p.suffix, 'application/octet-stream'))
with sync_playwright() as pw:
    b = pw.chromium.launch(); pg = b.new_context(viewport={'width': 1280, 'height': 900}, timezone_id='America/Chicago').new_page()
    pg.route('**/*', serve)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto('http://teamwork.local/index.html?proof=sopvideos'); pg.wait_for_timeout(1500)
    pg.evaluate('s=>(0,eval)(s)', STUB); pg.evaluate('s=>(0,eval)(s)', EXTRA)
    R = pg.evaluate(T); R.append(['PASS' if not errs else 'FAIL', 'no page errors', errs[:3]])
    b.close()
for s_, n, d in R: print(s_, '·', n, '' if s_ == 'PASS' else d)
print(sum(r[0] == 'PASS' for r in R), '/', len(R))
sys.exit(0 if all(r[0] == 'PASS' for r in R) else 1)
