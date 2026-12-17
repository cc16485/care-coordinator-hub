"""Lead touches today (lead-touches.js + lead-touches-rules.js, 2026-12-01, her approved mockup Kn2fy2zHBNRMcQ4AD6Bfio "Yes, build it"):
the list above the Leads board (each coordinator's families due today, their wish, how it ended, what we promised, a text she can
change before sending), Send text through the office line, the Reaching them box on the lead page (their wish, a close the Hub
suggests, Undo when the Hub closed it) and the owners' settings. The real page, offline, made-up people only, page clock pinned to
Wed 7 Oct 2026 10:00 AM Chicago (clock_pin.py). Nothing is sent anywhere: the send is recorded, not made.
(python3 tests/browser/lead_touches_look.py; LTU_SHOTS=<folder> saves screenshots too)"""
import os, re, sys, mimetypes
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
SHOTS = os.environ.get('LTU_SHOTS', '')
STUB = re.search(r'STUB = r"""(.*?)"""', open(os.path.join(HERE, 'lead_table_look.py')).read(), re.S).group(1)
EXTRA = r"""
(()=>{
  const W=window, H=3600e3, D=24*H, ago=ms=>new Date(Date.now()-ms).toISOString();
  W.__log.sms=[]; W.commsCall=async(b)=>{ W.__log.sms.push(JSON.parse(JSON.stringify(Object.assign({ to:(commsLead||{}).phone }, b)))); return { status:'sent' }; };
  DATA.coordinator_staff=[{ email:'kry@mo-care.com', name:'Krystal Land' }, { email:'mar@mo-care.com', name:'Mary Example' }, { email:'sam@mo-care.com', name:'Samantha T' }];
  DATA.ops_settings={ lead_shifts:{ live:true, people:[{ name:'Krystal', start:'06:00', end:'12:00', days:[1,2,3,4,5] }, { name:'Mary', start:'12:00', end:'17:00', days:[1,2,3,4,5] }] } };
  const vm=(ms,o)=>Object.assign({ at:ago(ms), channel:'call', direction:'out', actor:'human', outcome:'voicemail', by:'kry@mo-care.com' }, o||{});
  DATA.leads=[
    { id:'K1', first_name:'Dana', last_name:'Example', phone:'4175550201', email:'dana@example.com', source:'Website', status:'New', assigned_coordinator:'Krystal', created_at:ago(2*D),
      why_called:'Care for her dad after a hospital stay.', contact_events:[{ at:ago(2*D), channel:'web', direction:'in', actor:'family', outcome:'inquiry' }, vm(2*D-H)] },
    { id:'K2', first_name:'', last_name:'', phone:'4175550202', source:'Phone', status:'Contacted', assigned_coordinator:'Krystal', created_at:ago(3*D), first_human_contact_at:ago(3*D),
      interest_notes:'Overnight care for a 95-year-old on hospice.', contact_events:[vm(3*D, { outcome:'connected', channel:'call', direction:'in', actor:'family' })],
      call_ended:{ words:'She was gathering prices to talk over with her family.', from:'Oct 4 call' },
      contact_wish:{ how:'text', start:'09:00', end:'17:00', said:'text me, I am at work', from:'Oct 4 call', by:'hub' }, lead_temp:{ v:'hot', by:'hub' } },
    { id:'M1', first_name:'Lee', last_name:'Sample', phone:'4175550203', source:'Website', status:'Contacted', assigned_coordinator:'Mary', created_at:ago(9*D), first_human_contact_at:ago(9*D),
      client_first_name:'Rose', interest_notes:'Mom has dementia.', our_promise:{ words:'to call back after the hearing', done:false, from:'Sep 28 call' },
      contact_events:[vm(9*D, { outcome:'connected' })], close_suggest:{ key:'price', said:'we cannot afford it', from:'Oct 6 call' } },
    { id:'M2', first_name:'Pat', last_name:'Gone', phone:'4175550204', source:'Phone', status:'Lost', lost_reason:'Hospice or passed away', lost_reason_key:'hospice_deceased', assigned_coordinator:'Mary', created_at:ago(5*D),
      hub_closed:{ key:'hospice_deceased', said:'he passed away last week', from:'Oct 6 call', prev_status:'Contacted' }, contact_events:[] }
  ];
  try{ localStorage.removeItem('ltuPreview'); }catch(e){}
})();
"""
T = r"""
async()=>{
  const R=[], ok=(n,c,d)=>R.push([c?'PASS':'FAIL',n,c?'':JSON.stringify(d===undefined?'':d).slice(0,700)]); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const L=window.__log, $=id=>document.getElementById(id), txt=id=>(($(id)||{}).textContent||'');
  document.getElementById('appScreen').classList.add('on'); document.getElementById('signinScreen').style.display='none';
  switchTab('leadsstarts'); await sleep(200); renderLeadsStarts(); await sleep(200);
  ok('off · an owner sees a Preview link above the board, nothing else', /Preview it \(only you\)/.test(txt('ltuBox')) && !/Lead touches today ·/.test(txt('ltuBox')), txt('ltuBox'));
  LTU.preview(true); await sleep(250);
  ok('preview · the list is drawn, marked as an owner preview', /Lead touches today/.test(txt('ltuBox')) && /Owner preview/.test(txt('ltuBox')), txt('ltuBox').slice(0,300));
  LTU.view('Krystal'); await sleep(150);
  const rows=[...document.querySelectorAll('#ltuBox .ltu-row[data-lead]')].map(r=>r.dataset.lead);
  ok('Krystal · her two families, the Hot one first', rows.join()==='K2,K1', rows);
  const k2=document.querySelector('[data-lead="K2"]'), k1=document.querySelector('[data-lead="K1"]');
  ok('row · their wish in their words, and where it came from', /Their wish:/.test(k2.textContent) && /text me, I am at work/.test(k2.textContent) && /Oct 4 call/.test(k2.textContent), k2.textContent.slice(0,400));
  ok('row · not said yet: the question to ask', /not said yet/.test(k1.textContent) && /best way and time to reach you/.test(k1.textContent));
  ok('row · how it ended', /How it ended:/.test(k2.textContent) && /gathering prices/.test(k2.textContent));
  ok('row · try count and the next way to reach them', /Try 2 of 5/.test(k1.textContent) && /This touch:/.test(k2.textContent) && /Text/.test(k2.querySelector('.ltu-goal').textContent), [k1.textContent.slice(0,200), k2.querySelector('.ltu-goal').textContent]);
  const t2=$('ltuT-K2').value;
  ok('text · gentle check-in, the overnight page, no STOP, no em dash', /gently check in/.test(t2) && /mo-care\.com\/services\/overnight-care/.test(t2) && !/STOP/.test(t2) && t2.indexOf('—')<0 && /this is Samantha with Caring Companions/.test(t2), t2);
  ok('text · K1 (after a hospital stay) gets the hospital discharge page', /care-paths\/hospital-discharge/.test($('ltuT-K1').value), $('ltuT-K1').value);
  ok('row · Call is a phone link, plus Log the call and Email', !!k1.querySelector('a[href="tel:4175550201"]') && /Log the call/.test(k1.textContent) && /Email/.test(k1.textContent));
  $('ltuT-K2').value='Hi, a text I changed.'; LTU.mount(); await sleep(100);
  ok('typing is never thrown away when the list redraws', $('ltuT-K2').value==='Hi, a text I changed.');
  await LTU.sendText('K2', document.querySelector('[data-lead="K2"] .ltu-btn.go')); await sleep(250);
  const sent=L.sms.pop(), k2l=DATA.leads.find(l=>l.id==='K2'), ev=(k2l.contact_events||[]).slice(-1)[0];
  ok('send · exactly what is in the box goes out, to their phone, as a text', sent && sent.action==='send_sms' && sent.message==='Hi, a text I changed.' && sent.to==='4175550202', sent);
  ok('send · logged on the lead as a person\'s text, and saved', ev && ev.channel==='sms' && ev.actor==='human' && ev.direction==='out' && L.writes.some(w=>w.k==='leads' && w.v.id==='K2'), ev);
  ok('send · K2 moves to Done today', !document.querySelector('[data-lead="K2"]') && /Done today \(1\)/.test(txt('ltuBox')), txt('ltuBox').slice(0,400));
  LTU.view('Mary'); await sleep(150);
  ok('Mary · her family with the promise, the closed one is not on the list', !!document.querySelector('[data-lead="M1"]') && !document.querySelector('[data-lead="M2"]') && /We promised:/.test(txt('ltuBox')), txt('ltuBox').slice(0,300));
  ok('Mary · the promise is in the text', /We promised to check back with you after the hearing/.test($('ltuT-M1').value) && /care-paths\/dementia/.test($('ltuT-M1').value), $('ltuT-M1').value);
  /* Krystal off: Mary covers */
  DATA.coordinator_staff[0].out_until=LeadRules.addDays(LeadRules.ymd(new Date()), 1); LTU.mount(); await sleep(100);
  ok('Krystal off · Mary covers her family, it says so', !!document.querySelector('[data-lead="K1"]') && /covering for Krystal/.test(document.querySelector('[data-lead="K1"]').textContent));
  DATA.coordinator_staff[0].out_until=null;
  /* the lead page */
  window.__realOpen('M1','summary'); await sleep(900);
  ok('lead page · Reaching them: their wish line, the promise, the close the Hub suggests', /Reaching them/.test(txt('lwHost')) && /We promised:/.test(txt('lwHost')) && /The Hub heard:/.test(txt('lwHost')) && /Close as Price/.test(txt('lwHost')), txt('lwHost').slice(0,500));
  const close=[...document.querySelectorAll('#lwHost .lb-btn')].find(b=>b.textContent==='Close it'); close.click(); await sleep(400);
  const m1=DATA.leads.find(l=>l.id==='M1');
  ok('lead page · Close it: Lost with the reason and their words, who did it', m1.status==='Lost' && m1.lost_reason_key==='price' && /cannot afford/.test(m1.lost_reason) && !m1.close_suggest && m1.close_suggest_done && m1.close_suggest_done.by==='sam@mo-care.com', m1);
  window.__realOpen('M2','summary'); await sleep(900);
  ok('lead page · closed by the Hub: the reason, their words and Undo', /Closed by the Hub/.test(txt('lwHost')) && /passed away last week/.test(txt('lwHost')) && /Undo, reopen the lead/.test(txt('lwHost')), txt('lwHost').slice(0,300));
  [...document.querySelectorAll('#lwHost .lb-btn')].find(b=>/Undo, reopen/.test(b.textContent)).click(); await sleep(400);
  const m2=DATA.leads.find(l=>l.id==='M2');
  ok('lead page · Undo reopens it as it was', m2.status==='Contacted' && !m2.lost_reason && !m2.hub_closed && !!m2.hub_closed_undone, m2);
  window.__realOpen('K1','summary'); await sleep(900);
  const wb=[...document.querySelectorAll('#lwHost .linklike')].find(b=>b.textContent==='add it'); wb.click(); await sleep(200);
  $('ltuWH').value='call'; $('ltuWS').value='15:00'; $('ltuWW').value='after 3, I work mornings'; $('ltuWGo').click(); await sleep(300);
  const k1l=DATA.leads.find(l=>l.id==='K1');
  ok('lead page · a person adds their wish, and it is theirs (it sticks)', k1l.contact_wish && k1l.contact_wish.how==='call' && k1l.contact_wish.start==='15:00' && k1l.contact_wish.by==='Samantha T' && /after 3, I work mornings/.test(txt('lwHost')), k1l.contact_wish);
  /* settings */
  switchTab('leadsstarts'); await sleep(150); renderLeadsStarts(); await sleep(200);
  document.querySelector('#ltuBox details:last-of-type').open=true;
  $('ltuSS1').value='12:30'; await LTU.saveShifts(document.querySelector('#ltuBox button.primary')); await sleep(200);
  const ls=DATA.ops_settings.lead_shifts;
  ok('settings · hours save, with each person\'s email from the Team page', ls && ls.live===true && ls.people.length===2 && ls.people[1].start==='12:30' && ls.people[0].email==='kry@mo-care.com', ls);
  ok('settings · each person\'s email time saves', (DATA.ops_settings.lead_touch_emails.people||[]).map(p=>p.name+' '+p.at).join()==='Krystal 06:00,Mary 12:45', DATA.ops_settings.lead_touch_emails);
  /* 2026-12-17: one person can own every new lead */
  ok('settings · the owner picker starts on "whoever is working" and no owner is saved', $('ltuSOwner').value==='' && !('owner' in ls) && /whoever is working when they come in/.test($('ltuSOwnerNote').textContent), [ls, $('ltuSOwnerNote').textContent]);
  $('ltuSOwner').value='Mary'; $('ltuSOwner').dispatchEvent(new Event('change'));
  ok('settings · picking Mary says what changes, in plain words', /When Mary is not in, whoever is working gets the 5-minute text/.test($('ltuSOwnerNote').textContent) && /stays Mary's/.test($('ltuSOwnerNote').textContent), $('ltuSOwnerNote').textContent);
  await LTU.saveShifts(document.querySelector('#ltuBox button.primary')); await sleep(200);
  ok('settings · the owner saves with the hours, and the picker shows it after', DATA.ops_settings.lead_shifts.owner==='Mary' && DATA.ops_settings.lead_shifts.people.length===2 && $('ltuSOwner').value==='Mary', DATA.ops_settings.lead_shifts);
  $('ltuSOwner').value=''; await LTU.saveShifts(document.querySelector('#ltuBox button.primary')); await sleep(200);
  ok('settings · back to "whoever is working" takes the owner away', !('owner' in DATA.ops_settings.lead_shifts), DATA.ops_settings.lead_shifts);
  const cb=[...document.querySelectorAll('#ltuBox input[type=checkbox]')].find(c=>/lead_touches_live/.test(c.getAttribute('onchange')||''));
  cb.checked=true; await LTU.toggle('lead_touches_live', cb); await sleep(200);
  ok('settings · the switch saves with a since', DATA.ops_settings.lead_touches_live===true && !!DATA.ops_settings.lead_touches_live_since);
  ok('on · no owner preview words', !/Owner preview/.test(txt('ltuBox')));
  // separate cards and Stop follow-up (Samantha 2026-12-01)
  LTU.view('Krystal'); await sleep(150);
  const rws=[...document.querySelectorAll('#ltuBox .ltu-card .ltu-row[data-lead]')];
  const gap=rws.length>1 ? rws[1].getBoundingClientRect().top - rws[0].getBoundingClientRect().bottom : 99;
  ok('cards · each family is its own card with space between and a colored edge', rws.length>=1 && getComputedStyle(rws[0]).borderLeftWidth==='5px' && gap>=10, [rws.length, gap, rws[0] && getComputedStyle(rws[0]).borderLeftWidth]);
  ok('cards · numbered "1 of N"', /1 of \d/.test(rws[0].textContent), rws[0].textContent.slice(0,80));
  const sb=[...document.querySelectorAll('[data-lead="K1"] .ltu-btn')].find(b=>/Stop follow-up/.test(b.textContent));
  ok('stop · a Stop follow-up button on the row', !!sb);
  LTU.stop('K1', sb); await sleep(100);
  ok('stop · it asks why and says they come back if they reach out', /come back on their own/.test(document.body.textContent) && !!$('ltuStW'));
  $('ltuStW').value='Already has care'; $('ltuStN').value='daughter moved in'; $('ltuStGo').click(); await sleep(300);
  const k1s=DATA.leads.find(x=>x.id==='K1');
  ok('stop · saved on the lead with why and who, lead stays open', k1s.touch_stop && k1s.touch_stop.why==='Already has care: daughter moved in' && !!k1s.touch_stop.by && k1s.status!=='Lost' && L.writes.some(w=>w.k==='leads'), k1s.touch_stop);
  ok('stop · K1 leaves the list', !document.querySelector('#ltuBox [data-lead="K1"]'), txt('ltuBox').slice(0,300));
  openLeadProfile('K1','summary'); await sleep(300);
  ok('stop · lead page says Inactive, why, and Bring back', /Inactive/.test(txt('lwHost')) && /daughter moved in/.test(txt('lwHost')) && /Bring back/.test(txt('lwHost')), txt('lwHost').slice(0,500));
  switchTab('leadsstarts'); renderLeadsStarts(); await sleep(200);
  const pill=[...document.querySelectorAll('#lbLookup .filter-pill')].find(b=>/^Inactive/.test(b.textContent.trim()));
  ok('board · an Inactive pill in Look up, with the count', !!pill && /Inactive 1/.test(pill.textContent), pill && pill.textContent);
  ok('board · K1 is off the working board', !document.querySelector('#lbBoard [data-open-lead="K1"], #lbBoard [data-lead-id="K1"]') || /Inactive/.test(txt('lbBoard')));
  lbFilter('set:inactive'); await sleep(200);
  ok('board · Inactive lists K1 with the reason and Bring back', /Already has care: daughter moved in/.test(txt('lbBoard')) && /Bring back/.test(txt('lbBoard')) && /come back on their own/.test(txt('lbBoard')), txt('lbBoard').slice(0,400));
  await lbBringBack('K1', [...document.querySelectorAll('#lbBoard button')].find(b=>/Bring back/.test(b.textContent))); await sleep(300);
  ok('board · Bring back: history kept, back on the board, Inactive empty', !k1s.touch_stop && (k1s.touch_stop_history||[]).length===1 && !!k1s.touch_back && /Nobody here/.test(txt('lbBoard')), txt('lbBoard').slice(0,300));
  lbFilter('All'); await sleep(150);
  // quiet for 30 days: Inactive by itself
  const Q={ id:'Q1', first_name:'Quinn', last_name:'Quiet', phone:'+14175550299', status:'Contacted', assigned_coordinator:'Krystal', created_at:new Date(Date.now()-60*864e5).toISOString(),
    contact_events:[{ at:new Date(Date.now()-40*864e5).toISOString(), actor:'human', direction:'out', channel:'call', outcome:'connected' }] };
  DATA.leads.push(Q); renderLeadsStarts(); await sleep(200);
  ok('quiet · 40 days with no real contact goes Inactive by itself', /No real contact in 40 days/.test((lsRows().find(r=>r.l.id==='Q1')||{}).move||'') && (lsRows().find(r=>r.l.id==='Q1')||{}).set==='inactive', lsRows().find(r=>r.l.id==='Q1'));
  LTU.view('Krystal'); await sleep(100);
  ok('quiet · not on the touches list', !document.querySelector('#ltuBox [data-lead="Q1"]'));
  return R;
}
"""
def serve(route):
    path = route.request.url.split('://', 1)[1].split('/', 1)[1].split('?')[0] or 'index.html'
    f = os.path.join(ROOT, path)
    if os.path.isfile(f):
        route.fulfill(path=f, content_type=mimetypes.guess_type(f)[0] or 'application/octet-stream')
    else:
        route.fulfill(status=404, body='')
