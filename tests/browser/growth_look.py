"""Growth Scoreboard (2026-12-18, her "Build it now"). The real growth.html, offline, Wed Feb 10 2027 10 AM Missouri, with
made-up weeks, leads and clients. Checks the tiles (last week, its goal, ahead or behind, this week so far plus scheduled),
the chart, the funnel table, what moved (a drop with its save step and whether the shared task was made), that the page only
READS, and the words. Then the real Hub page: the Growth tab hides from the office while ops_settings.growth_scoreboard_live
is off (owners see it), shows once it is on, opens growth.html inside the Hub, and Settings has both switches, off.
(python3 tests/browser/growth_look.py; SHOTS=<dir> for a picture)"""
import os, sys, json, re, pathlib, subprocess
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[2]
SHOTS = os.environ.get('SHOTS')
MIME = {'.html':'text/html', '.js':'application/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.json':'application/json', '.webmanifest':'application/json'}

# 14 made-up weeks from Mon Nov 2 2026 to Mon Feb 1 2027 (ended) plus this week Feb 8 (so far plus scheduled).
# Client 11 (Pat F.) drops from 20 to 10 hours in the week of Feb 1 and stays down. Client 15 (Ned T.) starts Feb 1.
# Client 10 (Ada M.) has a holiday dip in the week of Dec 21 that bounces back. Client 30 is a live-in, 7 days a week.
def weeks():
    import datetime as dt
    out, mon = [], dt.date(2026, 11, 2)
    for i in range(15):
        m = (mon + dt.timedelta(days=7 * i)).isoformat()
        c = {'10': {'h': 8 if m == '2026-12-21' else 20, 'd': 0, 'dh': 0, 'n': 'Ada M.'},
             '11': {'h': 10 if m >= '2027-02-01' else 20, 'd': 0, 'dh': 0, 'n': 'Pat F.'},
             '12': {'h': 400 + 4 * i, 'd': 0, 'dh': 0, 'n': 'Lee W.'},
             '30': {'h': 0, 'd': 7, 'dh': 168, 'n': 'Kim N.'}}
        if m >= '2027-02-01': c['15'] = {'h': 12 if m == '2027-02-01' else 18, 'd': 0, 'dh': 0, 'n': 'Ned T.'}
        hourly = round(sum(x['h'] for x in c.values()), 1)
        out.append({'id': m, 'week': m, 'closed': m < '2027-02-08', 'hourly': hourly, 'live_in_days': 7, 'live_in_hours': 168, 'clients': c})
    out.append({'id': '__meta__', 'read_at': '2027-02-10T12:05:00Z'})
    return out
DB = {
  'growth_weeks': weeks(),
  'growth_lost_hours': [{'id': 'lh_11_2027-02-01', 'client_id': '11', 'name': 'Pat F.', 'week': '2027-02-01', 'kind': 'dropped', 'task_made_at': '2027-02-09T13:40:00Z'}],
  'leads': [{'id': 'L1', 'created_at': '2027-02-02T16:00:00Z', 'assessment_at': 'Thursday, February 4, 2027 10:00 AM'},
            {'id': 'L2', 'created_at': '2027-02-03T16:00:00Z'}, {'id': 'L3', 'created_at': '2027-02-03T16:00:00Z', 'spam': True}],
  'care_assessments': [], 'client_status_log': [{'id': 'latest', 'map': {'11': 'Active'}}], 'ops_settings': {},
}
FAKE_SB = r"""
window.__calls=[]; window.__DB=%s;
window.supabase={ createClient(){ return {
  auth:{ getSession:async()=>({ data:{ session:{ access_token:'t', user:{ email:'mary@example.test' } } } }), signInWithPassword:async()=>({ data:{}, error:null }) },
  rpc:async(n,a)=>{ window.__calls.push(['rpc',n]); return { data:null, error:null }; },
  from(t){ let keys=null; const p={ select(){ return p; }, in(k,v){ keys=v; return p; }, eq(){ return p; },
    insert(){ window.__calls.push(['insert',t]); return p; }, update(){ window.__calls.push(['update',t]); return p; }, upsert(){ window.__calls.push(['upsert',t]); return p; }, delete(){ window.__calls.push(['delete',t]); return p; },
    then(a){ window.__calls.push(['select',t,keys]); return Promise.resolve({ data:(keys||[]).filter(k=>k in window.__DB).map(k=>({ key:k, data:window.__DB[k] })), error:null }).then(a); } }; return p; } }; } };
""" % json.dumps(DB)

