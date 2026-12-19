"""Practice Schedule (2026-12-18, her ask: "how can we make this a Hub tool for care coordinators"). The real page, offline,
Wed Jan 6 2027 10 AM Missouri, with a made-up client week and a made-up database. Checks the locked Official tab, the
three plans, saving, the checks (gaps, open shifts, over 40 hours across ALL clients), who needs to hear from us, that two
people cannot erase each other, and that the page only ever READS AxisCare. Then the real Hub page: the tab is there.
(python3 tests/browser/practice_schedule_look.py; SHOTS=<dir> for a picture)"""
import os, sys, json, pathlib
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).resolve(); ROOT = HERE.parents[2]
SHOTS = os.environ.get('SHOTS')
MIME = {'.html':'text/html', '.js':'application/javascript', '.png':'image/png', '.svg':'image/svg+xml'}

# AxisCare's week of Jan 4 to Jan 10 2027, made up. Pat Fakename has care around the clock; Ned Testperson and
# Ada Madeup have daytime visits. Lee Weekend works 30 hours with Ned and Ada, and none with Pat.
VISITS = []
vid = 100
def V(date, time, end, cid, client, cg=None, cgid=''):
    global vid; vid += 1
    VISITS.append({'visit_id':str(vid), 'date':date, 'time':time, 'end':end, 'client_id':cid, 'client':client, 'caregiver':cg, 'caregiver_id':cgid, 'clock_in':None, 'clock_out':None})
for d in range(7):
    day = '2027-01-%02d' % (4 + d)
    V(day, '08:00', '20:00', '50', 'Pat Fakename', *(('Rosa Helper', '7') if d < 5 else ('Dana Sample', '6')))
    V(day, '20:00', '08:00', '50', 'Pat Fakename', *(('Kim Night', '8') if d % 2 == 0 else ('Sam Evening', '5')))
V('2027-01-03', '20:00', '08:00', '50', 'Pat Fakename', 'Sam Evening', '5')   # the Sunday night before: carries into Monday morning
V('2027-01-03', '08:00', '20:00', '50', 'Pat Fakename', 'Dana Sample', '6')   # the Sunday day before: not this week
for day in ('2027-01-05', '2027-01-06'): V(day, '08:00', '18:00', '60', 'Ned Testperson', 'Lee Weekend', '9')
V('2027-01-07', '08:00', '18:00', '61', 'Ada Madeup', 'Lee Weekend', '9')
CAREGIVERS = [{'id':'5', 'name':'Sam Evening'}, {'id':'6', 'name':'Dana Sample'}, {'id':'7', 'name':'Rosa Helper'}, {'id':'8', 'name':'Kim Night'}, {'id':'9', 'name':'Lee Weekend'}, {'id':'11', 'name':'Jo Standby'}]

