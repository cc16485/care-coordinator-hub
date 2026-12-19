"""Team Line (2026-12-18, her "Start building now"). The real page, offline, with a made-up database kept in the browser's
storage so a reload as another person reads what the first one wrote. Walks it as a coordinator, a second coordinator and
an owner: the Office group, a Procedure suggested while typing, attaching one, Answer today, reactions, "I've got it",
Seen by, a private one-to-one nobody else sees, People for owners only, and the phone layout.
(python3 tests/browser/team_line_look.py; SHOTS=<dir> for pictures)"""
import os, sys, json, pathlib
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).resolve(); ROOT = HERE.parents[2]
SHOTS = os.environ.get('SHOTS')
MIME = {'.html':'text/html', '.js':'application/javascript', '.png':'image/png', '.svg':'image/svg+xml', '.webmanifest':'application/manifest+json'}

# a stand-in for supabase-js. Row rules as the database: one-to-one only for its two people, author/person stamped from
# who is signed in (never from the page), owners alone see People.
FAKE_SB = r"""
window.__calls=[];
window.supabase={ createClient(){
  const load=()=>JSON.parse(localStorage.getItem('fake_db')||'null')||{
      team_line_people:[{email:'pat@x.test',name:'Pat Owner',title:'Owner',active:true},{email:'ned@x.test',name:'Ned Coordinator',title:'Care Coordinator',active:true},
                        {email:'lou@x.test',name:'Lou Coordinator',title:'Care Coordinator',active:true}],
      team_line_threads:[{id:'00000000-0000-4000-8000-000000000001',kind:'group',title:'Office',members:[],last_at:'2026-12-18T15:00:00Z'}],
      team_line_messages:[], team_line_reads:[], team_line_reactions:[],
      app_data:[{key:'sop_library',data:[
        {id:'sop1',title:'Caregiver call-in under 4 hours',when:'A caregiver calls in sick less than 4 hours before a shift',steps:['Find cover in AxisCare','Tell the family the new caregiver'],done_when:'The shift is covered.',escalate_if:'Nobody can cover by 1 hour before.'},
        {id:'sop2',title:'New client home visit',when:'A family is ready for the first home visit',steps:['Book the visit']},
        {id:'sop3',title:'Draft call-in',status:'draft',when:'caregiver calls in sick shift'}]}]};
  const keep=d=>localStorage.setItem('fake_db',JSON.stringify(d));
  const me=()=>localStorage.getItem('fake_me')||'ned@x.test';
  const owner=()=>me()==='pat@x.test';
  const uid=()=>'00000000-0000-4000-8000-'+String(Date.now()).slice(-8)+String(Math.floor(Math.random()*9000+1000));
  const canSee=(d,tid)=>{ const t=d.team_line_threads.find(x=>x.id===tid); return !!t && (t.kind==='group'||t.members.includes(me())); };
  const visible=(d,table)=>{ const rows=d[table]||[];
    if(table==='team_line_threads') return rows.filter(t=>canSee(d,t.id));
    if(table==='team_line_messages'||table==='team_line_reads') return rows.filter(r=>canSee(d,r.thread_id));
    if(table==='team_line_reactions') return rows.filter(r=>{ const m=d.team_line_messages.find(x=>x.id===r.message_id); return m&&canSee(d,m.thread_id); });
    return rows; };
  return {
    auth:{ getSession:async()=>({ data:{ session:{ access_token:'t', user:{ email:me() } } } }), signInWithPassword:async()=>({ data:{}, error:null }) },
    channel(){ const c={ on(){ return c; }, subscribe(){ return c; } }; return c; },
    async rpc(name,args){ window.__calls.push(['rpc',name,args]); const d=load();
      if(name==='team_line_me') return { data: d.team_line_people.some(p=>p.email===me()&&p.active)?me():null, error:null };
      if(name==='team_line_owner') return { data: owner(), error:null };
      if(name==='team_line_read'){ if(!canSee(d,args.p_thread)) return {data:null,error:null}; d.team_line_reads=d.team_line_reads.filter(r=>!(r.thread_id===args.p_thread&&r.person===me()));
        d.team_line_reads.push({thread_id:args.p_thread,person:me(),read_at:new Date().toISOString()}); keep(d); return {data:null,error:null}; }
      if(name==='team_line_ack'){ const m=d.team_line_messages.find(x=>x.id===args.p_message); if(m&&!m.acked_by&&m.author!==me()){ m.acked_by=me(); m.acked_at=new Date().toISOString(); keep(d); } return {data:m&&m.acked_by,error:null}; }
      if(name==='team_line_direct'){ const w=args.p_with, k=[me(),w].sort().join('|'); let t=d.team_line_threads.find(x=>x.pair_key===k);
        if(!t){ t={id:uid(),kind:'direct',title:'',members:[me(),w].sort(),pair_key:k,last_at:new Date().toISOString()}; d.team_line_threads.push(t); keep(d); } return {data:t.id,error:null}; }
      if(name==='team_line_ask'){ d.asks=d.asks||[]; const w=d.asks.some(a=>a.person===me()&&a.kind===args.p_kind); if(!w) d.asks.push({person:me(),kind:args.p_kind}); keep(d); return {data:w?'wait':'ok',error:null}; }
      if(name==='team_line_push_save'||name==='team_line_push_off') return {data:true,error:null};
      return { data:null, error:{message:'unknown rpc '+name} }; },
    from(table){ const f=[]; let op='select', body=null, one=false, maybe=false;
      const p={ select(){ if(op==='select') op='select'; return p; }, order(){ return p; }, limit(){ return p; },
        eq(k,v){ f.push(r=>String(r[k])===String(v)); return p; }, gte(k,v){ f.push(r=>String(r[k]||'')>=String(v)); return p; }, in(k,v){ f.push(r=>v.includes(r[k])); return p; },
        single(){ one=true; return p; }, maybeSingle(){ maybe=true; return p; },
        insert(b){ op='insert'; body=b; return p; }, update(b){ op='update'; body=b; return p; }, upsert(b){ op='upsert'; body=b; return p; }, delete(){ op='delete'; return p; },
        then(a,b){ window.__calls.push([table,op,body&&JSON.parse(JSON.stringify(body))]); const d=load(); let out;
          if(op==='insert'&&table==='team_line_messages'){ if(!canSee(d,body.thread_id)) out={data:null,error:{message:'row-level security'}};
            else { const row=Object.assign({},body,{id:uid(),author:me(),acked_by:null,acked_at:null,created_at:new Date().toISOString()}); d.team_line_messages.push(row);
              d.team_line_threads.find(t=>t.id===body.thread_id).last_at=row.created_at; keep(d); out={data:one?row:[row],error:null}; } }
          else if(op==='insert'&&table==='team_line_reactions'){ d.team_line_reactions.push(Object.assign({},body,{person:me(),created_at:new Date().toISOString()})); keep(d); out={data:null,error:null}; }
          else if((op==='upsert'||op==='update')&&table==='team_line_people'){ if(!owner()) out={data:null,error:{message:'row-level security'}};
            else if(op==='upsert'){ d.team_line_people=d.team_line_people.filter(x=>x.email!==body.email); d.team_line_people.push(body); keep(d); out={data:null,error:null}; }
            else { d.team_line_people.filter(r=>f.every(fn=>fn(r))).forEach(r=>Object.assign(r,body)); keep(d); out={data:null,error:null}; } }
          else if(op==='delete'){ d[table]=(d[table]||[]).filter(r=>!(f.every(fn=>fn(r))&&r.person===me())); keep(d); out={data:null,error:null}; }
          else if(op==='select'){ let rows=table==='app_data'?d.app_data:visible(d,table); rows=rows.filter(r=>f.every(fn=>fn(r)));
            if(table==='team_line_messages') rows=rows.slice().sort((x,y)=>x.created_at.localeCompare(y.created_at));
            out={ data: (one||maybe)?(rows[0]||null):JSON.parse(JSON.stringify(rows)), error:null }; }
          else out={data:null,error:{message:'not expected '+table+' '+op}};
          return Promise.resolve(out).then(a,b); } }; return p; } }; } };
"""
def serve(route):
    url = route.request.url
    if url.startswith('http://tl.local/'):
        p = ROOT / url.split('http://tl.local/', 1)[1].split('?')[0].split('#')[0]
        return route.fulfill(status=200, body=p.read_bytes(), content_type=MIME.get(p.suffix, 'application/octet-stream')) if p.is_file() else route.fulfill(status=404, body='')
    if 'supabase-js' in url: return route.fulfill(status=200, body=FAKE_SB, content_type='application/javascript')
    if 'fonts.g' in url: return route.fulfill(status=200, body='', content_type='text/css')
    return route.abort()