def serve_page(route):
    url = route.request.url
    if url.startswith('http://gs.local/'):
        p = ROOT / url.split('http://gs.local/', 1)[1].split('?')[0].split('#')[0]
        return route.fulfill(status=200, body=p.read_bytes(), content_type=MIME.get(p.suffix, 'application/octet-stream')) if p.is_file() else route.fulfill(status=404, body='')
    if 'supabase-js' in url: return route.fulfill(status=200, body=FAKE_SB, content_type='application/javascript')
    if 'fonts.g' in url: return route.fulfill(status=200, body='', content_type='text/css')
    return route.abort()

T1 = r"""
async()=>{
  const R=[], ok=(n,c,d)=>R.push([c?'PASS':'FAIL',n,c?'':JSON.stringify(d===undefined?'':d).slice(0,500)]); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  await sleep(400);
  const $=id=>document.getElementById(id), tiles=[...document.querySelectorAll('.tile')].map(t=>t.innerText.replace(/\s+/g,' '));
  ok('signed in with the Hub session (no sign-in box)', $('gate').classList.contains('hide') && !$('app').classList.contains('hide'));
  ok('the lead line names the goal', /1,000 a week by the week of Jun 21 to 27/.test($('lead').innerText) && /\+15\.4 hours a week from 569 in the week of Dec 7 to 13/.test($('lead').innerText), $('lead').innerText);
  ok('last week tile: Feb 1 to 7, hourly and live-in apart', /Last week, Feb 1 to 7/.test(tiles[0]) && /hourly hours, plus 7 live-in days \(105 hours at 15 a day\)/.test(tiles[0]), tiles[0]);
  ok('last week\'s goal is on the line', /The goal for that week 692/.test(tiles[1]), tiles[1]);
  ok('ahead or behind, in hours', /(Ahead of|Behind) the goal/.test(tiles[2]), tiles[2]);
  ok('needed each week from here', /Needed each week from here/.test(tiles[3]) && /20 more weeks/.test(tiles[3]), tiles[3]);
  ok('this week: so far plus scheduled', tiles.some(t=>/This week, Feb 8 to 14/.test(t) && /worked so far plus scheduled/.test(t)), tiles);
  const bars=document.querySelectorAll('#chart svg path'), line=document.querySelector('#chart svg polyline');
  ok('the chart: 14 weeks of bars and the goal line', bars.length===14 && !!line, bars.length);
  const hit=document.querySelector('#chart .hit'); const r=hit.getBoundingClientRect();
  hit.dispatchEvent(new MouseEvent('mousemove',{ bubbles:true, clientX:r.left+5, clientY:r.top+40 }));
  ok('hovering a week shows its numbers', !$('tip').classList.contains('hide') && /Client hours/.test($('tip').innerText) && /Goal/.test($('tip').innerText), $('tip').innerText);
  const rows=[...document.querySelectorAll('#tbl tbody tr')].map(t=>[...t.cells].map(c=>c.innerText.trim()));
  ok('the table: newest week first, 14 weeks', rows.length===14 && /^Feb 8 to 14/.test(rows[0][0]) && /this week/.test(rows[0][0]), rows.map(x=>x[0]));
  const feb1=rows[1];
  ok('Feb 1 week: 2 new leads (spam left out) and 1 home visit', feb1[6]==='2' && feb1[7]==='1', feb1);
  ok('Feb 1 week: 1 new client with their hours', /^1 \(18 h\)$/.test(feb1[8]), feb1[8]);
  ok('Feb 1 week: hours lost is the drop', feb1[10]==='−10', feb1[10]);
  const dec21=rows.find(x=>/^Dec 21/.test(x[0]));
  ok('a holiday dip is not hours lost (it lands in other ups and downs)', dec21 && dec21[10]==='0' && /−/.test(dec21[11]), dec21);
  const mv=$('moves').innerText;
  ok('what moved: the drop, its size and the save step', /Pat F\./.test(mv) && /Hours dropped/.test(mv) && /−10 hours a week/.test(mv) && /Call the family/.test(mv) && /different schedule/.test(mv), mv);
  ok('what moved: the shared AxisCare Task was made (12-hour Central time)', /AxisCare Task for Krystal and Mary made Tue, Feb 9, 7:40 AM Central/.test(mv), mv);
  ok('what moved: the new client is a win', /Ned T\./.test(mv) && /New client/.test(mv));
  ok('the page only reads app_data', window.__calls.every(c=>c[0]==='select'), window.__calls);
  ok('it reads only the keys it needs', JSON.stringify(window.__calls[0][2])===JSON.stringify(['growth_weeks','growth_lost_hours','leads','care_assessments','client_status_log','ops_settings']), window.__calls[0]);
  ok('last read from AxisCare, 12-hour Central', /Last read from AxisCare Wed, Feb 10, 6:05 AM Central/.test($('foot').innerText), $('foot').innerText);
  const all=document.body.innerText;
  ok('no em dashes', !/—/.test(all));
  ok('never the phrase plain language', !/plain language/i.test(all));
  ok('no sentence starts with "And"', !/(^|[.!?]\s+)And\b/.test(all));
  ok('no 24-hour times', !/\b(1[3-9]|2[0-3]):[0-5]\d\b/.test(all));
  return R;
}
"""