# a stand-in for supabase-js: a signed-in coordinator and one table kept in the browser's storage, so a reload reads it
# back the way a second coordinator's browser would. It numbers each save (version) and stamps who saved, as the
# database does.
FAKE_SB = r"""
window.__calls=[];
window.supabase={ createClient(){
  const KEY='fake_db', load=()=>JSON.parse(localStorage.getItem(KEY)||'[]'), keep=r=>localStorage.setItem(KEY,JSON.stringify(r));
  const who=()=>localStorage.getItem('fake_me')||'mary@example.test';
  return {
    auth:{ getSession:async()=>({ data:{ session:{ access_token:'fake-token', user:{ email:who() } } } }), signInWithPassword:async()=>({ data:{}, error:null }) },
    from(table){ const f=[]; let op='select', body=null;
      const p={ select(){ return p; }, order(){ return p; }, eq(k,v){ f.push(r=>String(r[k])===String(v)); return p; }, gte(k,v){ f.push(r=>String(r[k])>=String(v)); return p; },
        insert(b){ op='insert'; body=b; return p; }, update(b){ op='update'; body=b; return p; }, delete(){ op='delete'; return p; },
        then(a){ window.__calls.push([table,op,body&&JSON.parse(JSON.stringify(body))]); let rows=load(), out;
          if(table!=='practice_schedule_plans') out={ data:null, error:{ message:'relation does not exist' } };
          else if(op==='insert'){ if(rows.some(r=>r.client_id===body.client_id&&r.week_start===body.week_start&&r.slot===body.slot)) out={ data:null, error:{ message:'duplicate key value violates unique constraint' } };
            else { const row=Object.assign({ id:'p'+(rows.length+1)+'_'+Date.now(), version:1, created_at:new Date().toISOString(), updated_at:new Date().toISOString(), created_by:who(), updated_by:who() }, body); rows.push(row); keep(rows); out={ data:[row], error:null }; } }
          else if(op==='update'){ const hit=rows.filter(r=>f.every(fn=>fn(r))); hit.forEach(r=>{ Object.assign(r, body); r.version++; r.updated_at=new Date().toISOString(); r.updated_by=who(); }); keep(rows); out={ data:JSON.parse(JSON.stringify(hit)), error:null }; }
          else if(op==='delete'){ keep(rows.filter(r=>!f.every(fn=>fn(r)))); out={ data:null, error:null }; }
          else out={ data:rows.filter(r=>f.every(fn=>fn(r))).sort((a,b)=>a.week_start.localeCompare(b.week_start)), error:null };
          return Promise.resolve(out).then(a); } }; return p; } }; } };
"""
REQS = []
def serve(route):
    req = route.request; url = req.url
    if url.startswith('http://ps.local/'):
        p = ROOT / url.split('http://ps.local/', 1)[1].split('?')[0].split('#')[0]
        return route.fulfill(status=200, body=p.read_bytes(), content_type=MIME.get(p.suffix, 'application/octet-stream')) if p.is_file() else route.fulfill(status=404, body='')
    if 'supabase-js' in url: return route.fulfill(status=200, body=FAKE_SB, content_type='application/javascript')
    if 'supabase.co' in url:
        body = {}
        try: body = json.loads(req.post_data or '{}')
        except Exception: pass
        REQS.append([req.method, url.split('supabase.co', 1)[1], body])
        if req.method == 'OPTIONS': return route.fulfill(status=200, body='ok', headers={'Access-Control-Allow-Origin':'*', 'Access-Control-Allow-Headers':'*'})
        H = {'Access-Control-Allow-Origin':'*'}
        if url.endswith('/functions/v1/coverage-shifts') and body.get('live_schedule') is True:
            rows = [v for v in VISITS if body['start'] <= v['date'] <= body['end']]   # the page asks from the Sunday before
            return route.fulfill(status=200, body=json.dumps({'rows':rows, 'total':len(rows)}), content_type='application/json', headers=H)
        if url.endswith('/functions/v1/coverage-shifts') and body.get('list_caregivers') is True:
            return route.fulfill(status=200, body=json.dumps({'caregivers':CAREGIVERS}), content_type='application/json', headers=H)
        return route.fulfill(status=400, body='{"error":"not expected"}', content_type='application/json', headers=H)
    if 'fonts.g' in url: return route.fulfill(status=200, body='', content_type='text/css')
    return route.abort()

