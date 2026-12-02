/* call-grade.js · the six checks on each call with a family, and the coaching (Samantha 2026-12-01: "a way to grade the
   lead calls as well, and give coaching"; mockup https://claude.ai/artifact/YXtVmvRDKySYHcwbisMhU9; her decisions: just
   the six checks (no letter grade), coordinators see their own checks, every call with a family until they are a client
   or closed, coaching on the lead page and a Friday email; "Yes, build it").
   The grades come from the server job call-coach (Staffing repo, table call_grades). The database lets each coordinator
   read only her own calls; the owner reads all, may change a check (that teaches the coach her standard) and may star a
   Call of the Week. Shown while ops_settings.call_grade_live is on, or as an owner's own preview (localStorage cgPreview).
   window.CallGrade: leadHtml(l) on the lead page (lead-workspace.js), headerHtml() on the lead touches list, open() the
   coaching page. Nothing here sends anything to anyone. */
(function(root){
  'use strict';
  /* eight checks (her review 12-01 dropped "How to reach them"; then her list: how they heard about us, attempt to book the
     assessment, an email or address to send materials, ask if we can follow up; how they heard about us toward the end). Same order as _shared/call-grade.ts. */
  const CHECKS = [['why_now', 'Why now', 'What made them call today'],
    ['story_first', 'Their story first', 'They talked more; we said it back'],
    ['real_picture', 'The real picture', 'Who, what is happening, what they tried, who decides'], ['price_plan', 'Price after their story', 'Honest, tied to their situation'],
    ['next_step', 'Asked to book the assessment', 'Offered the assessment with two times'], ['heard_about_us', 'How they heard about us', 'Asked how they found us, near the end'], ['send_info', 'Email or address for materials', 'Got where to send our information'],
    ['follow_up_ok', 'Asked to follow up', 'Asked if we can check back with them']];
  const NAME = Object.fromEntries(CHECKS.map(c => [c[0], c[1]]));
  const STALLS = { family_decision:'"I need to talk to my family"', price:'Price', just_looking:'"Just gathering information"', timing:'Not ready yet', other:'Something else' };
  const PILL = { yes:['Yes', '#DDF1EC', '#0F5E52'], partly:['Partly', '#FDE9CC', '#7A4A06'], missed:['Missed', '#F8DEDA', '#8A2A1C'], na:['n/a', '#EEF1F4', '#3C4E60'] };
  const PREVIEW = 'cgPreview', TTL = 60e3;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
  const S = () => (((typeof DATA !== 'undefined' ? DATA : root.DATA) || {}).ops_settings) || {};   // eslint-disable-line no-undef
  const owner = () => typeof root.ccIsOwner === 'function' && root.ccIsOwner();
  const me = () => (typeof root.ccActor === 'function' && root.ccActor()) || {};
  /* the Hub's database client is the page's own `let sb` (index.html), reachable by name from this script */
  const db = () => { try{ return typeof sb !== 'undefined' && sb ? sb : null; }catch(e){ return null; } };   // eslint-disable-line no-undef
  function liveOn(){ return S().call_grade_live === true; }
  function preview(){ try{ return root.localStorage.getItem(PREVIEW) === '1'; }catch(e){ return false; } }
  /* the owner sees it while she tries it (ops_settings.call_grade_trial) or previews it; everyone once call_grade_live is on */
  function on(){ return liveOn() || (owner() && (preview() || S().call_grade_trial === true)); }
  const BY_LEAD = {}, LOADING = {};
  let WEEK = null, RANGE = 7;

  function style(){
    if(document.getElementById('ccgStyle')) return;
    const s = document.createElement('style'); s.id = 'ccgStyle';
    s.textContent = '.ccg-card{background:#fff;border:1px solid #d6dbe1;border-radius:14px;padding:16px 18px;margin-top:12px;}'
      + '.ccg-k{font-size:11.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#1F7A8C;}'
      + '.ccg-call{border:1px solid #e4e1d8;border-radius:12px;margin-top:10px;overflow:hidden;}.ccg-call>summary{list-style:none;cursor:pointer;display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;justify-content:space-between;padding:12px 14px;min-height:44px;}'
      + '.ccg-call>summary::-webkit-details-marker{display:none;}.ccg-when{font-weight:700;color:#0D365F;font-size:14.5px;}.ccg-sub{font-size:12.5px;color:#55677a;}'
      + '.ccg-score{background:#0D365F;color:#fff;border-radius:999px;padding:4px 12px;font-size:13px;font-weight:700;white-space:nowrap;}'
      + '.ccg-body{padding:0 14px 14px;display:flex;flex-direction:column;gap:12px;}.ccg-meas{display:flex;flex-wrap:wrap;gap:10px;}.ccg-m{flex:1 1 200px;background:#F6F4EE;border-radius:10px;padding:10px 12px;font-size:13.5px;color:#0D365F;}'
      + '.ccg-m b{display:block;font-size:11.5px;color:#55677a;font-weight:600;margin-bottom:4px;}.ccg-bar{display:flex;height:10px;border-radius:999px;overflow:hidden;margin:4px 0;}'
      + '.ccg-row{display:grid;grid-template-columns:minmax(140px,190px) 74px minmax(0,1fr);gap:12px;padding:10px 12px;border-top:1px solid #efede6;align-items:start;}.ccg-row:first-child{border-top:0;}'
      + '.ccg-rows{border:1px solid #e4e1d8;border-radius:12px;overflow:hidden;}.ccg-n{font-weight:700;color:#0D365F;font-size:14px;}.ccg-pill{justify-self:start;font-size:12px;font-weight:700;padding:3px 10px;border-radius:999px;}'
      + '.ccg-q{font-size:13.5px;line-height:1.5;color:#16283a;}.ccg-own{font-size:12px;color:#7A4A06;margin-top:4px;}'
      + '.ccg-two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;}@media(max-width:700px){.ccg-two{grid-template-columns:minmax(0,1fr);}.ccg-row{grid-template-columns:minmax(0,1fr);}}'
      + '.ccg-good{background:#EAF4F6;border-radius:12px;padding:12px 14px;font-size:14px;line-height:1.5;}.ccg-try{background:#FDE9CC;border-radius:12px;padding:12px 14px;font-size:14px;line-height:1.5;}'
      + '.ccg-words{background:#fff;border-radius:9px;padding:9px 12px;margin-top:6px;font-weight:600;color:#0D365F;}'
      + '.ccg-btn{min-height:40px;padding:0 14px;border-radius:9px;border:1px solid #d6dbe1;background:#fff;color:#0D365F;font-size:13.5px;cursor:pointer;}.ccg-btn.go{background:#1F7A8C;border-color:#1F7A8C;color:#fff;font-weight:600;}'
      + '.ccg-bg{position:fixed;inset:0;background:rgba(13,54,95,.35);z-index:9000;display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:30px 12px;}'
      + '.ccg-dlg{background:#F6F4EE;border-radius:16px;max-width:1100px;width:100%;padding:22px 24px;box-sizing:border-box;}.ccg-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;}'
      + '.ccg-stat{display:flex;flex-wrap:wrap;gap:14px;margin:8px 0;}.ccg-stat div{min-width:80px;}.ccg-stat b{display:block;font-size:22px;color:#0D365F;}.ccg-stat span{font-size:12px;color:#55677a;}'
      + '.ccg-tbl{width:100%;border-collapse:collapse;font-size:13.5px;}.ccg-tbl td,.ccg-tbl th{padding:7px 8px;border-top:1px solid #efede6;text-align:left;}.ccg-tbl th{font-size:11.5px;color:#55677a;text-transform:uppercase;letter-spacing:.05em;}';
    document.head.appendChild(s);
  }

  /* the owner's change wins over the coach's */
  function eff(g, key){
    const o = (g.owner_checks || []).find(x => x && x.key === key);
    return o && o.status ? o.status : ((g.checks || []).find(x => x && x.key === key) || {}).status || '';
  }
  function score(g){
    const st = CHECKS.map(c => eff(g, c[0])), n = st.filter(s => s && s !== 'na').length, yes = st.filter(s => s === 'yes').length;
    const partly = st.filter(s => s === 'partly').length, missed = st.filter(s => s === 'missed').length;
    return { yes, n, partly, missed, words:yes + ' of ' + n + ' checks', sub:[partly ? partly + ' partly' : '', missed ? missed + ' missed' : ''].filter(Boolean).join(', ') };
  }
  function when(iso){
    const d = new Date(iso); if(isNaN(d)) return '';
    return d.toLocaleDateString('en-US', { timeZone:'America/Chicago', weekday:'short', month:'short', day:'numeric' }) + ' at ' + d.toLocaleTimeString('en-US', { timeZone:'America/Chicago', hour:'numeric', minute:'2-digit' });
  }
  const pill = s => { const p = PILL[s] || PILL.missed; return '<span class="ccg-pill" style="background:' + p[1] + ';color:' + p[2] + ';">' + p[0] + '</span>'; };

  /* ── loading ── */
  async function load(leadId){
    const k = String(leadId), c = BY_LEAD[k];
    if((c && Date.now() - c.at < TTL) || LOADING[k] || !db()) return;
    LOADING[k] = true;
    try{
      const { data, error } = await db().from('call_grades').select('*').eq('lead_id', k).eq('status', 'graded').order('msg_at', { ascending:false }).limit(30);
      BY_LEAD[k] = { at:Date.now(), rows:error ? [] : (data || []), error:error ? error.message : '' };
    }catch(e){ BY_LEAD[k] = { at:Date.now(), rows:[], error:String(e && e.message || e) }; }
    LOADING[k] = false;
    try{ if(typeof root.lwRender === 'function') root.lwRender(); }catch(e){}
  }

  /* ── one call ── */
  function callHtml(g, open){
    const sc = score(g), ts = Number(g.talk_share), who = esc(g.staff_name || 'the coordinator'), id = esc(g.message_id);
    const mins = g.seconds ? Math.max(1, Math.round(g.seconds / 60)) + ' min' : '';
    const meas = '<div class="ccg-meas">'
      + (Number.isFinite(ts) && ts > 0 ? '<div class="ccg-m"><b>Who talked</b><div class="ccg-bar"><div style="width:' + Math.round(ts * 100) + '%;background:#1F7A8C;"></div><div style="width:' + (100 - Math.round(ts * 100)) + '%;background:#F0A63A;"></div></div>'
        + '<span style="color:#14606F;font-weight:600;">' + who + ' ' + Math.round(ts * 100) + '%</span> · <span style="color:#7A4A06;font-weight:600;">the family ' + (100 - Math.round(ts * 100)) + '%</span></div>' : '')
      + '<div class="ccg-m"><b>Next step</b>' + (g.next_step === 'none' || !g.next_step ? 'None set on the call' : esc(g.next_step_words || (g.next_step === 'visit_booked' ? 'Home visit booked' : 'A set time to talk again'))) + '</div>'
      + (g.stall && g.stall.key ? '<div class="ccg-m"><b>What held them back</b>' + esc(STALLS[g.stall.key] || g.stall.key) + (g.stall.said ? '<div class="ccg-sub">"' + esc(g.stall.said) + '"</div>' : '') + '</div>' : '')
      + '</div>';
    const rows = '<div class="ccg-rows">' + CHECKS.map(c => {
      const x = (g.checks || []).find(y => y && y.key === c[0]) || {}, o = (g.owner_checks || []).find(y => y && y.key === c[0]), s = eff(g, c[0]);
      return '<div class="ccg-row"><div><div class="ccg-n">' + esc(c[1]) + '</div><div class="ccg-sub">' + esc(c[2]) + '</div></div>' + pill(s)
        + '<div><div class="ccg-q">' + (x.quote ? esc(x.quote) : '') + (x.note ? (x.quote ? ' ' : '') + '<span class="ccg-sub">' + esc(x.note) + '</span>' : '') + '</div>'
        + (o ? '<div class="ccg-own">Samantha changed this from ' + esc((PILL[x.status] || ['?'])[0]) + (o.note ? ': ' + esc(o.note) : '') + '</div>' : '')
        + (owner() ? '<button class="linklike" style="font-size:12.5px;" onclick="CallGrade.change(\'' + id + '\',\'' + c[0] + '\',this)">change</button>' : '') + '</div></div>';
    }).join('') + '</div>';
    const tip = g.tip || {};
    const coach = '<div class="ccg-two"><div class="ccg-good"><div class="ccg-k" style="color:#14606F;">What went well</div>' + esc(g.strength || '') + '</div>'
      + '<div class="ccg-try"><div class="ccg-k" style="color:#7A4A06;">One thing to try next time</div>' + (tip.check ? '<span class="ccg-sub">' + esc(NAME[tip.check] || '') + '</span>' : '')
      + '<div class="ccg-words">' + esc(tip.words || '') + '</div>' + (tip.why ? '<div style="font-size:12.5px;color:#7A4A06;margin-top:6px;">' + esc(tip.why) + '</div>' : '') + '</div></div>';
    const tools = owner() ? '<div style="display:flex;gap:8px;flex-wrap:wrap;"><button class="ccg-btn" onclick="CallGrade.star(\'' + id + '\',' + (!g.starred) + ',this)">' + (g.starred ? 'Remove from Call of the Week' : 'Make it Call of the Week') + '</button></div>' : '';
    return '<details class="ccg-call"' + (open ? ' open' : '') + '><summary><span><span class="ccg-when">Call with ' + who + ' · ' + esc(when(g.msg_at)) + '</span> <span class="ccg-sub">' + esc([mins, g.direction === 'outbound' ? 'we called' : 'they called'].filter(Boolean).join(' · ')) + '</span></span>'
      + '<span style="display:flex;gap:8px;align-items:center;">' + (g.starred ? '<span class="ccg-sub" style="color:#7A4A06;font-weight:700;">Call of the Week</span>' : '') + '<span class="ccg-score">' + esc(sc.words) + '</span>' + (sc.sub ? '<span class="ccg-sub">' + esc(sc.sub) + '</span>' : '') + '</span></summary>'
      + '<div class="ccg-body">' + meas + rows + coach + tools + '</div></details>';
  }

  /* the lead page box (lead-workspace.js puts it under Reaching them) */
  function leadHtml(l){
    if(!on() || !l || !l.id) return ''; style();
    const c = BY_LEAD[String(l.id)];
    if(!c){ load(l.id); return ''; }
    if(Date.now() - c.at >= TTL) load(l.id);
    if(!c.rows.length) return '';
    return '<div class="ccg-card"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;"><div class="ccg-k">Call coaching</div>'
      + (!liveOn() ? '<span class="ccg-sub"><b>Only you see this</b> until you show each coordinator her own checks</span>' : '') + '</div>'
      + c.rows.map((g, i) => callHtml(g, i === 0)).join('')
      + '<div class="ccg-sub" style="margin-top:8px;">The same eight checks on every call with a family, with the words that earned each one.' + (owner() ? '' : ' You see your own calls.') + '</div></div>';
  }

  /* ── the owner changes a check (it teaches the coach her standard), stars a call ── */
  function change(mid, key, btn){
    if(!owner() || typeof root.ccPopOpen !== 'function') return;
    root.ccPopOpen(btn, '<div style="font-size:13.5px;font-weight:700;margin-bottom:8px;">' + esc(NAME[key]) + '</div>'
      + '<label class="ccg-sub" for="ccgSt">Your call</label><select id="ccgSt" style="width:100%;margin:3px 0 8px;"><option value="yes">Yes</option><option value="partly">Partly</option><option value="missed">Missed</option><option value="na">n/a</option><option value="">Back to the coach\'s</option></select>'
      + '<input id="ccgNote" placeholder="Why, in a few words (the coach learns from it)" style="width:100%;box-sizing:border-box;margin-bottom:8px;">'
      + '<div style="display:flex;gap:7px;"><button class="ccg-btn go" id="ccgGo">Save</button><button class="ccg-btn" onclick="ccPopClose()">Cancel</button></div><div class="ccg-sub" id="ccgM"></div>');
    document.getElementById('ccgGo').onclick = async () => {
      const go = document.getElementById('ccgGo'); go.disabled = true;
      try{
        const { error } = await db().rpc('call_grade_owner_set', { p_message_id:mid, p_key:key, p_status:document.getElementById('ccgSt').value, p_note:document.getElementById('ccgNote').value || null });
        if(error) throw new Error(error.message);
        root.ccPopClose(); refreshAll(); if(typeof root.ccToast === 'function') root.ccToast('Saved. The coach uses your change on the next calls.');
      }catch(e){ go.disabled = false; document.getElementById('ccgM').textContent = 'Not saved: ' + (e && e.message || e); }
    };
  }
  async function star(mid, onOff, btn){
    if(!owner()) return; if(btn) btn.disabled = true;
    try{ const { error } = await db().rpc('call_grade_star', { p_message_id:mid, p_star:!!onOff }); if(error) throw new Error(error.message); refreshAll(); }
    catch(e){ if(btn) btn.disabled = false; alert('Not saved: ' + (e && e.message || e)); }
  }
  function refreshAll(){ Object.keys(BY_LEAD).forEach(k => { BY_LEAD[k].at = 0; }); WEEK = null; Object.keys(BY_LEAD).forEach(k => load(k)); if(document.getElementById('ccgModal')) open(); }

  /* ── the coaching page: owners see everyone side by side; a coordinator sees her own ── */
  function headerHtml(){
    if(owner() && !on()) return '<button class="ltu-tab" onclick="CallGrade.preview(true)">Preview call coaching (only you)</button>';
    if(!on()) return '';
    return '<button class="ltu-tab" onclick="CallGrade.open()">' + (owner() ? 'Call coaching' : 'My call checks') + '</button>';
  }
  async function loadWeek(){
    const since = new Date(Date.now() - RANGE * 864e5).toISOString();
    const { data, error } = await db().from('call_grades').select('*').eq('status', 'graded').gte('msg_at', since).order('msg_at', { ascending:false }).limit(1000);
    WEEK = { range:RANGE, rows:error ? [] : (data || []), error:error ? error.message : '' };
  }
  function rates(rows){ return CHECKS.map(c => { let n = 0, yes = 0; rows.forEach(g => { const s = eff(g, c[0]); if(!s || s === 'na') return; n++; if(s === 'yes') yes++; }); return { key:c[0], name:c[1], n, yes }; }); }
  function focus(rows){ const r = rates(rows).filter(x => x.n >= 2 && x.yes < x.n).sort((a, b) => a.yes / a.n - b.yes / b.n); return r[0] || null; }
  function personCard(name, rows){
    const ts = rows.map(g => Number(g.talk_share)).filter(x => Number.isFinite(x) && x > 0), booked = rows.filter(g => g.next_step === 'visit_booked').length, f = focus(rows);
    return '<div class="ccg-card" style="margin:0;"><div style="display:flex;justify-content:space-between;"><b style="font-size:18px;color:#0D365F;">' + esc(name) + '</b><span class="ccg-sub">' + rows.length + ' call' + (rows.length === 1 ? '' : 's') + '</span></div>'
      + '<div class="ccg-stat"><div><b>' + booked + '</b><span>home visits booked</span></div><div><b>' + (ts.length ? Math.round(ts.reduce((s, x) => s + x, 0) / ts.length * 100) + '%' : 'n/a') + '</b><span>of the talking was ' + esc(name) + '</span></div></div>'
      + (f ? '<div class="ccg-try" style="padding:8px 12px;"><b>Focus next week:</b> ' + esc(f.name) + ' (a yes on ' + f.yes + ' of ' + f.n + ')</div>'
        : rates(rows).some(x => x.n >= 2) ? '<div class="ccg-good" style="padding:8px 12px;">Every check came up yes.</div>' : '<div class="ccg-sub">A focus shows once a check has come up on two calls.</div>') + '</div>';
  }
  function pageHtml(){
    const rows = WEEK.rows, people = {};
    rows.forEach(g => { const n = g.staff_name || 'Someone'; (people[n] = people[n] || []).push(g); });
    const names = Object.keys(people).sort();
    const stalls = {}; rows.forEach(g => { if(g.stall && g.stall.key) stalls[g.stall.key] = (stalls[g.stall.key] || 0) + 1; });
    const cal = rows.filter(g => g.owner_at).length, starred = rows.find(g => g.starred), s = S();
    const bar = (yes, n) => { const p = n ? Math.round(yes / n * 100) : 0; return '<div style="display:flex;align-items:center;gap:8px;"><div style="flex:1;height:10px;background:#EEF1F4;border-radius:999px;overflow:hidden;"><div style="height:10px;width:' + p + '%;background:' + (p >= 66 ? '#1F7A8C' : '#F0A63A') + ';"></div></div><span class="ccg-sub" style="width:56px;">' + (n ? yes + ' of ' + n : 'n/a') + '</span></div>'; };
    const ownerBits = owner() ? '<div class="ccg-grid" style="margin-top:12px;">'
      + '<div class="ccg-card" style="margin:0;"><b style="color:#0D365F;">Where calls stall</b>' + (Object.keys(stalls).length ? Object.keys(stalls).sort((a, b) => stalls[b] - stalls[a]).map(k => '<div style="display:flex;justify-content:space-between;font-size:14px;margin-top:6px;"><span>' + esc(STALLS[k] || k) + '</span><b>' + stalls[k] + '</b></div>').join('') : '<div class="ccg-sub" style="margin-top:6px;">Nothing yet.</div>') + '<div class="ccg-sub" style="margin-top:8px;">Useful for your ads and website too.</div></div>'
      + '<div class="ccg-card" style="margin:0;"><b style="color:#0D365F;">Teach the coach your standard</b><div style="font-size:14px;margin-top:6px;line-height:1.5;">Open any call and press <b>change</b> on a check you see differently. The coach uses your changes on every call after.</div><div class="ccg-sub" style="margin-top:6px;">' + cal + ' of 5 calls reviewed' + (cal >= 5 ? '. Thank you.' : '') + '</div></div>'
      + '<div class="ccg-card" style="margin:0;"><b style="color:#0D365F;">Call of the Week</b><div style="font-size:14px;margin-top:6px;line-height:1.5;">' + (starred ? esc(starred.staff_name || '') + ', ' + esc(when(starred.msg_at)) + '. <button class="linklike" onclick="CallGrade.openLead(\'' + esc(starred.lead_id) + '\')">Open it</button>' : 'Star a call on its lead page to save it for training.') + '</div></div>'
      + '</div><div class="ccg-card"><b style="color:#0D365F;">Switches</b>'
      + [['call_grade_trial', 'Grade calls, only you see them', 'Try it first: calls from the last two weeks get their checks, and only you see them.'],
         ['call_grade_live', 'Show each coordinator her own checks', 'On each lead page and on My call checks. They never see each other\'s.'],
         ['call_coach_email_live', 'Friday coaching email', 'Each coordinator gets her week at her email time on Fridays.']]
        .map(w => '<label style="display:flex;justify-content:flex-start;gap:10px;align-items:flex-start;font-size:13.5px;margin-top:10px;text-align:left;width:auto;"><input type="checkbox" style="flex:0 0 auto;width:18px;height:18px;margin:2px 0 0;"' + (s[w[0]] === true ? ' checked' : '') + ' onchange="CallGrade.toggle(\'' + w[0] + '\', this)"><span style="flex:1 1 auto;text-align:left;"><b>' + esc(w[1]) + '</b><br><span class="ccg-sub">' + esc(w[2]) + '</span></span></label>').join('') + '</div>' : '';
    return '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;"><div><div class="ccg-sub">' + (owner() ? 'Only you see this page' : 'Your own calls') + '</div><h2 style="margin:2px 0 0;color:#0D365F;">' + (owner() ? 'Call coaching' : 'My call checks') + '</h2></div>'
      + '<div style="display:flex;gap:6px;"><button class="ccg-btn' + (RANGE === 7 ? ' go' : '') + '" onclick="CallGrade.range(7)">This week</button><button class="ccg-btn' + (RANGE === 28 ? ' go' : '') + '" onclick="CallGrade.range(28)">Last 4 weeks</button><button class="ccg-btn" onclick="CallGrade.close()">Close</button></div></div>'
      + (WEEK.error ? '<div class="ccg-try" style="margin-top:12px;">Could not load the calls: ' + esc(WEEK.error) + '</div>' : '')
      + (!rows.length ? '<div class="ccg-card">No graded calls yet in this time.</div>'
        : '<div class="ccg-grid" style="margin-top:12px;">' + names.map(n => personCard(n, people[n])).join('') + '</div>'
          + '<div class="ccg-card"><b style="color:#0D365F;">The eight checks' + (names.length > 1 ? ', side by side' : '') + '</b><table class="ccg-tbl" style="margin-top:6px;"><tr><th>Check</th>' + names.map(n => '<th>' + esc(n) + '</th>').join('') + '</tr>'
          + CHECKS.map((c, i) => '<tr><td style="font-weight:600;color:#0D365F;">' + (i + 1) + ' · ' + esc(c[1]) + '</td>' + names.map(n => { const r = rates(people[n])[i]; return '<td>' + bar(r.yes, r.n) + '</td>'; }).join('') + '</tr>').join('') + '</table></div>'
          + '<div class="ccg-card"><b style="color:#0D365F;">The calls</b>' + rows.slice(0, 40).map(g => { const sc = score(g); return '<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;border-top:1px solid #efede6;padding:8px 0;font-size:13.5px;"><span>' + esc(g.staff_name || '') + ' · ' + esc(when(g.msg_at)) + '</span><span><span class="ccg-score">' + esc(sc.words) + '</span> <button class="linklike" onclick="CallGrade.openLead(\'' + esc(g.lead_id) + '\')">Open</button></span></div>'; }).join('') + '</div>')
      + ownerBits;
  }
  async function open(){
    if(!db()) return; style();
    let bg = document.getElementById('ccgModal');
    if(!bg){ bg = document.createElement('div'); bg.id = 'ccgModal'; bg.className = 'ccg-bg'; bg.addEventListener('click', e => { if(e.target === bg) close(); }); document.body.appendChild(bg); }
    bg.innerHTML = '<div class="ccg-dlg" role="dialog" aria-modal="true">Loading the calls…</div>'; await loadWeek();
    bg.innerHTML = '<div class="ccg-dlg" role="dialog" aria-modal="true" aria-label="Call coaching">' + pageHtml() + '</div>';
  }
  function close(){ const m = document.getElementById('ccgModal'); if(m) m.remove(); }
  function range(d){ RANGE = d === 28 ? 28 : 7; WEEK = null; open(); }
  function openLead(id){ close(); if(typeof root.openLeadProfile === 'function') root.openLeadProfile(id, 'summary'); }
  async function toggle(key, box){
    if(!owner() || typeof root.tkMerge !== 'function') return;
    const v = !!box.checked;
    const out = await root.tkMerge(m => { m[key] = v; if(v && (key === 'call_grade_live' || key === 'call_grade_trial') && !m.call_grade_since) m.call_grade_since = new Date(Date.now() - 14 * 864e5).toISOString(); if(v && !m[key + '_since']) m[key + '_since'] = new Date().toISOString(); return [key + (v ? ' ON' : ' OFF')]; }, 'call coaching');
    if(out && out.error){ box.checked = !v; alert('Not saved: ' + (out.error.message || out.error)); }
  }
  function setPreview(onOff){ try{ if(onOff) root.localStorage.setItem(PREVIEW, '1'); else root.localStorage.removeItem(PREVIEW); }catch(e){} try{ if(typeof root.lwRender === 'function') root.lwRender(); }catch(e){} try{ if(root.LTU) root.LTU.mount(); }catch(e){} }

  root.CallGrade = { on, liveOn, leadHtml, headerHtml, open, close, range, openLead, change, star, toggle, preview:setPreview, _score:score, _eff:eff, _callHtml:callHtml, _cache:BY_LEAD };
})(typeof window !== 'undefined' ? window : globalThis);