T_EMPTY = r"""
async()=>{ await new Promise(r=>setTimeout(r,300));
  return [[ /No weeks have been read from AxisCare yet/.test(document.getElementById('msg').innerText) ? 'PASS':'FAIL', 'no weeks yet: says so instead of showing zeros', document.getElementById('msg').innerText ]]; }
"""

src = (ROOT / 'tests/browser/team_work_look.py').read_text()
STUB = re.search(r'STUB = r"""(.*?)"""', src, re.S).group(1)
T2 = r"""
async()=>{
  const R=[], ok=(n,c,d)=>R.push([c?'PASS':'FAIL',n,c?'':JSON.stringify(d===undefined?'':d).slice(0,300)]); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const $=id=>document.getElementById(id);
  document.getElementById('appScreen').classList.add('on'); document.getElementById('signinScreen').style.display='none';
  const sub=()=>[...$('fsub2').querySelectorAll('.fpill2')].map(p=>p.getAttribute('data-tab'));
  (0,eval)("ME={ email:'krystal@mo-care.com', name:'Krystal Land', shift:'day' };"); DATA.ops_settings={};
  switchTab('mywork'); await sleep(200);
  ok('switch off: the office does not see the Growth tab', !sub().includes('growth'), sub());
  ok('the other Operations Board tabs are unchanged', ['mywork','calendar','callfollowups','office','practicesched'].every(t=>sub().includes(t)), sub());
  (0,eval)("ME={ email:'samantha@mo-care.com', name:'Samantha', shift:'day' };"); switchTab('mywork'); await sleep(150);
  ok('switch off: owners see it, last on the strip', sub()[sub().length-1]==='growth', sub());
  (0,eval)("ME={ email:'krystal@mo-care.com', name:'Krystal Land', shift:'day' };"); DATA.ops_settings={ growth_scoreboard_live:true };
  switchTab('mywork'); await sleep(150);
  ok('switch on: the office sees it', sub().includes('growth'), sub());
  [...$('fsub2').querySelectorAll('.fpill2')].find(p=>p.getAttribute('data-tab')==='growth').click(); await sleep(250);
  ok('clicking it opens the Growth Scoreboard inside the Hub', (0,eval)('activeTab')==='growth' && $('tab-growth').classList.contains('active') && /growth\.html\?in=hub$/.test($('growthFrame').dataset.src||''), $('growthFrame').dataset.src);
  ok('the strip stays open with Growth lit', !!$('fsub2').querySelector('.fpill2.active[data-tab="growth"]'));
  /* Settings: both switches off by default; only owners get buttons */
  /* Settings opens for people who manage settings (owners); the section is drawn the same for anyone */
  DATA.ops_settings={}; GSH.onTab('settings'); await sleep(50);
  const box=$('gsSet');
  ok('Settings has the Growth section', !!document.querySelector('[data-set="growth"]') && !!box && /Off\./.test(box.innerText), box&&box.innerText);
  ok('both switches off by default', (box.innerText.match(/Off\./g)||[]).length===2, box.innerText);
  ok('a coordinator cannot flip them', !$('gsToggle') && !$('lhToggle') && /Only Samantha or Zachary/.test(box.innerText));
  (0,eval)("ME={ email:'samantha@mo-care.com', name:'Samantha', shift:'day' };"); (0,eval)("CC_ROLES_CHECKED=true; ccCan=()=>true;"); switchTab('settings'); await sleep(250);
  ok('opening Settings draws the Growth section', (0,eval)('activeTab')==='settings' && !!$('gsToggle'), (0,eval)('activeTab'));
  ok('an owner gets the buttons', !!$('gsToggle') && !!$('lhToggle') && /Turn on the Growth Scoreboard/.test($('gsToggle').innerText) && /Turn on the Lost Hours alert/.test($('lhToggle').innerText));
  ok('the goal shows its numbers', $('gsStartW').value==='2026-12-07' && $('gsStartH').value==='569' && $('gsGoalH').value==='1000' && $('gsGoalW').value==='2027-06-21' && $('gsBasis').value==='all');
  $('gsStartW').value='2026-12-08'; $('gsSave').click(); await sleep(100);
  ok('the goal week must be a Monday', /must be a Monday/.test($('gsSaved').innerText) && !(DATA.ops_settings.growth_goal), $('gsSaved').innerText);
  $('gsStartW').value='2026-12-07'; $('gsBasis').value='hourly'; $('gsStartH').value='464'; $('gsSave').click(); await sleep(100);
  ok('an owner can save the goal', DATA.ops_settings.growth_goal && DATA.ops_settings.growth_goal.basis==='hourly' && DATA.ops_settings.growth_goal.start_hours===464, DATA.ops_settings);
  $('lhToggle').click(); await sleep(150);
  ok('turning on the Lost Hours alert sets only its switch', DATA.ops_settings.lost_hours_alert_live===true && DATA.ops_settings.growth_scoreboard_live!==true, DATA.ops_settings);
  ok('no other switch is touched', ['team_work_live','my_work_tiers_live','ask_help_live','quiet_calls_live'].every(k=>!(k in DATA.ops_settings)), DATA.ops_settings);
  return R;
}
"""
def serve_hub(route):
    url = route.request.url
    if 'supabase.co' in url: return route.abort()
    if not url.startswith('http://teamwork.local/'): return route.continue_()
    p = (ROOT / url.split('http://teamwork.local/', 1)[1].split('?')[0].split('#')[0])
    if not p.is_file(): return route.fulfill(status=404, body='')
    route.fulfill(status=200, body=p.read_bytes(), content_type=MIME.get(p.suffix, 'application/octet-stream'))