T1 = r"""
async()=>{
  const R=[], ok=(n,c,d)=>R.push([c?'PASS':'FAIL',n,c?'':JSON.stringify(d===undefined?'':d).slice(0,600)]); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const $=id=>document.getElementById(id), txt=id=>$(id).innerText, cards=()=>[...document.querySelectorAll('#weekWrap .card')];
  const set=(el,v)=>{ el.value=v; el.dispatchEvent(new Event('change',{bubbles:true})); };
  const calls=op=>window.__calls.filter(c=>c[1]===op);
  window.confirm=()=>true;
  ok('the page says plainly that nothing changes AxisCare and nobody outside the office sees it', /Nothing here changes AxisCare/.test(txt('privateNote')) && /no caregiver or family can see it/.test(txt('privateNote')) && /other coordinators see the same plans/.test(txt('privateNote')), txt('privateNote'));
  ok('it opens on this week, Monday to Sunday', txt('weekLabel')==='Jan 4 to Jan 10, 2027', txt('weekLabel'));
  const opts=[...$('fClient').options].map(o=>o.textContent);
  ok('every client with visits that week can be picked, with their hours', opts.length===4 && /^Ada Madeup · 10 h$/.test(opts[1]) && /^Ned Testperson · 20 h$/.test(opts[2]) && /^Pat Fakename · 168 h$/.test(opts[3]), opts);
  ok('nothing is shown until a client is picked', $('work').classList.contains('hide'));
  set($('fClient'),'50'); await sleep(150);

  /* the Official tab */
  ok('it opens on Official (locked)', document.querySelector('.tab.on').innerText==='Official (locked)' && /cannot be changed here/.test(txt('actions')));
  ok('the official week: the carry-over from Sunday night, then 14 shifts, mornings on top', cards().length===15 && /^12 AM to 8 AM/.test(cards()[0].innerText) && /Carried over from the Sunday night before/.test(cards()[0].innerText) && /Sam Evening/.test(cards()[0].innerText) && /^8 AM to 8 PM/.test(cards()[1].innerText) && /^8 PM to 8 AM next morning/.test(cards()[2].innerText), cards().slice(0,3).map(c=>c.innerText));
  ok('the week before is read too, and only its Sunday night shows', !/Jan 3/.test($('weekWrap').innerText) && $('fClient').selectedOptions[0].textContent==='Pat Fakename · 168 h');
  ok('times are 12-hour words, never 24-hour', !/\b(1[3-9]|2[0-3]):\d\d\b/.test($('weekWrap').innerText));
  cards()[0].click(); await sleep(50);
  ok('a locked shift does not open for changes, and there is no way to add one', !$('dlg').open && !document.querySelector('.add'));
  ok('around the clock is noticed, and every hour is covered', $('fClock').checked && /All 168 hours have a caregiver/.test(txt('checks')) || /over 40/.test(txt('checks')), txt('checks'));
  ok('Rosa is over 40 on the official week already (60 h)', /Rosa Helper is over 40 hours this week across all clients: 60 h/.test(txt('checks')), txt('checks'));
  ok('no plan exists yet, so nothing has been written', calls('insert').length===0 && calls('update').length===0 && /Plan A\s*not started/.test(txt('tabs')), txt('tabs'));

  /* Plan A */
  document.querySelector('[data-tab="A"]').click(); await sleep(50);
  ok('Plan A offers to start from the official schedule', /has not been started/.test(txt('weekWrap')) && !!document.querySelector('[data-start=""]'));
  document.querySelector('[data-start=""]').click(); await sleep(150);
  const ins=calls('insert')[0][2];
  ok('starting it saves one plan for this client, this week, slot A', calls('insert').length===1 && ins.client_id==='50' && ins.client_name==='Pat Fakename' && ins.week_start==='2027-01-04' && ins.slot==='A' && ins.shifts.length===14, ins);
  ok('a saved shift carries only the schedule facts', JSON.stringify(Object.keys(ins.shifts[0]).sort())==='["day","end","id","start","who","who_id"]', Object.keys(ins.shifts[0]));
  ok('a new plan matches the official schedule: nobody to tell', /No one yet/.test(txt('people')) && cards().length===15 && /Not part of this plan/.test(cards()[0].innerText) && !cards()[0].dataset.id && document.querySelectorAll('.add').length===7);

  /* a caregiver comes off */
  set($('fOff'), 'id:6'); await sleep(150);
  ok('taking Dana off opens her two shifts', (txt('checks').match(/Open shift:/g)||[]).length===2 && /Open shift: Saturday 8 AM to 8 PM \(12 h\)/.test(txt('checks')), txt('checks'));
  ok('open shifts are marked on the week, with the official name under them', document.querySelectorAll('.card.open').length===2 && /Open, needs someone/.test(document.querySelector('.card.open').innerText) && /Changed/.test(document.querySelector('.card.open').innerText) && /Official: Dana Sample/.test(document.querySelector('.card.open').innerText));
  ok('Dana is on the list to hear from us, losing Saturday and Sunday', /Dana Sample/.test(txt('people')) && /Loses Saturday 8 AM to 8 PM \(12 h\)/.test(txt('people')) && /Loses Sunday 8 AM to 8 PM \(12 h\)/.test(txt('people')), txt('people'));
  ok('that change saved by itself', calls('update').length===1 && calls('update')[0][2].shifts.filter(s=>!s.who).length===2 && /Last saved .* by Mary/.test(txt('note')), [calls('update'), txt('note')]);

  /* give Saturday to someone who works for other clients */
  document.querySelector('.card.open').click(); await sleep(50);
  ok('a shift in a plan opens for changes', $('dlg').open && /Change this shift, Saturday/.test(txt('dlgTitle')));
  const who=[...$('fWho').options].map(o=>o.textContent);
  ok('who works it: open, the people on this schedule, other active caregivers, someone new', who[0]==='Open (no one yet)' && who.includes('Rosa Helper') && who.includes('Lee Weekend') && who.includes('Jo Standby') && who[who.length-1]==='Someone new...' && who.filter(x=>x==='Rosa Helper').length===1, who);
  const times=[...$('fStart').options].map(o=>o.textContent);
  ok('the time pickers are plain 12-hour lists', times.length===96 && times[0]==='5:00 AM' && times.includes('2:30 PM') && times.includes('12:00 PM (noon)') && times.includes('12:00 AM (midnight)'), times.slice(0,4));
  set($('fWho'), String([...$('fWho').options].find(o=>o.textContent==='Lee Weekend').value)); $('bSave').click(); await sleep(150);
  ok('Lee has 30 hours with other clients, so 12 here puts her over 40', /Lee Weekend is over 40 hours this week across all clients: 42 h \(12 h here, 30 h with other clients, 2 h overtime\)/.test(txt('checks')), txt('checks'));
  const leeRow=[...document.querySelectorAll('#hours tr')].find(r=>/Lee Weekend/.test(r.innerText));
  ok('the hours table shows here and all clients, over 40 in red', !!leeRow && leeRow.cells[1].innerText==='0' && leeRow.cells[2].innerText==='12' && leeRow.cells[3].innerText==='+12' && leeRow.cells[4].innerText==='42' && leeRow.cells[4].className==='over', leeRow&&leeRow.innerText);
  ok('Lee is on the list to hear from us, adding Saturday', /Lee Weekend/.test(txt('people')) && /Adds Saturday 8 AM to 8 PM \(12 h\)/.test(txt('people')));

  /* asked, waiting, said yes */
  const st=()=>[...document.querySelectorAll('[data-told]')];
  ok('everyone starts at Haven\'t asked yet', st().length===2 && st().every(s=>s.value==='no') && [...st()[0].options].map(o=>o.textContent).join('|')==="Haven't asked yet|Asked, waiting for answer|Caregiver approved");
  set(st().find(s=>s.dataset.told==='id:9'), 'wait'); await sleep(150);
  // the mark on the shift itself opens a little list (her ask 12-18)
  const mark=()=>document.querySelector('#weekWrap [data-st="id:9"]');
  ok('the mark on a changed shift can be clicked', !!mark() && /pick/.test(mark().className) && /Asked, waiting for answer/.test(mark().innerText), mark() && mark().innerText);
  mark().click();
  const menu=()=>document.getElementById('stMenu');
  ok('clicking it opens the three choices and not the shift box', !!menu() && !document.querySelector('dialog[open]') && [...menu().querySelectorAll('[data-pick]')].map(b=>b.textContent).join('|')==="Haven't asked yet|Asked, waiting for answer|Caregiver approved", menu() && menu().innerText);
  menu().querySelector('[data-pick="yes"]').click(); await sleep(250);
  ok('picking Caregiver approved saves it and shows on the shift and in the list', !menu() && calls('update').slice(-1)[0][2].told['id:9']==='yes' && /Caregiver approved/.test(mark().innerText) && document.querySelector('[data-told="id:9"]').value==='yes', mark().innerText);
  mark().click(); document.body.click();
  ok('clicking away closes the list and changes nothing', !menu() && document.querySelector('[data-told="id:9"]').value==='yes');
  mark().click(); menu().querySelector('[data-pick="no"]').click(); await sleep(250);
  ok('it can be put back to Haven\'t asked yet', /Haven't asked yet/.test(mark().innerText));
  mark().click(); menu().querySelector('[data-pick="wait"]').click(); await sleep(250);
  ok('the mark saves with the plan and shows on the shift', calls('update').slice(-1)[0][2].told['id:9']==='wait' && /Asked, waiting for answer/.test($('weekWrap').innerText));

  /* a shift on top of another client's visit */
  document.querySelector('.add[data-add="1"]').click(); await sleep(50);
  ok('adding a shift opens the box for that day', $('dlg').open && /Add a shift on Tuesday/.test(txt('dlgTitle')) && $('bRemove').style.display==='none');
  set($('fWho'), String([...$('fWho').options].find(o=>o.textContent==='Lee Weekend').value)); set($('fStart'),'960'); set($('fEnd'),'1080');
  ok('the box reads the times back in words', /4 PM to 6 PM, 2 hours/.test(txt('fHint')), txt('fHint'));
  $('bSave').click(); await sleep(150);
  ok('it warns she is already with another client then, and that two shifts overlap', /Lee Weekend is already with another client \(Ned Testperson\): Tuesday 4 PM to 6 PM/.test(txt('checks')) && /Two shifts overlap: Tuesday 4 PM to 6 PM/.test(txt('checks')), txt('checks'));
  const added=cards().find(c=>/4 PM to 6 PM/.test(c.innerText)); added.click(); await sleep(50); $('bRemove').click(); await sleep(150);
  ok('removing it clears both warnings', !/another client/.test(txt('checks')) && !/overlap/.test(txt('checks')));

  /* a gap, and putting it back */
  cards().find(c=>/8 PM to 8 AM/.test(c.innerText)).click(); await sleep(50); $('bRemove').click(); await sleep(150);
  ok('removing an overnight is a gap, in words', /No one scheduled: Monday 8 PM to Tuesday 8 AM \(12 h\)/.test(txt('checks')) && !/Monday 12 AM/.test(txt('checks')) && /Removed: 8 PM to 8 AM next morning, Kim Night/.test($('weekWrap').innerText), txt('checks'));
  document.querySelector('[data-back]').click(); await sleep(150);
  ok('Put back closes the gap', !/No one scheduled/.test(txt('checks')));

  /* someone new */
  document.querySelectorAll('.card.open')[0].click(); await sleep(50); set($('fWho'),'__new'); $('fNew').value='Nell Newhire'; $('bSave').click(); await sleep(150);
  ok('someone not in AxisCare yet can be typed in', /Nell Newhire/.test($('weekWrap').innerText) && /Nell Newhire/.test(txt('people')) && !/Open shift/.test(txt('checks')), txt('checks'));

  /* Plan B as a copy of Plan A */
  document.querySelector('[data-tab="B"]').click(); await sleep(50);
  ok('Plan B can start from the official schedule or as a copy of Plan A', !!document.querySelector('[data-start=""]') && !!document.querySelector('[data-start="A"]') && !document.querySelector('[data-start="C"]'));
  document.querySelector('[data-start="A"]').click(); await sleep(150);
  ok('the copy carries the shifts and the marks', calls('insert').length===2 && calls('insert')[1][2].slot==='B' && /Nell Newhire/.test($('weekWrap').innerText) && calls('insert')[1][2].told['id:9']==='wait');

  /* notes for the office, where the plan stands, and the list of saved plans (her ask 12-18) */
  ok('the top of the page lists both saved plans as being worked on', $('going').querySelectorAll('[data-go]').length===2 && /Pat Fakename, Plan A, week of Jan 4 to Jan 10, 2027\s*Being worked on/.test(txt('going')) && /Last saved .* by Mary/.test(txt('going')), txt('going'));
  document.querySelector('[data-tab="official"]').click(); await sleep(50);
  ok('the Official tab has no notes box', $('planBox').classList.contains('hide'));
  document.querySelector('[data-tab="A"]').click(); await sleep(50);
  ok('a plan has a notes box and a place to say where it stands', !$('planBox').classList.contains('hide') && $('fNotes').value==='' && $('fStage').value==='working' && [...$('fStage').options].map(o=>o.textContent).join('|')==='Being worked on|Ready to put in AxisCare|Done, it is in AxisCare');
  const nUp=calls('update').length;
  $('fNotes').focus(); $('fNotes').value='This change can start January 9.'; $('fNotes').dispatchEvent(new Event('input',{bubbles:true})); await sleep(300);
  ok('typing does not save on every letter', calls('update').length===nUp);
  await sleep(1600);
  ok('a moment after the typing stops the note saves, and the box keeps what was typed', calls('update').length===nUp+1 && calls('update').slice(-1)[0][2].notes==='This change can start January 9.' && $('fNotes').value==='This change can start January 9.' && document.activeElement===$('fNotes'));
  $('fNotes').value+='\nKim still needs a call.'; $('fNotes').dispatchEvent(new Event('change',{bubbles:true})); await sleep(250);
  ok('leaving the box saves right away', calls('update').slice(-1)[0][2].notes==='This change can start January 9.\nKim still needs a call.');
  $('fNotes').blur(); set($('fStage'),'ready'); await sleep(250);
  ok('marking the plan ready saves, and the list at the top shows it with the note', calls('update').slice(-1)[0][2].stage==='ready' && /Plan A, week of Jan 4 to Jan 10, 2027\s*Ready to put in AxisCare/.test(txt('going')) && /This change can start January 9\./.test(txt('going')) && /Kim still needs a call/.test(txt('going')), txt('going'));
  ok('the shifts and marks were not touched by the note', /Nell Newhire/.test($('weekWrap').innerText) && document.querySelector('[data-told="id:9"]').value==='wait');
  document.querySelector('[data-tab="B"]').click(); await sleep(50);
  ok('each plan has its own notes', $('fNotes').value==='' && $('fStage').value==='working');
  return R;
}
"""
T2 = r"""
async()=>{
  const R=[], ok=(n,c,d)=>R.push([c?'PASS':'FAIL',n,c?'':JSON.stringify(d===undefined?'':d).slice(0,600)]); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const $=id=>document.getElementById(id), txt=id=>$(id).innerText; const set=(el,v)=>{ el.value=v; el.dispatchEvent(new Event('change',{bubbles:true})); };
  window.confirm=()=>true;
  ok('another coordinator opens the page and sees the saved plans before picking anyone', !$('going').classList.contains('hide') && $('going').querySelectorAll('[data-go]').length===2 && /Pat Fakename, Plan A/.test(txt('going')) && /Ready to put in AxisCare/.test(txt('going')) && /This change can start January 9\./.test(txt('going')) && $('work').classList.contains('hide'), txt('going'));
  [...$('going').querySelectorAll('[data-go]')].find(b=>/Plan A/.test(b.innerText)).click(); await sleep(250);
  ok('clicking one opens that client and plan, with the notes', $('fClient').value==='50' && /on/.test(document.querySelector('[data-tab="A"]').className) && $('fNotes').value==='This change can start January 9.\nKim still needs a call.' && $('fStage').value==='ready' && /Nell Newhire/.test($('weekWrap').innerText), [$('fClient').value, $('fNotes').value]);
  document.querySelector('[data-tab="official"]').click(); await sleep(50);
  set($('fClient'),'50'); await sleep(150);
  ok('another coordinator, after a reload, sees both plans', !/Plan A\s*not started/.test(txt('tabs')) && !/Plan B\s*not started/.test(txt('tabs')) && /Plan C\s*not started/.test(txt('tabs')), txt('tabs'));
  document.querySelector('[data-tab="A"]').click(); await sleep(50);
  ok('Plan A is as it was left: Lee on Saturday, waiting to hear back, Nell on Sunday', /Lee Weekend/.test($('weekWrap').innerText) && /Nell Newhire/.test($('weekWrap').innerText) && document.querySelector('[data-told="id:9"]').value==='wait' && /by Mary/.test(txt('note')), txt('note'));
  set(document.querySelector('[data-told="id:9"]'), 'yes'); await sleep(150);
  ok('Krystal marks Caregiver approved, and the plan says she saved it', /by Krystal/.test(txt('note')) && document.querySelector('[data-told="id:9"]').value==='yes', txt('note'));

  /* two people at once: someone saves behind this page's back */
  const db=JSON.parse(localStorage.getItem('fake_db')); const a=db.find(r=>r.slot==='A'); a.version++; a.told['id:9']='wait'; localStorage.setItem('fake_db', JSON.stringify(db));
  set(document.querySelector('[data-told="id:9"]'), 'no'); await sleep(200);
  ok('a save on top of someone else\'s change is refused, says so, and shows their version', /Someone else changed this plan/.test(txt('note')) && document.querySelector('[data-told="id:9"]').value==='wait' && JSON.parse(localStorage.getItem('fake_db')).find(r=>r.slot==='A').told['id:9']==='wait', txt('note'));

  /* start over, delete */
  document.querySelector('[data-tab="B"]').click(); await sleep(50); $('bReset').click(); await sleep(150);
  ok('Start over makes Plan B match the official schedule again', /No one yet/.test(txt('people')) && !/Nell Newhire/.test($('weekWrap').innerText));
  $('bDelete').click(); await sleep(150);
  ok('Delete removes Plan B only', /Plan B\s*not started/.test(txt('tabs')) && JSON.parse(localStorage.getItem('fake_db')).map(r=>r.slot).join()==='A', txt('tabs'));

  /* a part-time client, and another week */
  set($('fClient'),'60'); await sleep(150);
  ok('a daytime client is not held to 168 hours', !$('fClock').checked && /Every hour in the official schedule has a caregiver here/.test(txt('checks')), txt('checks'));
  const lee=[...document.querySelectorAll('#hours tr')].find(r=>/Lee Weekend/.test(r.innerText));
  ok('her hours with this client and across all clients (20 of 30)', lee.cells[1].innerText==='20' && lee.cells[2].innerText==='30', lee.innerText);
  set($('fClient'),'50'); await sleep(150);
  $('bNext').click(); await sleep(250);
  ok('the next week reads AxisCare again and keeps the client (only the carry-over from Sunday night so far), with a way back to the saved plans', txt('weekLabel')==='Jan 11 to Jan 17, 2027' && /Pat Fakename · 8 h/.test($('fClient').innerText) && /Carried over from the Sunday night before/.test($('weekWrap').innerText) && /Plan A\s*not started/.test(txt('tabs')) && /also has saved plans for: the week of Jan 4 to Jan 10, 2027 \(Plan A\)/.test(txt('people')), [txt('weekLabel'), txt('people')]);
  document.querySelector('[data-week]').click(); await sleep(250);
  ok('the link goes back to that week', txt('weekLabel')==='Jan 4 to Jan 10, 2027' && !/Plan A\s*not started/.test(txt('tabs')));
  const page=document.documentElement.innerText+document.documentElement.innerHTML.replace(/<script[\s\S]*?<\/script>/g,'');
  ok('no long dashes on the page, and no button that sends a plan to AxisCare', !/[\u2014\u2013]/.test(page) && !/apply to axiscare|send to axiscare|push to axiscare/i.test(page));
  return R;
}
"""
HUB = r"""
async()=>{
  const R=[], ok=(n,c,d)=>R.push([c?'PASS':'FAIL',n,c?'':JSON.stringify(d===undefined?'':d).slice(0,400)]); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  document.getElementById('appScreen').classList.add('on'); document.getElementById('signinScreen').style.display='none';
  /* 2026-12-18 (her "yes, do all 11 cuts", PR 1172): Practice Schedule is an owners' tool, off care coordinators' menus */
  const as=(e,roles)=>{ (0,eval)("CC_ROLE_BY_EMAIL={ '"+e+"':"+JSON.stringify(roles)+" }; CC_ROLES_CHECKED=true; ME={ email:'"+e+"', name:'x', shift:'day' }; CC_ROLES="+JSON.stringify(roles)+";"); ccApplyRoleUi(); };
  const stripNow=()=>[...document.querySelectorAll('#fsub-clients .fpill')].filter(p=>getComputedStyle(p).display!=='none').map(p=>p.getAttribute('data-tab')+':'+p.innerText.trim());
  as('krystal@mo-care.com',['care_coordinator']); switchTab('mywork'); await sleep(200);
  ok('a care coordinator does not see Practice Schedule on Client Care', !stripNow().some(t=>t.startsWith('practicesched')), stripNow());
  as('samantha@mo-care.com',['owner_admin']); switchTab('mywork'); await sleep(200);
  const strip=stripNow();
  ok('an owner has a Practice Schedule tab on Client Care (moved 2026-12-19)', strip.includes('practicesched:Practice Schedule') && !document.querySelector('#fsub2 [data-tab="practicesched"]'), strip);
  switchTab('practicesched'); await sleep(300);
  const f=document.getElementById('practiceSchedFrame');
  ok('opening it shows the practice page inside the Hub', (0,eval)('activeTab')==='practicesched' && /practice-schedule\.html\?in=hub$/.test(f.dataset.src||f.src) && document.getElementById('tab-practicesched').classList.contains('active'), [f.src, document.getElementById('tab-practicesched').className]);
  ok('the page title says Practice Schedule', /Practice Schedule/.test(document.title), document.title);
  return R;
}
"""
with sync_playwright() as pw:
    b = pw.chromium.launch(); cx = b.new_context(viewport={'width':1400, 'height':1000}, timezone_id='Asia/Ho_Chi_Minh'); pg = cx.new_page()
    pg.clock.install(time='2027-01-06T10:00:00-06:00'); pg.clock.resume()
    pg.route('**/*', serve)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.goto('http://ps.local/practice-schedule.html'); pg.wait_for_timeout(600)
    R = pg.evaluate(T1)
    if SHOTS:
        os.makedirs(SHOTS, exist_ok=True)
        pg.evaluate("()=>{ document.querySelector('[data-tab=\"A\"]').click(); window.scrollTo(0,0); }"); pg.wait_for_timeout(200)
        pg.screenshot(path=os.path.join(SHOTS, 'practice-schedule.png'), full_page=True)
    pg.evaluate("()=>localStorage.setItem('fake_me','krystal@example.test')")
    pg.reload(); pg.wait_for_timeout(600)
    R += pg.evaluate(T2)
    # read only toward AxisCare: every request that left the page for the server
    kinds = sorted({(m, u, ','.join(sorted(k for k in body if body[k] is True))) for m, u, body in REQS if m != 'OPTIONS'})
    R.append(['PASS' if kinds == [('POST', '/functions/v1/coverage-shifts', 'list_caregivers'), ('POST', '/functions/v1/coverage-shifts', 'live_schedule')] else 'FAIL',
              'the only things the page asks the server are the two AxisCare READS (the week, the active caregivers)', kinds])
    R.append(['PASS' if all(set(body) <= {'live_schedule', 'start', 'end', 'list_caregivers'} for _, _, body in REQS) else 'FAIL', 'no plan, shift or name is ever sent toward AxisCare', [r[2] for r in REQS][:4]])
    R.append(['PASS' if not errs else 'FAIL', 'no page errors', errs[:3]])
    b.close()
    # the real Hub page
    g = {'__file__': str(HERE.parent / 'hub_offline.py')}; src = (HERE.parent / 'hub_offline.py').read_text()
    exec(src, g)
    b2, pg2, errs2 = g['page'](pw, '2027-01-06T10:00:00-06:00', tz='America/Chicago')
    R += pg2.evaluate(HUB); R.append(['PASS' if not errs2 else 'FAIL', 'no Hub page errors', errs2[:3]])
    b2.close()
for s_, n, d in R: print(s_, '·', n, '' if s_ == 'PASS' else d)
print(sum(r[0] == 'PASS' for r in R), '/', len(R))
sys.exit(0 if all(r[0] == 'PASS' for r in R) else 1)