R = []
def ok(n, c, d=''): R.append(('PASS' if c else 'FAIL', n, '' if c else str(d)[:500]))

with sync_playwright() as pw:
    b = pw.chromium.launch()
    ctx = b.new_context(viewport={'width':1280, 'height':820}, timezone_id='America/Chicago')
    ctx.route('**/*', serve)
    pg = ctx.new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    def as_(who):
        pg.evaluate("w=>localStorage.setItem('fake_me',w)", who); pg.goto('http://tl.local/teamline.html'); pg.wait_for_selector('#app:not(.hide)'); pg.wait_for_timeout(300)
    pg.goto('http://tl.local/teamline.html'); pg.evaluate("localStorage.clear()")

    # 1 · Ned, a coordinator
    as_('ned@x.test')
    ok('opens on the Office group', pg.inner_text('#convTitle') == 'Office', pg.inner_text('#convTitle'))
    ok('empty Office says to use it instead of her cell', 'instead of her cell' in pg.inner_text('#list'), pg.inner_text('#list'))
    ok('one to one lists everyone else', [x.strip().split('\n')[0] for x in pg.locator('#directs .conv .nm').all_inner_texts()] == ['Lou Coordinator', 'Pat Owner'], pg.locator('#directs .conv .nm').all_inner_texts())
    ok('a coordinator does not get the People button', pg.locator('#bPeople').is_hidden())
    pg.fill('#txt', 'A caregiver just called in sick for her 2pm shift, what should I do?'); pg.dispatch_event('#txt', 'input'); pg.wait_for_timeout(600)
    ok('a Procedure is suggested while typing', pg.locator('#hint').is_visible() and 'Caregiver call-in under 4 hours' in pg.inner_text('#hint'), pg.inner_text('#hint'))
    ok('a draft Procedure is never suggested', 'Draft call-in' not in pg.inner_text('#hint'))
    pg.click('#hint [data-sop="sop1"]'); pg.wait_for_selector('#dView[open]')
    ok('tapping it shows the steps', 'Find cover in AxisCare' in pg.inner_text('#viewBody') and 'Ask for help if' in pg.inner_text('#viewBody'))
    pg.click('#dView .useit')
    ok('attached to the message', 'Caregiver call-in under 4 hours' in pg.inner_text('#attached'))
    pg.click('[data-u="today"]')
    ok('Answer today explains the text', '10 minutes' in pg.inner_text('#urgWhat'), pg.inner_text('#urgWhat'))
    if SHOTS: pg.screenshot(path=os.path.join(SHOTS, 'team_line_compose.png'))
    pg.click('#bSend'); pg.wait_for_timeout(300)
    ins = [c for c in pg.evaluate('window.__calls') if c[0] == 'team_line_messages' and c[1] == 'insert']
    ok('sent with urgency and the Procedure', ins and ins[-1][2]['urgency'] == 'today' and ins[-1][2]['sop'] == {'id':'sop1', 'title':'Caregiver call-in under 4 hours'}, ins)
    ok('the page never sends who wrote it (the database stamps it)', ins and 'author' not in ins[-1][2], ins)
    ok('the message shows with its tag and Procedure card', pg.locator('.msg.today').count() == 1 and pg.locator('.msg .sopcard').count() == 1 and 'Answer today' in pg.inner_text('.msg.today'))
    ok('the sender waits for "I\'ve got it" (no button on their own)', pg.locator('[data-ack]').count() == 0 and 'Waiting for someone' in pg.inner_text('.msg.today'))
    ok('box cleared and back to FYI', pg.input_value('#txt') == '' and pg.locator('[data-u="fyi"].on').count() == 1)
    pg.hover('.msg.today'); pg.click('.msg.today .addrx'); pg.click('.pick [data-emoji="❤️"]'); pg.wait_for_timeout(200)
    ok('a love reaction shows, marked mine', pg.locator('.rx button.mine').count() == 1 and '❤️ 1' in pg.inner_text('.rx'))
    pg.click('.rx button.mine'); pg.wait_for_timeout(200)
    ok('tapping it again takes it back', pg.locator('.rx button.mine').count() == 0)

    # 2 · Lou, the other coordinator
    as_('lou@x.test')
    ok('the Office group is open and nothing left unread', pg.inner_text('#convTitle') == 'Office' and pg.locator('#groups .dot').count() == 0)
    ok('opening it marks it read', any(c[0] == 'rpc' and c[1] == 'team_line_read' for c in pg.evaluate('window.__calls')))
    ok('Lou sees "I\'ve got it"', pg.locator('[data-ack]').count() == 1)
    pg.click('[data-ack]'); pg.wait_for_timeout(200)
    ok('"I\'ve got it" shows who has it', 'You have it' in pg.inner_text('.msg.today'), pg.inner_text('.msg.today'))
    pg.hover('.msg.today'); pg.click('.msg.today .addrx'); pg.click('.pick [data-emoji="👍"]'); pg.wait_for_timeout(200)
    pg.click('#directs .conv:has-text("Pat Owner")'); pg.wait_for_timeout(200)
    ok('a new one to one opens before any message', pg.inner_text('#convTitle') == 'Pat Owner' and 'Private between you and Pat' in pg.inner_text('#convSub'))
    pg.fill('#txt', 'Private question for Pat'); pg.click('[data-u="urgent"]')
    ok('Urgent explains the wake-up phones', 'wake-up phones' in pg.inner_text('#urgWhat'))
    pg.press('#txt', 'Enter'); pg.wait_for_timeout(300)
    ok('Enter sends; the one to one now exists', pg.locator('.msg.urgent').count() == 1 and any(c[1] == 'team_line_direct' for c in pg.evaluate('window.__calls')))

    # 3 · Ned again: sees Lou has it and the thumbs up, never Lou and Pat's private conversation
    as_('ned@x.test')
    ok('Ned sees Lou has it', 'Lou has it' in pg.inner_text('.msg.today'), pg.inner_text('.msg.today'))
    ok('Ned sees the thumbs up', '👍 1' in pg.inner_text('.msg.today .rx'))
    ok('Seen by Lou', 'Seen by Lou' in pg.inner_text('#list'), pg.inner_text('#list'))
    ok('Ned never sees the private message', 'Private question' not in pg.content())

    # 4 · Pat, an owner
    as_('pat@x.test')
    ok('the owner gets People', pg.locator('#bPeople').is_visible())
    ok('Pat has an unread one to one from Lou', pg.locator('#directs .conv:has-text("Lou") .dot').count() == 1)
    pg.click('#directs .conv:has-text("Lou")'); pg.wait_for_timeout(200)
    ok('Pat reads it, urgent, with "I\'ve got it"', 'Private question for Pat' in pg.inner_text('#list') and pg.locator('[data-ack]').count() == 1)
    if SHOTS: pg.screenshot(path=os.path.join(SHOTS, 'team_line_owner.png'))
    pg.click('#bPeople'); pg.fill('#pEmail', 'Bree@X.test'); pg.fill('#pName', 'Bree Lead'); pg.fill('#pTitle', 'Lead Caregiver'); pg.click('#bAdd'); pg.wait_for_timeout(300)
    ok('an owner adds a lead caregiver (email made lower case)', 'Bree Lead' in pg.inner_text('#peopleList') and 'bree@x.test' in pg.inner_text('#peopleList'))
    pg.click('#bPeopleClose')
    ok('the new person shows under one to one', pg.locator('#directs .conv:has-text("Bree Lead")').count() == 1)
    pg.click('#bAbout'); ok('How Team Line works says not to text her cell', "don't text or call Samantha's cell" in pg.inner_text('#dAbout')); pg.click('#bAboutClose')

    # 4b · putting Team Line on a phone, from a computer (12-18)
    pg.click('#bPhone'); pg.wait_for_timeout(300)
    ok('computer: the box shows the square code to scan', pg.locator('#phQr').is_visible() and pg.evaluate("document.getElementById('phQr').naturalWidth") > 0)
    pg.click('#bTextMe'); pg.wait_for_timeout(200)
    ok('computer: "Text me Team Line" asks the server and says it is on its way', 'On its way from the office line' in pg.inner_text('#textMeMsg') and
       any(c[0] == 'rpc' and c[1] == 'team_line_ask' and c[2] == {'p_kind': 'link'} for c in pg.evaluate('window.__calls')))
    pg.click('#bTextMe'); pg.wait_for_timeout(200)
    ok('computer: a second tap is not a second text', 'already on its way' in pg.inner_text('#textMeMsg'))
    # the test site is http, where browsers allow no notifications at all; the live site is https
    secure = pg.evaluate('window.isSecureContext && "serviceWorker" in navigator')
    ok('computer: notifications can be turned on here (https), or the box says this browser cannot',
       (pg.locator('#bPushOn').is_visible() and 'when someone writes to you' in pg.inner_text('#pushWhat')) if secure else
       ('cannot show notifications' in pg.inner_text('#pushWhat') and pg.locator('#bPushOn').is_hidden()), pg.inner_text('#pushWhat'))
    ok('computer: the box links the wall sign', pg.locator('a[href="team-line-sign.html"]').count() == 1)
    if SHOTS: pg.screenshot(path=os.path.join(SHOTS, 'team_line_phone_box.png'))
    pg.click('#bPhoneClose')
    sg = ctx.new_page(); sg.goto('http://tl.local/team-line-sign.html'); sg.wait_for_timeout(300)
    ok('wall sign: the code shows, big', sg.evaluate("document.querySelector('.qr').getBoundingClientRect().width") > 250 and 'cc.mo-care.com/teamline' in sg.inner_text('body'))
    if SHOTS: sg.screenshot(path=os.path.join(SHOTS, 'team_line_sign.png'), full_page=True)
    sg.close()

    # 5 · not on Team Line
    as_x = pg.evaluate("localStorage.setItem('fake_me','nobody@x.test')"); pg.goto('http://tl.local/teamline.html'); pg.wait_for_timeout(400)
    ok('someone not on Team Line is told to ask an owner', pg.locator('#notOn').is_visible() and pg.locator('#app').is_hidden())

    # 6 · a phone
    ph = b.new_context(viewport={'width':390, 'height':780}, timezone_id='America/Chicago', is_mobile=True, has_touch=True)
    ph.route('**/*', serve); m = ph.new_page()
    m.goto('http://tl.local/teamline.html'); m.evaluate("d=>{localStorage.setItem('fake_db',d);localStorage.setItem('fake_me','ned@x.test')}", pg.evaluate("localStorage.getItem('fake_db')"))
    m.goto('http://tl.local/teamline.html'); m.wait_for_selector('#app:not(.hide)'); m.wait_for_timeout(300)
    ok('phone: opens on the list of conversations', m.locator('nav').is_visible() and m.locator('main').is_hidden())
    w = m.evaluate('document.documentElement.scrollWidth'); ok('phone: nothing wider than the screen', w <= 390, w)
    if SHOTS: m.screenshot(path=os.path.join(SHOTS, 'team_line_phone_list.png'))
    m.click('#groups .conv'); ok('phone: tapping one opens it full width', m.locator('main').is_visible() and m.locator('nav').is_hidden())
    if SHOTS: m.screenshot(path=os.path.join(SHOTS, 'team_line_phone.png'))
    m.click('#bBack'); ok('phone: Back shows the conversations', m.locator('nav').is_visible() and m.locator('main').is_hidden())
    gid = m.evaluate("JSON.parse(localStorage.getItem('fake_db')).team_line_threads.find(t=>t.kind==='group').id")
    m.goto('about:blank'); m.goto('http://tl.local/teamline.html#t=' + gid); m.wait_for_selector('#app:not(.hide)'); m.wait_for_timeout(300)
    ok('phone: the link in a text opens straight to the conversation', m.locator('main').is_visible() and m.inner_text('#convTitle') == 'Office')
    ip = b.new_context(viewport={'width':390, 'height':780}, timezone_id='America/Chicago', is_mobile=True, has_touch=True,
        user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1')
    ip.route('**/*', serve); i = ip.new_page()
    i.goto('http://tl.local/teamline.html'); i.evaluate("d=>{localStorage.setItem('fake_db',d);localStorage.setItem('fake_me','ned@x.test')}", pg.evaluate("localStorage.getItem('fake_db')"))
    i.goto('http://tl.local/teamline.html'); i.wait_for_selector('#app:not(.hide)'); i.click('#bPhone'); i.wait_for_timeout(300)
    ok('iPhone in Safari: told to add to Home Screen first, no Turn on button', 'once Team Line is on your Home Screen' in i.inner_text('#pushWhat') and i.locator('#bPushOn').is_hidden(), i.inner_text('#pushWhat'))
    ok('iPhone in Safari: no notifications bar nagging', i.locator('#phoneBar').is_hidden())
    ok('iPhone: no square code on the phone itself, the Text me button is there', i.locator('#phQr').is_hidden() and i.locator('#bTextMe').is_visible())
    w = i.evaluate('document.documentElement.scrollWidth'); ok('iPhone: the box fits the screen', w <= 390, w)
    if SHOTS: i.screenshot(path=os.path.join(SHOTS, 'team_line_phone_box_iphone.png'))
    ip.close()
    ok('no page errors', not errs, errs)
    b.close()

for r in R: print(r[0], r[1], r[2])
bad = [r for r in R if r[0] != 'PASS']
print(f'\n{len(R) - len(bad)}/{len(R)} passed'); sys.exit(1 if bad else 0)