sys.path.insert(0, HERE)
from clock_pin import pin
with sync_playwright() as pw:
    b = pw.chromium.launch(); R = []
    for name, size in (('desktop', {'width': 1360, 'height': 1000}), ('phone', {'width': 390, 'height': 844})):
        pg = b.new_page(viewport=size); pin(pg)
        pg.route('**/*', lambda r: serve(r) if r.request.url.startswith('http://hub.test/') else (r.abort() if 'supabase.co' in r.request.url else r.continue_()))
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        pg.goto('http://hub.test/index.html?proof=leadtouches-' + name); pg.wait_for_timeout(1500)
        pg.evaluate("()=>{ window.__realOpen=openLeadProfile; }")
        pg.evaluate('s=>(0,eval)(s)', STUB); pg.evaluate('s=>(0,eval)(s)', EXTRA)
        r = pg.evaluate(T); r.append(['PASS' if not errs else 'FAIL', 'no page errors', errs[:3]])
        R += [[a, name + ': ' + n, d] for a, n, d in r]
        if SHOTS:
            os.makedirs(SHOTS, exist_ok=True)
            pg.evaluate("()=>{ LTU.view('Mary'); switchTab('leadsstarts'); renderLeadsStarts(); document.getElementById('ltuBox').scrollIntoView(); }"); pg.wait_for_timeout(600)
            pg.screenshot(path=os.path.join(SHOTS, 'lead-touches-' + name + '.png'), full_page=False)
        pg.close()
    b.close()
for s_, n, d in R: print(s_, '·', n, '' if s_ == 'PASS' else d)
print(sum(r[0] == 'PASS' for r in R), '/', len(R))