PIN = "(()=>{ const T=new Date('2027-02-10T10:00:00-06:00').getTime(), D=Date, off=T-D.now(); class F extends D{ constructor(...a){ super(...(a.length?a:[D.now()+off])); } static now(){ return D.now()+off; } } window.Date=F; })();"
with sync_playwright() as pw:
    b = pw.chromium.launch(); cx = b.new_context(viewport={'width': 1280, 'height': 900}, timezone_id='America/Chicago')
    R = []
    pg = cx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.add_init_script(PIN); pg.route('**/*', serve_page)
    pg.goto('http://gs.local/growth.html'); R += pg.evaluate(T1)
    if SHOTS: pg.screenshot(path=os.path.join(SHOTS, 'growth_scoreboard.png'), full_page=True)
    R.append(['PASS' if not errs else 'FAIL', 'growth.html: no page errors', errs[:3]])
    pg.close()
    # no weeks read yet
    DB2 = dict(DB); DB2['growth_weeks'] = []
    pg = cx.new_page(); pg.add_init_script(PIN)
    pg.route('**/*', lambda r: r.fulfill(status=200, body=FAKE_SB.replace(json.dumps(DB), json.dumps(DB2)), content_type='application/javascript') if 'supabase-js' in r.request.url else serve_page(r))
    pg.goto('http://gs.local/growth.html'); R += pg.evaluate(T_EMPTY); pg.close()
    # the Hub
    pg = cx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200])); pg.route('**/*', serve_hub)
    pg.goto('http://teamwork.local/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate('s=>(0,eval)(s)', STUB)
    R += pg.evaluate(T2)
    R.append(['PASS' if not errs else 'FAIL', 'index.html: no page errors', errs[:3]])
    b.close()
for s_, n, d in R: print(s_, '·', n, '' if s_ == 'PASS' else d)
print(sum(r[0] == 'PASS' for r in R), '/', len(R))
sys.exit(0 if all(r[0] == 'PASS' for r in R) else 1)
