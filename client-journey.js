/* =====================================================================================================================
   CLIENT JOURNEY on the profile (Stages 1–3, Samantha approved 2026-10-06). Reads and changes the ONE journey through
   the client-journey function; decides nothing on its own beyond what journey-rules.js (the same file the server runs)
   says. What she asked for on screen:
     · the top of every profile: stage, payer, target start, who owns it, the progress rail
     · NEXT REQUIRED STEP: what, owner, status, how to do it, how we'll know, who did it and when. Then "Coming next".
     · "Great. Here's the next thing." after each step
     · the whole journey (Start of Care tab) only when someone wants it: grouped by stage, each step with its evidence and
       history, so the journey is the audit trail
     · Waiting always needs a check-back date; Blocked says why and who unblocks it; only an owner can allow an exception
   Links: #p/<ref>/<tab>/<step>, where ref is A<AxisCare number>, L<inquiry number> or J<journey id>. Ids only, never names.
   ONE PATH, STAGE 1 (Samantha 2026-10-15: "the leads to client and planning the caregiver and schedule and everything is
   still so disjointed"; the Path card mockup approved; "Start the journey as soon as a real lead is saved (not spam, test
   or CDS)"): a Path card above everything on every tab: the stage words, then four tracks that move side by side (Care,
   Paperwork, Team, Schedule), each saying where it stands or what starts it, each opening its steps. The next step stays
   the card right under it (never said twice). A real lead's journey starts when it is saved (cjAutoOpen) and by the
   server's sweep; while the lead is New its journey writes no My Work card.
   ===================================================================================================================== */
(function(){
  'use strict';
  const R = window.JourneyRules;
  const esc = s => (typeof escapeHtmlComms === 'function' ? escapeHtmlComms(s) : String(s == null ? '' : s));
  const CJ = { key:null, data:null, view:null, sel:null, mode:null, files:{}, form:{}, flash:'', busy:false, focus:null, err:'' };
  const lc = s => String(s || '').trim().toLowerCase();
  const live = () => !!(typeof DATA !== 'undefined' && DATA.ops_settings && DATA.ops_settings.client_journey_live === true);
  const owner = () => { try{ return ccIsOwner(); }catch(e){ return false; } };
  const me = () => { try{ return lc(ccActor().email); }catch(e){ return ''; } };
  const nameOf = e => { const n = CJ.data && CJ.data.names && CJ.data.names[lc(e)]; return n || (e ? String(e).split('@')[0] : ''); };
  const first = e => String(nameOf(e)).split(' ')[0];
  const day = d => d ? new Date(String(d).slice(0, 10) + 'T12:00:00').toLocaleDateString('en-US', { weekday:'short', month:'short', day:'numeric' }) : '';
  const when = t => t ? new Date(t).toLocaleString('en-US', { month:'short', day:'numeric', hour:'numeric', minute:'2-digit' }) : '';
  const todayYmd = () => R.ymd(Date.now());

  async function call(body){
    const { data:{ session } } = await sb.auth.getSession(); if(!session) throw new Error('Sign in first.');
    const r = await fetch(CONFIG.supabase_url + '/functions/v1/client-journey', { method:'POST', headers:{ Authorization:'Bearer ' + session.access_token, apikey:CONFIG.supabase_anon_key, 'Content-Type':'application/json' }, body:JSON.stringify(body) });
    const d = await r.json().catch(() => null); if(!d) throw new Error('The journey service answered ' + r.status);
    if(d.error && !d.outcome) throw new Error(d.error);
    return d;
  }
  function compute(){
    const d = CJ.data; if(!d || !d.journey){ CJ.view = null; return; }
    CJ.view = R.compute(d.defs, d.journey, d.steps, Object.assign({}, d.ctx || {}, { today:todayYmd() }));
  }
  const rowOf = k => CJ.view && CJ.view.rows.find(r => r.key === k);
  const evOf = k => ((CJ.data && CJ.data.events) || []).filter(e => e.step_key === k);
  const STATUS = { ready:['Ready', 'cj-s-ready'], waiting:['Waiting', 'cj-s-wait'], blocked:['Blocked', 'cj-s-block'], attention:['Needs attention', 'cj-s-attn'],
    complete:['Complete', 'cj-s-done'], exception:['Owner exception', 'cj-s-exc'], not_needed:['Not needed', 'cj-s-na'], later:['Later', 'cj-s-na'] };
  const chip = st => '<span class="cj-chip ' + (STATUS[st] || STATUS.later)[1] + '">' + (STATUS[st] || STATUS.later)[0] + '</span>';
  const ownerWords = r => r.owner.how === 'owners' ? 'An owner (Samantha or Zachary)' : r.owner.email ? nameOf(r.owner.email) + ' (' + R.ROLE_LABEL[r.def.owner_role] + ')' : (r.def.owner_role === 'hub' ? 'The Hub' : 'Nobody yet (' + R.ROLE_LABEL[r.def.owner_role] + ')');

  /* ── mounting on the profile ── */
  async function mountProfile(p){
    const head = document.getElementById('cjHead'), start = document.getElementById('cjStart');
    if(!head || !start) return;
    const lead = p && p.lead, ax = p && p.ax ? String(p.ax) : '';
    const key = lead ? 'L' + lead.id : ax ? 'A' + ax : null;
    CJ.key = key; CJ.data = null; CJ.view = null; CJ.sel = null; CJ.mode = null; CJ.more = false; CJ.oldOpen = false; CJ.flash = ''; CJ.err = '';
    head.innerHTML = ''; start.innerHTML = ''; showOld(true); drawPath();
    try{ if(typeof lwRender === 'function') lwRender(); }catch(e){}   /* before the yes, the lead workspace is the Overview */
    if(!key) return;
    const testLead = !!(lead && lead.is_test);
    if(!live() && !(owner() && testLead)) return;   /* switched off: only an owner, only on a TEST client */
    head.innerHTML = '<div class="cj-loading field-note">Reading this person\'s journey…</div>';
    let d; try{ d = await call(lead ? { action:'get', lead_id:lead.id } : { action:'get', axiscare_client_id:ax }); }catch(e){ head.innerHTML = '<div class="cj-err">Couldn\'t read the journey: ' + esc(e.message) + '</div>'; return; }
    if(CJ.key !== key) return;
    CJ.data = d; compute(); drawPath();
    if(!d.journey){ head.innerHTML = startHtml(lead, ax, testLead); wireStart(lead, ax, testLead);
      /* live: the journey is the only way to start; the older checklist shows only for someone who already has one */
      /* CRM plan step A6 (2026-10-15): the old Start of Care checklist is retired; nobody new gets one, so its whole card steps aside */
      if(live() && !(lead && lead.soc)) ['lp_soc_body', 'lp_soc_card'].forEach(id => { const el = document.getElementById(id); if(el) el.style.display = 'none'; });
      return; }
    if(CJ.focus){ const f = CJ.focus; CJ.focus = null; if(rowOf(f)) CJ.sel = f; }
    render();
  }
  /* while a journey speaks for this person, the older checklists, the older stage path and the older stage chip step
     aside, so two progress systems never show at once */
  function showOld(on){
    ['lp_soc_body', 'lp_soc_card', 'cp_launch', 'cpcPath'].concat(on || !CJ.oldOpen ? ['lp_head_card', 'lp_ai_card'] : []).forEach(id => { const el = document.getElementById(id); if(el) el.style.display = on ? '' : 'none'; });
    const chips = document.getElementById('cpChips'), st = chips && chips.querySelector('.tag-chip[title]');
    if(st) st.style.display = on ? '' : 'none';
  }
  function startHtml(lead, ax, testLead){
    const pay = lead ? String(lead.funding_source || '') : '';
    if(/cds/i.test(pay)) return '<div class="cj-card"><b>CDS</b> is its own program, so it doesn\'t use the client journey.</div>';
    return '<div class="cj-card cj-start"><div><b>No journey yet.</b> Start one and the Hub walks you through every step from here to an active client.' + (testLead ? ' <span class="cj-chip cj-s-exc">TEST client</span>' : '') + '</div>'
      + '<button class="primary" id="cjStartBtn">Start ' + (testLead ? 'a TEST journey' : 'the journey') + '</button></div>';
  }
  function wireStart(lead, ax, testLead){
    const b = document.getElementById('cjStartBtn'); if(!b) return;
    b.onclick = async () => { b.disabled = true; b.textContent = 'Starting…';
      const axName = !lead && typeof CP !== 'undefined' ? String((CP.r && (CP.r.client_name || CP.r.display_name)) || ((document.getElementById('cpTitle') || {}).textContent) || '').trim() : '';
      try{ const d = await call(Object.assign({ action:'open', is_test:testLead }, lead ? { lead_id:lead.id } : { axiscare_client_id:ax, client_name:axName || undefined }));
        if(d.error){ throw new Error(d.error); } CJ.flash = 'Journey started.'; listRefresh(); await reload(); }
      catch(e){ b.disabled = false; b.textContent = 'Start the journey'; ccToast('Couldn\'t start it: ' + e.message); } };
  }
  async function reload(){
    const j = CJ.data && CJ.data.journey;
    const d = await call(j ? { action:'get', journey_id:j.journey_id } : (CP.lead ? { action:'get', lead_id:CP.lead.id } : { action:'get', axiscare_client_id:CP.ax }));
    CJ.data = d; compute(); render();
  }

  /* ── ONE PATH (stage 1): the stage words and the four tracks ── */
  const PATH_WORDS = ['new', 'talking', 'assessment', 'ready', 'care'];
  const TRACKS = [
    { k:'care', label:'Care', has:r => r.def.stage === 'assessment' || ['med.careplan', 'ax.tasks'].indexOf(r.key) > -1 },
    { k:'paper', label:'Paperwork', has:r => ['intake', 'prechecks', 'signed', 'axiscare', 'billing'].indexOf(r.def.stage) > -1 && ['med.careplan', 'ax.tasks'].indexOf(r.key) < 0 },
    { k:'team', label:'Team', has:r => r.def.stage === 'team' },
    { k:'sched', label:'Schedule', has:r => ['schedule', 'ready', 'firstweek', 'active'].indexOf(r.def.stage) > -1 },
  ];
  const MOVING = ['ready', 'waiting', 'blocked', 'attention', 'exception'];
  const STATUS_WORD = { ready:'ready now', waiting:'waiting', blocked:'blocked', attention:'needs attention', exception:'owner exception' };
  /** one track: its steps on this journey, where it stands, and the step to open */
  function trackOf(t){
    const rows = ((CJ.view && CJ.view.rows) || []).filter(r => r.def && r.status !== 'not_needed' && t.has(r));
    if(!rows.length) return { rows, state:'none', line:'Nothing needed', key:null };
    const done = rows.filter(r => R.DONE.indexOf(r.status) > -1).length;
    if(done === rows.length) return { rows, done, state:'done', line:'Done', key:rows[rows.length - 1].key };
    const cur = rows.find(r => MOVING.indexOf(r.status) > -1);
    if(cur) return { rows, done, state:cur.status, line:cur.def.title, sub:STATUS_WORD[cur.status] || '', key:cur.key };
    const nx = rows.find(r => R.DONE.indexOf(r.status) < 0);
    return { rows, done, state:'later', line:'Starts with: ' + nx.def.title, key:nx.key };
  }
  /** what the lead already says that belongs on a track (asked, not promised) */
  function trackExtra(k, l){
    if(!l) return '';
    const LR = window.LeadRules;
    if(k === 'care' && l.care_plan_draft) return 'Care plan draft from the call' + ((l.care_plan_draft.from_calls || []).length > 1 ? 's' : '');
    if(k === 'team'){ const w = [l.schedule_days && l.schedule_days.length ? l.schedule_days.join(', ') : '', l.times_needed || '', l.number_of_hours ? l.number_of_hours + ' hrs/wk' : ''].filter(Boolean).join(' · '); return w ? 'Asked for: ' + w : ''; }
    if(k === 'sched'){ try{ const w = LR && LR.desiredStartWords ? LR.desiredStartWords(l, todayYmd()) : ''; return w ? 'Wants to start: ' + w : ''; }catch(e){ return ''; } }
    return '';
  }
  const TONE = { done:['#E6F4EC', '#1E7B45'], ready:['#E7EEFC', '#1E4FB8'], waiting:['#FFF4E1', '#9A6412'], blocked:['#FDECEA', '#B42318'], attention:['#FDECEA', '#B42318'], exception:['#F1EBFB', '#6B3FB0'], later:['#F6F7F9', '#5B6B80'], none:['#F6F7F9', '#5B6B80'] };
  function pathHtml(){
    const l = (typeof CP !== 'undefined' && CP.lead) || null;
    let st = null;
    const j0 = CJ.data && CJ.data.journey;
    if(j0 && CJ.view){
      /* the journey on screen decides (the same words as the stage chip); a lead nobody has talked to yet is still New */
      const jst = CJ.view.stage || j0.stage;
      st = j0.status === 'active' ? { k:'care', d:'' } : j0.status === 'closed' ? { k:'past', d:/^Care ended/.test(j0.closed_reason || '') ? 'ended care' : 'did not start' }
        : (jst === 'intake' || jst === 'prechecks') ? (l && String(l.status || 'New') === 'New' ? { k:'new', d:'' } : { k:'talking', d:jst === 'intake' ? 'intake' : 'pre-checks' })
        : jst === 'assessment' ? { k:'assessment', d:'' } : { k:'ready', d:PRE_TEAM.indexOf(jst) > -1 ? 'before staffing' : 'first shift' };
    }
    else { try{ st = l ? ccLeadStage(l) : ccClientStage({ ax:(typeof CP !== 'undefined' && CP.ax) || null, r:(typeof CP !== 'undefined' && CP.r) || null }); }catch(e){} }
    if(!st) return '';
    const at = PATH_WORDS.indexOf(st.k), META = (typeof CC_STAGE_META !== 'undefined' && CC_STAGE_META) || {};
    let h = '<div class="cj-path"><div class="cj-path-bar">' + PATH_WORDS.map((w, i) => {
      const cls = st.k === 'past' ? 'past' : i < at ? 'done' : i === at ? 'now' : 'later';
      return '<span class="cj-path-w cj-path-' + cls + '">' + esc((META[w] || [w])[0]) + (i === at && st.d ? '<small> · ' + esc(st.d) + '</small>' : '') + '</span>';
    }).join('') + '</div>';
    if(st.k === 'past') h += '<div class="field-note" style="margin-top:4px;">Past' + (st.d ? ': ' + esc(st.d) : '') + '.</div>';
    if(CJ.view && CJ.data && CJ.data.journey && CJ.data.journey.status !== 'closed'){
      h += '<div class="cj-path-tracks">' + TRACKS.map(t => {
        const x = trackOf(t), tone = TONE[x.state] || TONE.later, extra = trackExtra(t.k, l);
        return '<button type="button" class="cj-path-t" style="border-top:3px solid ' + tone[1] + ';" ' + (x.key ? 'onclick="cjPathOpen(\'' + esc(x.key) + '\')"' : 'disabled') + '>'
          + '<span class="cj-path-tl">' + esc(t.label) + (x.rows.length && x.state !== 'done' ? '<small> ' + (x.done || 0) + ' of ' + x.rows.length + '</small>' : '') + '</span>'
          + '<span class="cj-path-tx" style="color:' + tone[1] + ';">' + esc(x.line) + (x.sub ? ' <small>(' + esc(x.sub) + ')</small>' : '') + '</span>'
          + (extra ? '<span class="cj-path-te">' + esc(extra) + '</span>' : '') + '</button>';
      }).join('') + '</div>';
    }
    return h + '</div>';
  }
  function drawPath(){ const box = document.getElementById('cpPath'); if(box) box.innerHTML = CJ.key && !(CJ.data && CJ.data.journey && R.catalogOf(CJ.data.journey) === 'nine') ? pathHtml() : ''; }
  function pathOpen(key){ if(typeof cpShowTab === 'function') cpShowTab('start'); pick(key, true); }
  /** a real lead was just saved: its journey starts now (not spam, test or CDS; the server checks again) */
  async function autoOpen(lead){
    try{
      if(!lead || !live() || lead.is_test || (lead.spam && lead.spam.at) || /cds/i.test(String(lead.funding_source || '')) || lead.status === 'Lost' || lead.archived) return null;
      const d = await call({ action:'open', lead_id:lead.id });
      if(d && d.outcome === 'created'){ listRefresh(); if(CJ.key === 'L' + lead.id) await reload(); }
      return d;
    }catch(e){ return null; }   /* the sweep starts it within ten minutes if this did not */
  }

  /* ── the top of the profile ── */
  function render(){
    const head = document.getElementById('cjHead'), start = document.getElementById('cjStart');
    if(!head || !CJ.view) return;
    if(R.catalogOf(CJ.data.journey) === 'nine') return renderNine(head, start);
    showOld(false); drawPath();
    const d = CJ.data, j = d.journey, v = CJ.view;
    const payer = j.payer ? R.PAYERS[j.payer] + (j.payer === 'other' && j.payer_other ? ': ' + j.payer_other : '') : 'Payer not known yet';
    /* SIMPLE TOP (Samantha 2026-10-06, "it's so busy and not clear"): one line about the client, one progress bar, one
       next step that says exactly what's missing, and one "Can't do this yet" for everything else. The ten stages, the
       other ready steps and what comes next all live in "See every step". */
    const steps = v.rows.filter(r => r.status !== 'not_needed'), doneN = steps.filter(r => R.DONE.indexOf(r.status) > -1).length;
    const pct = steps.length ? Math.round(doneN / steps.length * 100) : 0;
    const nowI = v.rail.findIndex(x => x.state === 'now' || x.state === 'stopped'), then = nowI > -1 && v.rail[nowI + 1] ? v.rail[nowI + 1].label : '';
    const l = (typeof CP !== 'undefined' && CP.lead) || null;
    let h = '<div class="cj-head">' + contactHtml(l)
      + '<div class="cj-meta">' + (j.is_test ? '<span class="cj-chip cj-s-exc">TEST</span> ' : '') + esc(payer)
      + ' · <button class="linklike" onclick="cjAssignCc(this)" title="Give this client to another Care Coordinator">' + esc(j.assigned_cc ? first(j.assigned_cc) : 'Nobody') + '</button> is ' + (j.assigned_cc ? 'their' : 'the') + ' Care Coordinator'
      + ' · Start <button class="linklike cj-start-date" onclick="cjEditStart(this)" title="Kept on the Start Contract: change it there">' + (j.target_start ? esc(day(j.target_start)) : 'not set') + '</button></div>'
      + (j.status === 'active' || document.getElementById('cpPath') ? '' : '<div class="cj-prog"><div class="cj-bar"><i style="width:' + Math.max(pct, 3) + '%"' + (v.stop ? ' class="cj-bar-stop"' : '') + '></i></div>'
        + '<span class="cj-prog-t">' + (v.stop ? '<b class="cj-red">Stopped</b> at ' + esc(v.stageLabel) : esc(v.stageLabel) + (then ? ' · then ' + esc(then) : '')) + '</span></div>');
    if(v.stop && !CJ.sel) h += '<div class="cj-flash cj-flash-stop">Stopped at "' + esc(v.stop.def.title) + '": ' + esc(v.stop.why) + '</div>';
    else if(CJ.flash) h += '<div class="cj-flash">' + esc(CJ.flash) + '</div>';
    const sel = CJ.sel && rowOf(CJ.sel), r = sel || v.next;
    const one = !sel && j.status !== 'active' ? oneFor(l, v) : null;
    if(one && one.due && (one.source === 'family' || (one.source === 'lead' && (!v.next || one.text !== v.next.def.title))))
      h += '<div class="cj-first"><div class="cj-k">First</div><div class="cj-t">' + esc(one.text) + '</div>' + (one.sub ? '<div class="field-note">' + esc(one.sub) + '</div>' : '') + '<div class="field-note">Then the journey step below.</div></div>';
    if(j.status === 'active') h += '<div class="cj-next cj-done-all"><div class="cj-k">Start of care complete</div><div class="cj-t">' + esc(cpName()) + ' is an active client.</div><div class="field-note">Every step stays under "See every step" as the record of how they started.</div></div>';
    else if(r) h += stepCard(r, !sel || sel === v.next, true);
    else h += '<div class="cj-next"><div class="cj-t">Nothing is up right now.</div></div>';
    h += '<div id="cjFacts" class="cj-facts"></div>';
    const more = j.status !== 'active' ? v.alsoReady.filter(x => x !== r).length : 0;
    /* Stage 3 (2026-10-06): the yes is a step on this journey. One green button while the family has not said yes; after
       it, the line says who marked it and offers Undo (24 hours for the office, any time for an owner). */
    if(l && j.status !== 'active'){
      const yesRow = rowOf('signed.yes');
      if(l.said_yes_at){ h += '<div class="cj-yes-line">✓ They said yes ' + esc(day(String(l.said_yes_at).slice(0, 10))) + (l.said_yes_by_name ? ' · marked by ' + esc(l.said_yes_by_name) : '') + ' <button class="linklike" onclick="cjUndoYes(\'' + esc(l.id) + '\', this)">Undo</button></div>';
        /* item 5 (2026-10-07): the handoff: what carried forward, and what goes out now as drafts (lead-workspace.js) */
        try{ if(window.LeadWorkspace && LeadWorkspace.handoffHtml) h += LeadWorkspace.handoffHtml(l); }catch(e){} }
      else if(yesRow && R.DONE.indexOf(yesRow.status) < 0) h += '<div class="cj-yes-line"><button class="cj-yes-btn" onclick="cjSaidYes(\'' + esc(l.id) + '\', this)">They said yes</button><span class="field-note">The family chose Caring Companions. Moves them into Getting ready and lands you on the next step. Undo is right there if it was a slip.</span></div>';
    }
    h += '<div class="cj-every"><button class="linklike" onclick="cpShowTab(\'start\');window.scrollTo(0,0)">See every step' + (more ? ' (' + more + ' more ready now)' : '') + '</button>'
      + (l ? '<button class="linklike" onclick="openLeadModal(lpLead.id)">Edit intake form</button><button class="linklike" onclick="lpPrintFacesheet()">Print facesheet</button>'
        + '<button class="linklike" onclick="openActivityModal(lpLead.id)">Schedule activity</button><button class="linklike" onclick="cjOld(\'lp_ai_card\')">AI summary</button>'
        + '<button class="linklike" onclick="cjOld(\'lp_head_card\')">Tags</button><button class="linklike" onclick="lpArchiveLead()">Archive</button>'
        + '<button class="linklike cj-quiet" onclick="cjOld(\'lp_head_card\')">' + (CJ.oldOpen ? 'Hide the rest' : 'More…') + '</button>' : '')
      /* SLICE 8: the read-only client audit PDF (owners and the Audit export list; the server refuses anyone else) */
      + (window.ClientAudit ? '<button class="linklike" onclick="ClientAudit.exportClient(\'' + esc(String((typeof CP !== 'undefined' && CP.ax) || (l && l.axiscare_client_id) || '')) + '\',\'' + esc(String(l ? l.id : '')) + '\')">Client audit (PDF)</button>' : '') + '</div>';
    h += '</div>';
    head.innerHTML = h;
    wireForm(head);
    if(start) start.innerHTML = fullHtml();
    if(start) wireForm(start);
    autoCheck(r);
    try{ if(typeof cpRenderCommand === 'function') cpRenderCommand(); }catch(e){}
    try{ if(typeof lwRender === 'function') lwRender(); }catch(e){}
  }
  /* ── STAGE B (2026-10-17): THE NINE-STEP START OF CARE CARD. One step bar, one next action, who owns it, what's blocking,
     the three dates kept apart, first-week coverage, earlier steps folded away. Samantha: "One client. One Start of Care
     journey. One current action. One responsible Care Coordinator." ── */
  const N9 = { sel:null, confirm:null, out:null };
  function n9css(){
    if(document.getElementById('cj9css')) return;
    const st = document.createElement('style'); st.id = 'cj9css';
    st.textContent = '.n9{border:1px solid var(--border,#E2E8F0);border-radius:12px;padding:16px;display:grid;gap:12px;background:#fff}'
      + '.n9-top{display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px 12px;align-items:baseline}.n9-top h3{margin:0;font-size:17px;color:var(--navy,#0E3860)}'
      + '.n9-dates{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:12.5px;color:#55677a}.n9-dates b{color:#16283a;font-weight:600}'
      + '.n9-rail{display:grid;grid-template-columns:repeat(9,minmax(0,1fr));gap:4px}.n9-rail button{appearance:none;border:0;background:none;padding:0;cursor:pointer;display:grid;gap:4px;justify-items:center;font:inherit;color:#55677a}'
      + '.n9-rail i{display:block;width:100%;height:8px;border-radius:4px;background:#E2E8F0}.n9-rail .d i{background:#1F7A8C}.n9-rail .n i{background:#F0A63A}.n9-rail .x i{background:repeating-linear-gradient(45deg,#E2E8F0 0 4px,transparent 4px 8px);outline:1px solid #E2E8F0}'
      + '.n9-rail small{font-size:11px;line-height:1.15;text-align:center}.n9-rail .n small{color:#16283a;font-weight:700}.n9-rail .s{outline:2px solid #1F7A8C;outline-offset:3px;border-radius:4px}'
      + '@media(max-width:640px){.n9-rail small{display:none}}'
      + '.n9-facts{display:flex;flex-wrap:wrap;gap:8px 20px;font-size:13px}.n9-facts div{display:grid}.n9-facts span{font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#8a978f}.n9-facts b{font-weight:600;color:#16283a}.n9-facts b.r{color:#B42318}'
      + '.n9-next{border:2px solid #1F7A8C;border-radius:12px;padding:14px;display:grid;gap:10px}.n9-next .k{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#1F7A8C;font-weight:700}.n9-next h4{margin:0;font-size:18px;color:var(--navy,#0E3860)}'
      + '.n9-ck{list-style:none;margin:0;padding:0;display:grid;gap:8px}.n9-ck li{display:grid;grid-template-columns:22px 1fr auto;gap:8px;align-items:start;font-size:14px}'
      + '.n9-ck .b{width:18px;height:18px;border-radius:5px;border:2px solid #CBD5E1;margin-top:2px;display:grid;place-items:center;font-size:12px;color:#fff}.n9-ck .b.y{background:#1F7A8C;border-color:#1F7A8C}.n9-ck .b.a{background:#1E7B45;border-color:#1E7B45}'
      + '.n9-ck .src{font-size:12px;color:#8a978f}.n9-ck input[type=text]{width:100%;max-width:340px}.n9-ck .dt{font-size:12px;color:#55677a;display:block}'
      + '.n9-outs{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px}.n9-outs button{text-align:left;border:1px solid #E2E8F0;border-radius:10px;padding:10px;background:#fff;cursor:pointer;display:grid;gap:2px;font:inherit;color:#55677a}.n9-outs button b{color:var(--navy,#0E3860)}'
      + '.n9-cov{border:1px solid #F5D9A8;background:#FFF8EC;border-radius:10px;padding:10px 12px;font-size:13px}.n9-cov.ok{border-color:#CFE8D9;background:#F1FAF4}'
      + '.n9-chip{display:inline-block;font-size:11.5px;font-weight:700;border-radius:999px;padding:1px 9px;margin-left:6px}.n9-chip.p{background:#FFF4E1;color:#9A6412}.n9-chip.g{background:#E6F4EC;color:#1E7B45}'
      + '.n9 details summary{cursor:pointer;color:#1F7A8C;font-weight:600;font-size:13px}.n9 details ul{margin:6px 0 0;padding-left:18px;display:grid;gap:4px;font-size:13px;color:#55677a}';
    document.head.appendChild(st);
  }
  const N9_SHORT = { 'soc.lead':'Lead', 'soc.assess':'Assess', 'soc.outcome':'Outcome', 'soc.setup':'AxisCare', 'soc.confirm':'Confirm team', 'soc.axis':'AxisCare schedule', 'soc.start':'Confirm start', 'soc.first':'First shift', 'soc.follow':'Follow-up' };
  function n9Dates(){
    const d = CJ.data, j = d.journey, by = k => (d.steps || []).find(x => x.step_key === k) || {};
    const l = (typeof CP !== 'undefined' && CP.lead) || null;
    let prop = j.target_start ? day(j.target_start) : '';
    if(!prop && l){ try{ prop = window.LeadRules && LeadRules.desiredStartWords ? LeadRules.desiredStartWords(l, todayYmd()) : ''; }catch(e){} }
    const ax = (by('soc.axis').evidence || {}).auto, axF = ax && ax.first_assigned && ax.first_assigned.facts;
    const conf = (by('soc.start').answer || {}).first_at || (axF && axF.first_caregiver && axF.first_at ? shiftTime(axF.first_at) + ' with ' + axF.first_caregiver : '');
    const act = (by('soc.first').evidence || {}).actual_first_visit;
    return '<div class="n9-dates"><span>Proposed start <b>' + esc(prop || 'not set') + '</b></span><span>Confirmed first visit <b>' + esc(conf || 'not yet') + '</b></span><span>Actual first visit <b>' + esc(act ? day(act) : 'not yet') + '</b></span></div>';
  }
  function n9Agreement(){
    const d = CJ.data, out = (d.steps || []).find(x => x.step_key === 'soc.outcome');
    const ready = out && out.answer && out.answer.outcome === 'ready', a = d.agreement;
    if(a && a.status === 'countersigned') return '<span class="n9-chip g">Agreement signed</span>';
    if(ready || a) return '<span class="n9-chip p">Agreement Pending' + (a && a.status === 'signed' ? ': office countersign' : '') + '</span>';
    return '';
  }
  function n9Blocking(r){
    if(!r) return 'Nothing';
    if(r.status === 'waiting') return r.why;
    if(r.status === 'blocked') return r.why || 'Blocked';
    if(r.def.proof === 'checks'){ const miss = R.checkState(r.def, r.st, CJ.data.journey).filter(c => !c.ok && !c.optional);
      if(!miss.length) return 'Nothing';
      const a = miss.find(c => c.auto && c.detail); return a ? a.detail : miss.length + ' check' + (miss.length === 1 ? '' : 's') + ' to do'; }
    if(r.def.proof === 'verified') return 'The Hub is watching AxisCare';
    return 'Nothing';
  }
  function n9Coverage(){
    const st = (CJ.data.steps || []).find(x => x.step_key === 'soc.axis'), f = st && st.evidence && st.evidence.auto && st.evidence.auto.first_assigned && st.evidence.auto.first_assigned.facts;
    if(!f || !f.total) return '';
    const cc = CJ.data.journey.assigned_cc;
    if(!f.unassigned) return '<div class="n9-cov ok">First two weeks from ' + esc(day(f.from)) + ': every one of the ' + f.total + ' visits has a caregiver in AxisCare.</div>';
    return '<div class="n9-cov"><b>First two weeks: ' + f.unassigned + ' of ' + f.total + ' visits still have no caregiver.</b> ' + esc((f.open_at || []).map(t => shiftTime(t)).join(', ')) + '. Owner: ' + esc(cc ? first(cc) : 'the Care Coordinator') + ', with Staffing helping. These stay open staffing work; they don\'t hold up the start.</div>';
  }
  function n9Checks(r){
    const done = R.DONE.indexOf(r.status) > -1, up = !done && r.status !== 'later';
    const ans = Object.assign({}, r.st.answer || {}, CJ.form[r.key] || {});
    return '<ul class="n9-ck">' + R.checkState(r.def, r.st, CJ.data.journey, ans).map(c => {
      const ansBy = c.auto ? null : ((r.st.evidence || {}).answered || {})[c.key];
      const src = c.auto ? (c.ok ? 'the Hub checked' : 'the Hub checks this') : ansBy ? first(ansBy.by) + ', ' + when(ansBy.at) : '';
      let body = esc(c.label) + (c.detail ? '<span class="dt">' + esc(c.detail) + '</span>' : '');
      /* the confirmed first visit fills in from AxisCare's first assigned visit, to check rather than retype */
      let pre = c.value || '';
      if(!pre && c.key === 'first_at'){ const ax = ((CJ.data.steps || []).find(x => x.step_key === 'soc.axis') || {}).evidence, f = ax && ax.auto && ax.auto.first_assigned && ax.auto.first_assigned.facts; if(f && f.first_at) pre = shiftTime(f.first_at) + (f.first_caregiver ? ' with ' + f.first_caregiver : ''); }
      if(!c.auto && c.type === 'text') body = esc(c.label) + (up ? '<span class="dt"><input type="text" data-n9t="' + esc(c.key) + '" value="' + esc(pre) + '"> <button class="ghost" data-n9a="savetext" data-k="' + esc(c.key) + '">Save</button></span>' : c.value ? '<span class="dt">' + esc(c.value) + '</span>' : '');
      const box = c.auto ? '<span class="b' + (c.ok ? ' a' : '') + '">' + (c.ok ? '✓' : '') + '</span>'
        : c.type === 'text' ? '<span class="b' + (c.ok ? ' y' : '') + '">' + (c.ok ? '✓' : '') + '</span>'
        : '<input type="checkbox" data-n9c="' + esc(c.key) + '"' + (c.ok ? ' checked' : '') + (up ? '' : ' disabled') + ' style="width:18px;height:18px;margin-top:2px">';
      const hand = c.auto && !c.ok && up ? ' <button class="linklike" data-n9a="hand" data-k="' + esc(c.key) + '">done another way?</button>' : '';
      return '<li>' + box + '<span>' + body + (N9.confirm === r.key + ':' + c.key ? '<span class="dt">How do you know it\'s done? <input type="text" data-n9r="1"> <button class="primary" data-n9a="handgo" data-k="' + esc(c.key) + '">Confirm</button></span>' : '') + '</span><span class="src">' + esc(src) + hand + '</span></li>';
    }).join('') + '</ul>';
  }
  function n9Outcome(r){
    if(R.DONE.indexOf(r.status) > -1 || r.status === 'later') return '';
    const pre = (r.st.answer || {}).outcome, sel = N9.out;
    let h = '<div class="n9-outs">'
      + '<button data-n9a="out" data-v="ready"' + (pre === 'ready' ? ' style="border-color:#1F7A8C;background:#EAF4F6"' : '') + '><b>Ready to Start</b>Set up care and the schedule; the agreement can follow</button>'
      + '<button data-n9a="out" data-v="follow_up"><b>Needs Follow-Up</b>One dated follow-up, nothing goes late</button>'
      + '<button data-n9a="out" data-v="not_ready"><b>Family Not Ready</b>Everything kept, a check-back date</button>'
      + '<button data-n9a="out" data-v="cannot"><b>Cannot Accept</b>Closes with your reason</button></div>';
    if(sel === 'follow_up' || sel === 'not_ready') h += '<div class="cj-mode"><label class="cj-field">' + (sel === 'follow_up' ? 'What are we following up on?' : 'What is the family waiting for?') + '</label><input data-n9o="on"><label class="cj-field">Check back on</label><input type="date" data-n9o="cb" min="' + todayYmd() + '"><div class="cj-actions"><button class="primary" data-n9a="outgo">Save</button></div></div>';
    if(sel === 'cannot') h += '<div class="cj-mode"><label class="cj-field">Why we cannot accept (kept on the record)</label><input data-n9o="why"><div class="cj-actions"><button class="primary" data-n9a="outgo">Close the journey</button></div></div>';
    return h;
  }
  function n9StepBody(r){
    if(r.key === 'soc.outcome') return n9Outcome(r);
    if(r.def.proof === 'checks') return n9Checks(r);
    if(r.def.proof === 'verified') return '<div class="field-note">' + esc(R.DONE.indexOf(r.status) > -1 ? ((r.st.evidence || {}).verified || {}).detail || 'Done' : 'Nothing to tick. The Hub watches AxisCare; a late or missed clock-in comes to you as its usual card.') + '</div>';
    return R.DONE.indexOf(r.status) > -1 ? evidenceHtml(r) : formHtml(r) + '<div class="cj-actions"><button class="primary" data-act="complete">Save' + (r.def.completes_journey ? ' and finish Start of Care' : '') + '</button></div><div class="cj-err" data-err></div>';
  }
  function renderNine(head, start){
    n9css(); showOld(false); drawPath();
    const d = CJ.data, j = d.journey, v = CJ.view, l = (typeof CP !== 'undefined' && CP.lead) || null;
    const nextI = v.next ? R.NINE_STAGES.indexOf(v.next.def.stage) : (j.status === 'active' ? 9 : 0);
    const sel = (N9.sel && rowOf(N9.sel)) || null, r = sel || v.next;
    const payer = j.payer ? R.PAYERS[j.payer] : 'Payer not known yet';
    let h = '<div class="n9">'
      + '<div class="n9-top"><h3>' + (j.status === 'active' ? 'Start of Care complete' : 'Start of Care · step ' + (nextI + 1) + ' of 9' + (v.next ? ': ' + esc(v.next.def.title) : '')) + n9Agreement() + (j.is_test ? ' <span class="cj-chip cj-s-exc">TEST</span>' : '') + '</h3>'
      + '<span class="field-note">' + esc(payer) + ' · <button class="linklike" onclick="cjAssignCc(this)">' + esc(j.assigned_cc ? first(j.assigned_cc) : 'Nobody') + '</button> is the Care Coordinator</span></div>'
      + n9Dates()
      /* progress-paths.js (2026-10-18, fun step 3): the same nine buttons, drawn as stepping stones to the family's house */
      + (window.PATHS ? PATHS.stones(v.rows.map((x, i) => ({ k:x.key, n:i + 1, title:x.def.title, label:N9_SHORT[x.key] || x.def.title,
          cls:(x.status === 'not_needed' ? 'x' : R.DONE.indexOf(x.status) > -1 ? 'd' : (v.next && x.key === v.next.key) ? 'n' : '') + (r && x.key === r.key ? ' s' : '') })), j.status === 'active')
      : '<div class="n9-rail" role="tablist" aria-label="Start of Care steps">' + v.rows.map((x, i) => {
          const c = x.status === 'not_needed' ? 'x' : R.DONE.indexOf(x.status) > -1 ? 'd' : (v.next && x.key === v.next.key) ? 'n' : '';
          return '<button type="button" role="tab" class="' + c + (r && x.key === r.key ? ' s' : '') + '" data-n9a="pick" data-k="' + esc(x.key) + '" aria-label="Step ' + (i + 1) + ': ' + esc(x.def.title) + '"><i></i><small>' + (i + 1) + ' ' + esc(N9_SHORT[x.key] || x.def.title) + '</small></button>'; }).join('') + '</div>');
    if(CJ.flash) h += '<div class="cj-flash">' + esc(CJ.flash) + '</div>';
    if(v.stop) h += '<div class="cj-flash cj-flash-stop">' + esc(v.stop.why) + '</div>';
    if(j.status === 'active' && !sel) h += '<div class="n9-cov ok">' + esc(cpName()) + ' is a current client. Normal check-ins take over from here. Every step stays below as the record.</div>';
    else if(r){
      const due = r.due && R.DONE.indexOf(r.status) < 0 ? day(r.due) + (r.due < todayYmd() ? ' (late)' : '') : '';
      h += '<div class="n9-facts"><div><span>Owner</span><b>' + esc(ownerWords(r)) + '</b></div><div><span>Blocking</span><b' + (n9Blocking(r) !== 'Nothing' && r.status !== 'waiting' ? ' class="r"' : '') + '>' + esc(n9Blocking(r)) + '</b></div>' + (due ? '<div><span>Due</span><b' + (r.due < todayYmd() ? ' class="r"' : '') + '>' + esc(due) + '</b></div>' : '') + '</div>'
        + '<div class="n9-next cj-next" data-step="' + esc(r.key) + '"><div class="k">' + (sel && sel !== v.next ? (R.DONE.indexOf(r.status) > -1 ? 'Done · ' : r.status === 'later' ? 'Coming up · ' : '') + 'Step ' + (R.NINE_STAGES.indexOf(r.def.stage) + 1) + ' <button class="linklike" data-n9a="pick" data-k="">back to the current step</button>' : 'Next action · step ' + (nextI + 1)) + '</div>'
        + '<h4>' + esc(r.def.title) + '</h4>' + (r.status === 'later' ? '<div class="field-note">' + esc(r.why) + '</div>' : '')
        + n9StepBody(r)
        /* 2026-10-29: the Care Assessment step opens the iPad home visit (home-visit.js) */
        + (r.key === 'soc.assess' && R.DONE.indexOf(r.status) < 0 && window.HV ? '<div class="cj-actions">' + stepAction(r) + '</div>' : '')
        + (R.DONE.indexOf(r.status) > -1 && r.def.proof !== 'verified' ? '<div class="cj-actions"><button class="ghost" data-act="reopen-open">Go back to this step…</button></div>' + modeHtml(r) : '')
        + '<div class="cj-err" data-err></div>'
        + (r.def.howto && r.def.howto.length ? '<details class="cj-howto"><summary>Show me how</summary><ol>' + r.def.howto.map(x => '<li>' + esc(x) + '</li>').join('') + '</ol></details>' : '')
        + '</div>';
    }
    h += n9Coverage();
    const doneRows = v.rows.filter(x => R.DONE.indexOf(x.status) > -1);
    if(doneRows.length) h += '<details><summary>Done so far (' + doneRows.length + ' of 9)</summary><ul>' + doneRows.map(x => '<li><b>' + (R.NINE_STAGES.indexOf(x.def.stage) + 1) + ' ' + esc(x.def.title) + '</b> · ' + esc(x.status === 'not_needed' ? 'not needed' : (x.st.completed_by_name || first(x.st.completed_by) || '') + (x.st.completed_at ? ', ' + when(x.st.completed_at) : '')) + ' · <button class="linklike" data-n9a="pick" data-k="' + esc(x.key) + '">see or change</button></li>').join('') + '</ul></details>';
    h += '<div class="cj-every"><button class="linklike" onclick="cjToggleHist()">' + (CJ.hist ? 'Hide the history' : 'History') + '</button></div>' + (CJ.hist ? fullHtml() : '') + '</div>';
    /* the profile's top line and Overview already say the one next action (profile-top.js reads CJ_STATE); the whole card
       lives on the Start of Care tab, the one Start of Care section */
    head.innerHTML = '';
    const box = start || head; box.innerHTML = h;
    wireForm(box); n9Wire(box);
    /* celebrate.js (2026-10-18, fun step 2): a first visit AxisCare reported gets the Care began stamp; its Care Coordinator sees the key turn once */
    try{ const fv = ((d.steps || []).find(x => x.step_key === 'soc.first') || {}).evidence; if(window.CEL && fv && fv.actual_first_visit) CEL.firstVisit(box, j, fv.actual_first_visit, cpName()); }catch(e){}
    try{ if(typeof cpRenderCommand === 'function') cpRenderCommand(); }catch(e){}
    /* progress-paths.js (fun step 3): the first two weeks as a sun for each day, above the sentence that already says it */
    try{ const ax = ((d.steps || []).find(x => x.step_key === 'soc.axis') || {}).evidence, f = ax && ax.auto && ax.auto.first_assigned && ax.auto.first_assigned.facts;
      if(window.PATHS && f && f.total) PATHS.suns(box, j, f); }catch(e){}
  }
  window.cjNinePreview = function(b){ return ninePreview(b); };
  window.cjToggleHist = function(){ CJ.hist = !CJ.hist; render(); };
  async function n9Call(body, btn){
    if(btn){ btn.disabled = true; }
    let d; try{ d = await call(Object.assign({ action:'apply', journey_id:CJ.data.journey.journey_id }, body)); }catch(e){ d = { error:e.message }; }
    if(d.error && d.outcome !== 'saved'){ if(btn) btn.disabled = false; ccToast(d.error); return false; }
    CJL.at = 0; await call({ action:'refresh', journey_id:CJ.data.journey.journey_id }).catch(() => null); await reload();
    if(typeof myWorkRefresh === 'function'){ try{ if(typeof ccOpsRefresh === 'function') await ccOpsRefresh(); myWorkRefresh(); }catch(e){} }
    return true;
  }
  function n9Wire(box){
    const curKey = () => { const c = box.querySelector('.n9-next'); return c ? c.getAttribute('data-step') : null; };
    box.querySelectorAll('[data-n9c]').forEach(el => { el.onchange = () => n9Call({ step_key:curKey(), op:'save', answer:{ [el.getAttribute('data-n9c')]:el.checked } }, el); });
    box.querySelectorAll('[data-n9a]').forEach(el => { el.onclick = async (e) => {
      e.preventDefault(); const a = el.getAttribute('data-n9a'), k = el.getAttribute('data-k'), key = curKey();
      if(a === 'pick'){ N9.sel = k || null; N9.confirm = null; N9.out = null; CJ.flash = ''; render(); return; }
      if(a === 'savetext'){ const inp = box.querySelector('[data-n9t="' + k + '"]'); const val = inp ? inp.value.trim() : ''; if(!val){ ccToast('Type it first.'); return; } CJ.flash = ''; await n9Call({ step_key:key, op:'save', answer:{ [k]:val } }, el); return; }
      if(a === 'hand'){ N9.confirm = key + ':' + k; render(); return; }
      if(a === 'handgo'){ const inp = box.querySelector('[data-n9r]'); const why = inp ? inp.value.trim() : ''; if(!why){ ccToast('Say how you know it is done.'); return; } N9.confirm = null; await n9Call({ step_key:key, op:'confirm_check', check:k, reason:why }, el); return; }
      if(a === 'out'){ const val = el.getAttribute('data-v');
        if(val === 'ready'){ if(await n9Call({ step_key:key, op:'complete', answer:{ outcome:'ready' } }, el)){ CJ.flash = '✓ Ready to Start. Next: Client Setup + Billing in AxisCare. The agreement can be signed any time before the first visit is confirmed.'; render(); } return; }
        N9.out = val; render(); return; }
      if(a === 'outgo'){ const o = k => { const x = box.querySelector('[data-n9o="' + k + '"]'); return x ? x.value.trim() : ''; };
        if(N9.out === 'cannot'){ if(!o('why')){ ccToast('Write why we cannot accept.'); return; } if(await n9Call({ step_key:key, op:'complete', answer:{ outcome:'cannot', reason:o('why') } }, el)){ N9.out = null; render(); } return; }
        if(!o('on') || !o('cb')){ ccToast('Say what we are waiting for and pick a check-back date.'); return; }
        if(await n9Call({ step_key:key, op:'wait', waiting_on:(N9.out === 'follow_up' ? 'Follow-up: ' : 'Family not ready: ') + o('on'), check_back:o('cb') }, el)){ CJ.flash = 'Saved. It comes back to My Work on ' + day(o('cb')) + ', and nothing goes late meanwhile.'; N9.out = null; render(); } return; }
    }; });
  }
  /* is a journey showing for the profile that's open? (the Overview keeps only what the journey doesn't say) */
  function hasJourney(){ return !!(CJ.data && CJ.data.journey && CJ.view && document.getElementById('cjHead') && document.getElementById('cjHead').innerHTML); }
  function cpName(){ return (CJ.data && CJ.data.journey && CJ.data.journey.client_name) || 'This client'; }

  /* ONE CARD (Samantha 2026-10-06, "4 layers"): who we're talking to and how to reach them, and the lead status, at the
     top of the journey card; the older lead card and the AI summary open from the links at the bottom */
  function contactHtml(l){
    if(!l) return '';
    const caller = ((l.first_name || '') + ' ' + (l.last_name || '')).trim(), rel = l.relationship ? String(l.relationship) : '';
    return '<div class="cj-contact">' + (caller ? '<span>' + esc(caller) + (rel ? ' (' + esc(rel) + ')' : '') + '</span>' : (rel ? '<span>' + esc(rel) + '</span>' : ''))
      + (l.phone ? '<a href="#" data-oc-phone="' + esc(l.phone) + '"' + (l.email ? ' data-oc-email="' + esc(l.email) + '"' : '') + ' title="Call from the office line">📞 ' + esc(l.phone) + '</a>' : '')
      + (l.email ? '<span class="cj-mail">✉️ ' + esc(l.email) + '</span>' : '')
      + (typeof lpStageControlHtml === 'function' ? lpStageControlHtml(l) : '') + '</div>';
  }
  /* the button the step itself needs, from the older lead card (shown only when that step is up) */
  function stepAction(r){
    const l = (typeof CP !== 'undefined' && CP.lead) || null; if(!l) return '';
    /* 2026-12-01 (Samantha: "switch fully to axiscare now"): with intake in AxisCare the home visit step points there */
    if ((r.key === 'soc.assess' || r.key === 'asmt.outcome') && window.axIntakeOn && window.axIntakeOn()) return window.axIntakeCard(l, l.axiscare_client_id);
    const A = { 'asmt.book':['asmtBook(lpLead.id)', 'Book the assessment visit'], 'asmt.outcome':['scheduleAssessmentFromLead(lpLead.id)', 'Open the assessment'], 'soc.assess':['(window.HV?HV.open({leadId:lpLead.id}):scheduleAssessmentFromLead(lpLead.id))', 'Start the home visit'],
      'ax.client':['lpConvertLead()', 'Convert → AxisCare client'], 'team.staffed':['openStaffingModal(lpLead.id)', 'Send to Staffing'] }[r.key];
    return A ? '<button class="primary" onclick="' + A[0] + '">' + esc(A[1]) + '</button>' : '';
  }
  function oldCard(id){
    CJ.oldOpen = !CJ.oldOpen;
    ['lp_head_card', 'lp_ai_card'].forEach(x => { const el = document.getElementById(x); if(el) el.style.display = CJ.oldOpen ? '' : 'none'; });
    render();
    if(CJ.oldOpen){ const el = document.getElementById(id); if(el) setTimeout(() => el.scrollIntoView({ behavior:'smooth', block:'start' }), 30); }
  }

  /* the client's basics, as the Hub's own check reads them (client-journey VERIFY.lead_basics) */
  function basicsOf(){
    const l = (typeof CP !== 'undefined' && CP.lead) || null; if(!l) return null;
    const has = v => !!String(v == null ? '' : v).trim();
    return [['Name', has((l.client_first_name || '') + (l.client_last_name || ''))], ['Phone', has(l.client_phone || l.phone)], ['Date of birth', has(l.client_dob)], ['Home address', has(l.client_address)]];
  }
  function verifyHtml(r){
    const v = r.def.verify, who = esc(cpName().split(' ')[0]);
    if(v === 'lead_basics'){ const b = basicsOf(); if(!b) return '';
      const miss = b.filter(x => !x[1]).length;
      return '<ul class="cj-need">' + b.map(([k, ok]) => '<li class="' + (ok ? 'ok' : '') + '"><span class="cj-dot">' + (ok ? '✓' : '') + '</span>' + esc(k)
        + (ok ? '' : ' <button class="secondary cj-add" onclick="cpShowTab(\'intake\');window.scrollTo(0,0)">Add</button>') + '</li>').join('') + '</ul>'
        + '<div class="field-note">' + (miss ? 'When ' + (miss === 1 ? 'it\'s' : 'they\'re all') + ' in, this ticks itself and the next step appears.' : 'All four are in. Checking…') + '</div>'; }
    if(v === 'assessment_booked') return '<div class="cj-say">Book the visit with ' + who + '\'s family. When it\'s on the calendar, this ticks itself.</div>';
    if(v === 'axiscare_client') return '<div class="cj-say">Create ' + who + ' in AxisCare and put the AxisCare number on this profile. The Hub reads it back and ticks this.</div>';
    if(v === 'first_visit') return '<div class="cj-say">This ticks itself when the first clock-in shows in AxisCare.</div>';
    if(v === 'schedule_entered' || v === 'shifts_staffed') return shiftsHtml(r);
    return '';
  }
  /* the new client's shifts as the Hub last read them from AxisCare (the two weeks from the start date) */
  function shiftTime(at){ const d = new Date(String(at).slice(0, 10) + 'T12:00:00'); const hm = String(at).slice(11, 16); let h = Number(hm.slice(0, 2)); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12;
    return d.toLocaleDateString('en-US', { weekday:'short', month:'short', day:'numeric' }) + (hm ? ' ' + h + (hm.slice(3) !== '00' ? ':' + hm.slice(3) : '') + ' ' + ap : ''); }
  function shiftsHtml(r){
    const f = (r.st.evidence || {}).shifts, staffing = r.def.verify === 'shifts_staffed';
    if(!f) return '<div class="cj-say">' + (staffing ? 'The Hub reads the client\'s shifts in AxisCare and ticks this once every shift in the first two weeks has a caregiver.' : 'The Hub ticks this once the shifts show in AxisCare.') + ' It checks every 10 minutes.</div>';
    const from = day(f.from), checked = f.checked_at ? ' <span class="field-note">(read from AxisCare ' + esc(when(f.checked_at)) + ')</span>' : '';
    if(!f.total) return '<div class="cj-say cj-wait">No shifts in AxisCare yet for the two weeks from ' + esc(from) + '.' + checked + '</div>';
    if(!staffing) return '<div class="cj-say">' + f.total + ' shift' + (f.total === 1 ? '' : 's') + ' in AxisCare for the two weeks from ' + esc(from) + '.' + checked + '</div>';
    if(!f.unassigned) return '<div class="cj-say">Every one of the ' + f.total + ' shifts from ' + esc(from) + ' has a caregiver.' + checked + '</div>';
    return '<div class="cj-shifts"><div class="cj-shifts-n"><b>' + f.unassigned + ' of ' + f.total + '</b> shift' + (f.total === 1 ? '' : 's') + ' in the two weeks from ' + esc(from) + ' still ' + (f.unassigned === 1 ? 'has' : 'have') + ' no caregiver' + checked + '</div>'
      + '<div class="cj-bar"><i style="width:' + Math.round((f.total - f.unassigned) / f.total * 100) + '%"></i></div>'
      + '<ul class="cj-need">' + (f.open_at || []).map(a => '<li><span class="cj-dot"></span>' + esc(shiftTime(a)) + ' <span class="field-note">no caregiver yet</span></li>').join('') + (f.unassigned > (f.open_at || []).length ? '<li class="field-note">and ' + (f.unassigned - f.open_at.length) + ' more</li>' : '') + '</ul>'
      + '<div class="field-note">Put a caregiver on each in AxisCare (the Team tab helps find one). This ticks itself when none are open.</div></div>';
  }
  /* the basics are all in on the page: ask the Hub to check now, once, instead of making anyone press a button */
  function autoCheck(r){
    if(!r || r.def.verify !== 'lead_basics' || R.DONE.indexOf(r.status) > -1 || r.status === 'later') return;
    const b = basicsOf(); if(!b || b.some(x => !x[1])) return;
    const k = CJ.key + ':' + r.key; if(CJ.autoChecked === k) return; CJ.autoChecked = k;
    const title = r.def.title;
    call({ action:'refresh', journey_id:CJ.data.journey.journey_id }).then(async () => { await reload();
      const nr = rowOf(r.key); if(nr && R.DONE.indexOf(nr.status) > -1){ const nx = CJ.view && CJ.view.next; CJ.flash = '✓ Done: ' + title + '.' + (nx ? ' Next: ' + nx.def.title + '.' : ''); render(); } }).catch(() => {});
  }
  /* the one line above the step: whose it is and when, or why it's waiting or blocked */
  function lineFor(r){
    const st = r.st, who = r.owner.how === 'owners' ? 'an owner' : r.owner.email ? first(r.owner.email) : 'nobody yet';
    if(r.status === 'waiting') return '<span class="cj-wait">Waiting on ' + esc(st.waiting_on || 'someone') + (st.check_back ? ' · back ' + esc(day(st.check_back)) : '') + '</span> · ' + esc(who);
    if(r.status === 'blocked') return '<span class="cj-red">Blocked: ' + esc(r.why || st.blocked_reason || '') + '</span>' + (r.unblock ? ' · unblocks when ' + esc(r.unblock) : '');
    if(r.status === 'attention') return '<span class="cj-red">' + esc(r.attention || 'Needs attention') + '</span> · ' + esc(who);
    return 'Next for ' + esc(who) + (r.due ? ' · due ' + esc(day(r.due)) : '');
  }

  /* ── one step: what, owner, status, how, how we'll know, who/when ── */
  function stepCard(r, isNext, top){
    const def = r.def, st = r.st, done = R.DONE.indexOf(r.status) > -1;
    if(top && !done){
      let t = '<div class="cj-next cj-simple' + (r.status === 'blocked' || r.status === 'attention' ? ' cj-next-red' : '') + '" data-step="' + esc(r.key) + '">'
        + '<div class="cj-line">' + (isNext ? '' : '<button class="linklike" onclick="cjPick(null)">← back to the next step</button> · ') + lineFor(r) + '</div>'
        + '<div class="cj-t">' + esc(def.title) + '</div>' + verifyHtml(r);
      if(r.status !== 'later') t += formHtml(r);
      if(def.howto && def.howto.length) t += '<details class="cj-howto"' + (CJ.mode === 'howto' ? ' open' : '') + '><summary>How to</summary><ol>' + def.howto.map(x => '<li>' + esc(x) + '</li>').join('') + '</ol></details>';
      return t + '</div>';
    }
    let h = '<div class="cj-next' + (r.status === 'blocked' || r.status === 'attention' ? ' cj-next-red' : '') + '" data-step="' + esc(r.key) + '">'
      + '<div class="cj-k">' + (isNext ? 'Next required step' : 'Step') + (isNext ? '' : ' <button class="linklike" onclick="cjPick(null)">back to the next step</button>') + '</div>'
      + '<div class="cj-t">' + esc(def.title) + '</div>'
      + chip(r.status) + (r.due && !done ? ' <span class="cj-chip cj-s-na">Due ' + esc(day(r.due)) + '</span>' : '')
      + '<dl class="cj-kv"><dt>Owner</dt><dd>' + esc(ownerWords(r)) + '</dd>'
      + '<dt>How we\'ll know</dt><dd>' + esc(R.PROOF_LABEL[def.proof] || '') + '</dd>'
      + (r.why || r.attention ? '<dt>' + (r.status === 'blocked' ? 'Why' : 'Note') + '</dt><dd class="' + (r.status === 'blocked' || r.status === 'attention' ? 'cj-red' : '') + '">' + esc(r.attention || r.why) + (r.unblock ? '<br>Unblocks when: ' + esc(r.unblock) : '') + '</dd>' : '')
      + (done ? evidenceHtml(r) : '')
      + '</dl>';
    if(!done && r.status !== 'later') h += formHtml(r);
    else if(done) h += '<div class="cj-actions">' + (owner() || r.st.state !== 'exception' ? '<button class="ghost" data-act="reopen-open">Reopen…</button>' : '') + '</div>' + modeHtml(r);
    /* stage A (2026-10-17): a step the Hub checks, reopened by a person, waits for them; this hands it back to the Hub */
    if(!done && def.proof === 'verified' && r.st.evidence && r.st.evidence.hold_auto) h += '<div class="cj-actions"><span class="field-note">Reopened by ' + esc(r.st.evidence.hold_auto.by || 'someone') + ': the Hub won\'t tick this until you finish it or</span> <button class="ghost" data-act="recheck">Let the Hub check again</button></div>';
    if(def.howto && def.howto.length) h += '<details class="cj-howto"' + (CJ.mode === 'howto' ? ' open' : '') + '><summary>Show me how</summary><ol>' + def.howto.map(x => '<li>' + esc(x) + '</li>').join('') + '</ol></details>';
    return h + '</div>';
  }
  function evidenceHtml(r){
    const st = r.st, ev = st.evidence || {}, a = st.answer || {}, out = [];
    const fields = (r.def.answer && r.def.answer.fields) || [];
    fields.forEach(f => { if(a[f.key] === undefined || a[f.key] === '' || a[f.key] === null) return;
      const v = f.type === 'select' ? ((f.options || []).find(o => o.v === a[f.key]) || {}).l || a[f.key] : f.type === 'check' ? (a[f.key] ? '✓' : '✗') : f.type === 'date' ? day(a[f.key]) : a[f.key];
      out.push('<dt>' + esc(f.label) + '</dt><dd>' + esc(v) + '</dd>'); });
    if(ev.verified) out.push('<dt>Verified</dt><dd>' + esc(ev.verified.detail) + ' · ' + esc(when(ev.verified.at)) + '</dd>');
    if(ev.manual) out.push('<dt>Confirmed by hand</dt><dd>' + esc(ev.manual.reason) + '</dd>');
    (ev.files || []).forEach(p => out.push('<dt>Proof</dt><dd><button class="linklike" data-file="' + esc(p) + '">' + esc(p.split('/').pop().replace(/^\d+-/, '')) + '</button></dd>'));
    if(ev.note) out.push('<dt>Note</dt><dd>' + esc(ev.note) + '</dd>');
    if(st.exception) out.push('<dt>Owner exception</dt><dd class="cj-violet">' + esc(R.EXCEPTION_KINDS[st.exception.kind] || 'Exception') + ' by ' + esc(st.exception.by_name || st.exception.by) + ', ' + esc(when(st.exception.at)) + ': "' + esc(st.exception.reason) + '"</dd>');
    if(st.completed_at && !st.exception) out.push('<dt>Done by</dt><dd>' + esc(st.completed_by_name || nameOf(st.completed_by)) + ', ' + esc(when(st.completed_at)) + '</dd>');
    if(r.status === 'not_needed') out.push('<dt>Not needed</dt><dd>' + esc(((evOf(r.key).find(e => e.kind === 'not_needed') || {}).reason) || '') + '</dd>');
    return out.join('');
  }
  /* the answers, the proof, and the buttons; the server checks everything again */
  function formHtml(r){
    const def = r.def, F = CJ.form[r.key] || (CJ.form[r.key] = Object.assign({}, r.st.answer || {})), files = CJ.files[r.key] || [];
    let h = '<div class="cj-form">';
    const fields = (def.answer && def.answer.fields) || [];
    fields.forEach(f => { if(!R.shown(f, F)) return; const id = 'cjf_' + r.key.replace(/\W/g, '_') + '_' + f.key, v = F[f.key];
      if(f.type === 'check') h += '<label class="cj-check"><input type="checkbox" id="' + id + '" data-f="' + esc(f.key) + '"' + (v === true ? ' checked' : '') + '> ' + esc(f.label) + '</label>';
      else { h += '<label class="cj-field" for="' + id + '">' + esc(f.label) + (f.required === false ? ' <span class="field-note">(optional)</span>' : '') + '</label>';
        if(f.type === 'select') h += '<select id="' + id + '" data-f="' + esc(f.key) + '"><option value="">Choose…</option>' + (f.options || []).map(o => '<option value="' + esc(o.v) + '"' + (v === o.v ? ' selected' : '') + '>' + esc(o.l) + '</option>').join('') + '</select>';
        else h += '<input id="' + id + '" data-f="' + esc(f.key) + '" type="' + (f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text') + '" value="' + esc(v == null ? '' : v) + '">'; } });
    if(def.proof === 'proof'){
      h += '<div class="cj-files"><label class="cj-field">Proof</label>' + files.map((p, i) => '<span class="cj-file">' + esc(p.name) + (p.path ? ' ✓' : ' (uploading…)') + ' <button class="linklike" data-unfile="' + i + '">remove</button></span>').join('')
        + '<input type="file" id="cjfile_' + r.key.replace(/\W/g, '_') + '" data-upload="1" accept="image/*,application/pdf" multiple></div>';
    }
    h += '<div class="cj-err" data-err></div><div class="cj-actions">';
    const basics = def.verify === 'lead_basics' ? basicsOf() : null, missing = basics && basics.some(x => !x[1]);
    if(r.st.state === 'blocked' || r.st.state === 'waiting') h += '<button class="primary" data-act="unblock">' + (r.st.state === 'waiting' ? 'It\'s back now' : 'Unblock') + '</button>';
    else if(def.proof === 'verified'){ const sa = stepAction(r); if(sa) h += sa; if(!missing) h += '<button class="' + (sa ? 'secondary' : 'primary') + '" data-act="check">Check now</button>'; }
    else h += (stepAction(r) ? stepAction(r).replace('class="primary"', 'class="secondary"') : '') + '<button class="primary" data-act="complete">' + (welcomeLogged(r) ? 'Log the welcome call' : fields.length ? 'Save and finish this step' : 'Done') + '</button>';
    if(owner() && (r.stop || r.status === 'blocked')) h += '<button class="cj-violet-btn" data-act="exc-open">Owner exception…</button>';
    /* everything else waits behind one quiet button */
    h += '<button class="secondary cj-cant" onclick="cjMore()" aria-expanded="' + (CJ.more ? 'true' : 'false') + '">Can\'t do this yet ' + (CJ.more ? '▴' : '▾') + '</button>';
    if(CJ.more){
      h += '<div class="cj-menu">';
      if(r.status !== 'waiting') h += '<button class="ghost" data-act="wait-open">Waiting on someone…</button>';
      if(r.status !== 'blocked') h += '<button class="ghost" data-act="block-open">Blocked…</button>';
      if(def.proof === 'verified') h += '<button class="ghost" data-act="manual-open">Done, but the Hub can\'t see it…</button>';
      if(def.required === false || owner()) h += '<button class="ghost" data-act="na-open">Not needed…</button>';
      h += '<button class="ghost" data-act="assign-open">Give this step to someone…</button></div>';
    }
    h += '</div>' + modeHtml(r) + '</div>';
    return h;
  }
  function modeHtml(r){
    const m = CJ.mode; if(!m || m === 'howto') return '';
    const people = ((CJ.data && CJ.data.office) || []).map(p => '<option value="' + esc(p.email) + '">' + esc(p.name) + '</option>').join('');
    if(m === 'wait') return '<div class="cj-mode"><label class="cj-field">Waiting on whom or what?</label><input data-m="waiting_on" placeholder="the case manager, the family, the state…">'
      + '<label class="cj-field">Check back on (required)</label><input type="date" data-m="check_back" min="' + todayYmd() + '"><div class="field-note">On that day it comes back to the owner\'s My Work by itself.</div>'
      + '<div class="cj-actions"><button class="primary" data-act="wait">Park it until then</button><button class="ghost" data-act="cancel">Cancel</button></div></div>';
    if(m === 'block') return '<div class="cj-mode"><label class="cj-field">Why is it blocked?</label><input data-m="reason" placeholder="Medicaid care plan missing">'
      + '<label class="cj-field">What unblocks it?</label><input data-m="unblock" placeholder="The care plan is uploaded">'
      + '<label class="cj-field">Who can unblock it?</label><select data-m="unblock_role"><option value="care_coordinator">The Care Coordinator</option><option value="owner">An owner decides</option><option value="staffing_coordinator">The Staffing Coordinator</option></select>'
      + '<div class="cj-actions"><button class="primary" data-act="block">Mark blocked</button><button class="ghost" data-act="cancel">Cancel</button></div></div>';
    if(m === 'manual') return '<div class="cj-mode"><label class="cj-field">Why confirm it by hand? (the Hub couldn\'t see it)</label><input data-m="manual_reason"><div class="cj-actions"><button class="primary" data-act="manual">Confirm by hand</button><button class="ghost" data-act="cancel">Cancel</button></div></div>';
    if(m === 'na') return '<div class="cj-mode"><label class="cj-field">Why isn\'t this step needed?</label><input data-m="reason"><div class="cj-actions"><button class="primary" data-act="na">Mark not needed</button><button class="ghost" data-act="cancel">Cancel</button></div></div>';
    if(m === 'reopen') return '<div class="cj-mode"><label class="cj-field">Why reopen it? (what it was stays in the history)</label><input data-m="reason"><div class="cj-actions"><button class="primary" data-act="reopen">Reopen</button><button class="ghost" data-act="cancel">Cancel</button></div></div>';
    if(m === 'assign') return '<div class="cj-mode"><label class="cj-field">Who should do this step?</label><select data-m="email"><option value="">The role holder (default)</option>' + people + '</select><div class="cj-actions"><button class="primary" data-act="assign">Give it to them</button><button class="ghost" data-act="cancel">Cancel</button></div></div>';
    if(m === 'exc') return '<div class="cj-mode cj-mode-exc"><b class="cj-violet">Owner exception (Samantha or Zachary only)</b>'
      + '<label class="cj-field">Kind</label><select data-m="kind">' + Object.keys(R.EXCEPTION_KINDS).map(k => '<option value="' + k + '"' + (k === (r.def.exception_kind || 'hard_stop') ? ' selected' : '') + '>' + esc(R.EXCEPTION_KINDS[k]) + '</option>').join('') + '</select>'
      + '<label class="cj-field">Why is it OK to continue? (required, kept permanently)</label><textarea data-m="reason" rows="3"></textarea>'
      + '<div class="field-note">Saved with your name and the time. It can\'t be edited or removed.</div>'
      + '<div class="cj-actions"><button class="cj-violet-btn" data-act="exc">Allow with exception</button><button class="ghost" data-act="cancel">Keep it stopped</button></div></div>';
    return '';
  }

  /* ── the whole journey (Start of Care tab) ── */
  function fullHtml(){
    const v = CJ.view; if(!v) return '';
    const filt = CJ.filter || 'all', mine = me();
    let h = '<div class="cj-full"><div class="cj-full-top"><b>The whole journey</b><span class="field-note"> ' + v.rows.filter(r => R.DONE.indexOf(r.status) > -1).length + ' of ' + v.rows.length + ' steps done</span>'
      + '<span style="flex:1"></span>' + ['all', 'open', 'mine'].map(f => '<button class="fb' + (filt === f ? ' active' : '') + '" onclick="cjFilter(\'' + f + '\')">' + { all:'Everything', open:'Open', mine:'Mine' }[f] + '</button>').join('') + '</div>';
    R.STAGES.forEach(s => {
      const rows = v.rows.filter(r => r.def.stage === s).filter(r => filt === 'all' || (filt === 'open' && R.DONE.indexOf(r.status) < 0) || (filt === 'mine' && r.owner.email === mine && R.DONE.indexOf(r.status) < 0));
      if(!rows.length) return;
      const railS = v.rail.find(x => x.key === s) || {};
      h += '<div class="cj-stage" id="cjstage_' + s + '"><div class="cj-stage-h">' + esc(R.STAGE_LABEL[s]) + ' <span class="field-note">· ' + ({ done:'complete', now:'now', stopped:'stopped', todo:'' }[railS.state] || '') + '</span></div>';
      rows.forEach(r => {
        const open = CJ.sel === r.key, done = R.DONE.indexOf(r.status) > -1;
        const sub = done ? (r.st.exception ? 'Owner exception · ' + (r.st.exception.by_name || '') : (r.st.completed_by_name || nameOf(r.st.completed_by) || '') + (r.st.completed_at ? ', ' + when(r.st.completed_at) : ''))
          : r.status === 'later' ? (r.why || '') : ownerWords(r) + (r.due ? ' · due ' + day(r.due) : '') + (r.why ? ' · ' + r.why : '');
        h += '<div class="cj-row cj-row-' + r.status + (open ? ' cj-row-open' : '') + '" id="cjrow_' + r.key.replace(/\W/g, '_') + '"><button class="cj-row-h" onclick="cjPick(\'' + r.key + '\', true)">'
          + '<span class="cj-ic cj-ic-' + r.status + '">' + ({ complete:'✓', exception:'E', not_needed:'–', blocked:'!', attention:'!', waiting:'…', ready:'→', later:'·' }[r.status] || '·') + '</span>'
          + '<span class="cj-row-t">' + esc(r.def.title) + ' ' + (r.status !== 'later' ? chip(r.status) : '') + '<span class="cj-row-s">' + esc(sub) + '</span></span></button>';
        if(open) h += '<div class="cj-row-body">' + stepCard(r, false) + historyHtml(r) + '</div>';
        h += '</div>';
      });
      h += '</div>';
    });
    const jev = ((CJ.data && CJ.data.events) || []).filter(e => !e.step_key);
    if(jev.length) h += '<details class="cj-hist"><summary>Journey history (' + jev.length + ')</summary>' + jev.map(evLine).join('') + '</details>';
    return h + '</div>';
  }
  const EV_WORDS = { created:'Journey started', completed:'Completed', confirmed_by_hand:'Confirmed by hand', verified:'Verified by the Hub', waiting:'Waiting', back_from_waiting:'Back from waiting', blocked:'Blocked', unblocked:'Unblocked',
    reopened:'Reopened', not_needed:'Marked not needed', owner_exception:'Owner exception', step_assigned:'Step given to', reassigned_cc:'Care Coordinator changed', target_start:'Target start changed', became_active:'Became an active client' };
  function evLine(e){
    const d = e.detail || {}, extra = e.kind === 'waiting' ? ' on ' + (d.waiting_on || '') + ', back ' + day(d.check_back) : e.kind === 'reassigned_cc' ? ': ' + nameOf(d.from) + ' → ' + nameOf(d.to)
      : e.kind === 'step_assigned' ? ' ' + (d.to === 'the role holder' ? d.to : nameOf(d.to)) : e.kind === 'verified' ? ': ' + (d.detail || '') : e.kind === 'owner_exception' ? ' (' + (d.label || '') + ')' : e.kind === 'target_start' ? ': ' + (d.to ? day(d.to) : 'none') : '';
    return '<div class="cj-ev"><span class="field-note">' + esc(when(e.at)) + '</span> · <b>' + esc(e.actor_name || e.actor_email) + '</b> · ' + esc((EV_WORDS[e.kind] || e.kind) + extra) + (e.reason ? ' · "' + esc(e.reason) + '"' : '') + '</div>';
  }
  function historyHtml(r){ const ev = evOf(r.key); return ev.length ? '<div class="cj-hist"><div class="cj-k">History</div>' + ev.map(evLine).join('') + '</div>' : ''; }

  /* ── the form's wiring (one handler for the header and the full list) ── */
  function wireForm(box){
    box.querySelectorAll('.cj-next[data-step]').forEach(card => {
      const key = card.dataset.step, r = rowOf(key); if(!r) return;
      card.querySelectorAll('[data-f]').forEach(el => el.onchange = el.oninput = () => {
        const F = CJ.form[key] || (CJ.form[key] = {}); F[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? (el.value === '' ? '' : Number(el.value)) : el.value;
        if(el.tagName === 'SELECT'){ render(); } });
      card.querySelectorAll('[data-upload]').forEach(inp => inp.onchange = () => upload(key, [...inp.files]));
      card.querySelectorAll('[data-unfile]').forEach(b => b.onclick = () => { (CJ.files[key] || []).splice(+b.dataset.unfile, 1); render(); });
      card.querySelectorAll('[data-file]').forEach(b => b.onclick = () => openFile(b.dataset.file));
      card.querySelectorAll('[data-act]').forEach(b => b.onclick = () => act(key, b.dataset.act, card, b));
    });
  }
  async function upload(key, list){
    const j = CJ.data.journey; CJ.files[key] = CJ.files[key] || [];
    for(const f of list){
      if(f.size > 15 * 1024 * 1024){ ccToast(f.name + ' is over 15 MB.'); continue; }
      const it = { name:f.name, path:null }; CJ.files[key].push(it); render();
      try{ const u = await call({ action:'upload_url', journey_id:j.journey_id, step_key:key, name:f.name });
        const { error } = await sb.storage.from('client-journey-files').uploadToSignedUrl(u.path, u.token, f); if(error) throw error; it.path = u.path; }
      catch(e){ CJ.files[key].splice(CJ.files[key].indexOf(it), 1); ccToast('Couldn\'t attach ' + f.name + ': ' + (e.message || e)); }
      render();
    }
  }
  async function openFile(path){
    try{ const d = await call({ action:'file_url', journey_id:CJ.data.journey.journey_id, path }); window.open(d.url, '_blank', 'noopener'); }catch(e){ ccToast('Couldn\'t open the file: ' + e.message); }
  }
  /* audit step 4 (ops_settings.relcall_details_live): the welcome call (fw.family) closes only after a logged conversation */
  function welcomeLogged(r){ return !!r && r.key === 'fw.family' && (typeof DATA !== 'undefined' && (DATA.ops_settings || {}).relcall_details_live === true) && typeof relWelcomeLog === 'function'; }
  async function act(key, a, card, btn){
    const errBox = card.querySelector('[data-err]'), say = t => { if(errBox) errBox.textContent = t; else ccToast(t); };
    const m = k => { const el = card.querySelector('[data-m="' + k + '"]'); return el ? el.value.trim() : ''; };
    if(/-open$/.test(a)){ CJ.mode = a.replace('-open', ''); render(); setTimeout(() => { const el = document.querySelector('.cj-next[data-step="' + key + '"] .cj-mode input, .cj-next[data-step="' + key + '"] .cj-mode textarea, .cj-next[data-step="' + key + '"] .cj-mode select'); if(el) el.focus(); }, 30); return; }
    if(a === 'cancel'){ CJ.mode = null; CJ.more = false; render(); return; }
    const r = rowOf(key), j = CJ.data.journey, base = { action:'apply', journey_id:j.journey_id, step_key:key, expected_version:r.st.version != null ? r.st.version : undefined };
    let body = null;
    if(a === 'check'){ body = { action:'refresh', journey_id:j.journey_id }; }
    else if(a === 'complete' || a === 'manual'){
      if(a === 'complete' && welcomeLogged(r) && !CJ.welcomeOk){
        if(!j.lead_id){ say('This journey has no inquiry record to log the call on.'); return; }
        relWelcomeLog(j.lead_id, btn, async (e) => { CJ.form[key] = Object.assign({}, CJ.form[key] || {}, { welcome_call:{ at:e.at, by:e.by, note:e.note } }); CJ.welcomeOk = true; try{ await act(key, 'complete', card, null); } finally { CJ.welcomeOk = false; } });
        return;
      }
      const files = (CJ.files[key] || []).filter(f => f.path).map(f => f.path);
      if((CJ.files[key] || []).some(f => !f.path)){ say('Wait for the proof to finish uploading.'); return; }
      const input = { answer:CJ.form[key] || {}, files, manual_reason:a === 'manual' ? m('manual_reason') : '' };
      const can = R.canComplete(r, input); if(!can.ok){ say(can.why); return; }
      body = Object.assign(base, { op:'complete', answer:input.answer, files, manual_reason:input.manual_reason || undefined });
    }
    else if(a === 'wait'){ if(!m('waiting_on')){ say('Say who or what we\'re waiting on.'); return; } if(!m('check_back')){ say('Pick a check-back date. Waiting always needs one.'); return; }
      body = Object.assign(base, { op:'wait', waiting_on:m('waiting_on'), check_back:m('check_back') }); }
    else if(a === 'block'){ if(!m('reason')){ say('Say why it\'s blocked.'); return; } body = Object.assign(base, { op:'block', reason:m('reason'), unblock:m('unblock'), unblock_role:m('unblock_role') }); }
    else if(a === 'unblock') body = Object.assign(base, { op:'unblock' });
    else if(a === 'na'){ if(!m('reason')){ say('Say why.'); return; } body = Object.assign(base, { op:'not_needed', reason:m('reason') }); }
    else if(a === 'reopen'){ if(!m('reason')){ say('Say why.'); return; } body = Object.assign(base, { op:'reopen', reason:m('reason') }); }
    else if(a === 'recheck') body = Object.assign(base, { op:'recheck' });
    else if(a === 'assign') body = Object.assign(base, { op:'assign', email:m('email') });
    else if(a === 'exc'){ if(!m('reason')){ say('An owner exception needs a written reason.'); return; } body = Object.assign(base, { op:'exception', kind:m('kind'), reason:m('reason') }); }
    if(!body) return;
    const before = CJ.view.next ? CJ.view.next.key : null, title = r.def.title;
    if(btn){ btn.disabled = true; btn.textContent = 'Saving…'; }
    let d; try{ d = await call(body); }catch(e){ d = { error:e.message }; }
    if(d.error && d.outcome !== 'saved' && d.outcome !== 'ok'){ if(btn){ btn.disabled = false; } say(d.error); render(); return; }
    delete CJ.form[key]; delete CJ.files[key]; CJ.mode = null; CJ.more = false; CJ.sel = null; CJL.at = 0;
    await reload();
    const nx = CJ.view && CJ.view.next;
    const after = rowOf(key);
    CJ.flash = after && after.stop ? '' : a === 'complete' || a === 'manual' || (a === 'check' && after && R.DONE.indexOf(after.status) > -1)
      ? '✓ Done: ' + title + '.' + (nx ? ' Next: ' + nx.def.title + '.' : CJ.data.journey.status === 'active' ? ' Start of care is complete.' : '')
      : a === 'check' ? 'The Hub checked: not seen yet. It checks again every few minutes.'
      : a === 'wait' ? 'Parked until ' + day(body.check_back) + '. It comes back to My Work that day.'
      : a === 'exc' ? 'Owner exception saved. The journey continues.' : a === 'block' ? 'Marked blocked.' : 'Saved.';
    render();
    if(typeof myWorkRefresh === 'function'){ try{ if(typeof ccOpsRefresh === 'function') await ccOpsRefresh(); myWorkRefresh(); }catch(e){} }
    void before;
  }

  /* ── THEY SAID YES (Stage 3) ── one call; the lead leaves the Leads board (status Converted), the journey gets the step
     and the event, and the page lands on the first incomplete required step. A toast offers Undo for 60 seconds. */
  async function saidYes(leadId, btn){
    const l = (DATA.leads || []).find(x => String(x.id) === String(leadId)); if(!l) return;
    if(btn){ btn.disabled = true; btn.textContent = 'Saving…'; }
    let d; try{ d = await call({ action:'said_yes', lead_id:String(leadId), is_test:l.is_test === true }); }catch(e){ d = { error:e.message }; }
    if(btn){ btn.disabled = false; btn.textContent = 'They said yes'; }
    if(!d || d.outcome !== 'yes'){
      const msg = (d && d.error) || 'Could not record the yes.';
      if(d && d.outcome === 'missing' && typeof openLeadModal === 'function'){ alert(msg + '\n\nThe inquiry form opens so you can fill them in.'); openLeadModal(leadId); return; }
      if(d && d.step && d.ref){ alert(msg); location.hash = '#p/' + d.ref + '/start/' + d.step; return; }
      alert(msg); return;
    }
    /* the lead as the server left it, so every list agrees without a reload */
    const now = new Date().toISOString(), a = (typeof ccActor === 'function') ? ccActor() : { email:'', name:'' };
    Object.assign(l, { said_yes_at:now, said_yes_by:a.email, said_yes_by_name:a.name, said_yes_prev_status:l.status || 'New' }); R2().setStatus(l, 'Converted', { by:a.email, why:'they said yes', at:now });
    CJL.at = 0;
    try{ if(typeof opsReconcileLeads === 'function') opsReconcileLeads(); }catch(e){}
    try{ if(typeof renderLeads === 'function') renderLeads(); }catch(e){}
    yesToast(leadId, cpNameOf(l));
    if(d.live && d.ref && d.next) location.hash = '#p/' + d.ref + '/start/' + d.next.key;
    else if(typeof openLeadProfile === 'function'){ await openLeadProfile(leadId, 'start'); }
    if(typeof myWorkRefresh === 'function'){ try{ myWorkRefresh(); }catch(e){} }
  }
  const R2 = () => window.LeadRules;
  function cpNameOf(l){ return (typeof cpLeadClientName === 'function' && cpLeadClientName(l)) || ((l.first_name || '') + ' ' + (l.last_name || '')).trim() || 'this family'; }
  let yesTimer = null;
  function yesToast(leadId, name){
    const old = document.getElementById('cjYesToast'); if(old) old.remove(); if(yesTimer) clearTimeout(yesTimer);
    const t = document.createElement('div'); t.id = 'cjYesToast';
    t.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#15803D;color:#fff;padding:10px 14px 10px 18px;border-radius:999px;font-size:13.5px;z-index:9999;box-shadow:0 8px 24px rgba(0,0,0,.25);display:flex;gap:12px;align-items:center;';
    t.innerHTML = '<span>✓ ' + esc(name) + ' said yes. Into Getting ready.</span><button style="font-family:inherit;background:#fff;color:#15803D;border:none;border-radius:999px;padding:5px 12px;font-weight:800;font-size:12.5px;cursor:pointer;">Undo</button>';
    t.querySelector('button').onclick = () => { t.remove(); undoYes(leadId, null, 'pressed by mistake'); };
    document.body.appendChild(t); yesTimer = setTimeout(() => t.remove(), 60000);
  }
  async function undoYes(leadId, btn, reason){
    const l = (DATA.leads || []).find(x => String(x.id) === String(leadId)); if(!l) return;
    if(!reason){ reason = (await ccPrompt('Undo "They said yes" for ' + cpNameOf(l) + '? Say why, in a few words:')); if(reason == null) return; }
    if(btn) btn.disabled = true;
    let d; try{ d = await call({ action:'undo_yes', lead_id:String(leadId), reason:String(reason || '') }); }catch(e){ d = { error:e.message }; }
    if(btn) btn.disabled = false;
    if(!d || d.outcome !== 'undone'){ alert((d && d.error) || 'Could not undo.'); return; }
    Object.assign(l, { said_yes_at:null, said_yes_by:null, said_yes_by_name:null, said_yes_undone:{ at:new Date().toISOString() } }); R2().setStatus(l, d.status || l.said_yes_prev_status || 'Contacted', { by:(typeof ccActor === 'function' ? ccActor().email : ''), why:'they said yes was undone' });
    if(l.converted_at && !String(l.axiscare_client_id || '').trim()) l.converted_at = null;
    CJL.at = 0;
    try{ if(typeof opsReconcileLeads === 'function') opsReconcileLeads(); }catch(e){}
    try{ if(typeof renderLeads === 'function') renderLeads(); }catch(e){}
    if(typeof ccToast === 'function') ccToast('Undone: ' + cpNameOf(l) + ' is back on the Leads board.');
    try{ await reload(); render(); }catch(e){}
    if(typeof renderLeadProfile === 'function' && typeof cpOpen === 'function' && cpOpen()){ try{ renderLeadProfile(); }catch(e){} }
  }

  /* ── header actions ── */
  function pick(key, inList){ CJ.sel = key; CJ.mode = null; render(); if(inList){ const el = document.getElementById('cjrow_' + String(key).replace(/\W/g, '_')); if(el) el.scrollIntoView({ block:'nearest' }); } }
  function showStage(s){ cpShowTab('start'); const el = document.getElementById('cjstage_' + s); if(el) el.scrollIntoView({ behavior:'smooth', block:'start' }); }
  function filter(f){ CJ.filter = f; render(); }
  /* CRM plan step A (Samantha 2026-10-15, "yes to all 10"): the target start is the Start Contract's date, the one place it
     is kept (with the words we promised and how sure we are). The journey shows it; changing it opens the Start Contract. */
  function editStart(){
    try{ cpShowTab('start'); }catch(e){}
    const card = document.getElementById('lp_sc_card');
    if(!card){ ccToast('The start date is kept on the Start Contract, on the Start tab.'); return; }
    card.scrollIntoView({ behavior:'smooth', block:'start' });
    card.classList.add('cj-sc-glow'); setTimeout(() => card.classList.remove('cj-sc-glow'), 1800);
    const b = document.querySelector('#lp_sc_actions button'); if(b) b.focus();
  }
  /* the Start Contract was read: if its date is not the one the journey shows, the journey catches up */
  function syncStart(target){
    const j = CJ.data && CJ.data.journey; if(!j || CJ.syncing) return;
    if(String(j.target_start || '').slice(0, 10) === String(target || '').slice(0, 10)) return;
    CJ.syncing = true;
    call({ action:'refresh', journey_id:j.journey_id }).then(reload).catch(() => {}).then(() => { CJ.syncing = false; });
  }
  /* the one next step (LeadRules.oneNext): when something with the family comes before the journey step, it says so first */
  function oneFor(l, v){
    if(typeof LeadRules === 'undefined' || !LeadRules.oneNext) return null;
    let sc = null; try{ const s = (typeof scxSt === 'function') ? scxSt('lp').d : null; sc = s && s.c || null; }catch(e){}
    const base = (l && typeof lbCtxFor === 'function') ? lbCtxFor(l) : {};
    const n = v && v.next;
    return LeadRules.oneNext(l, Object.assign({}, base, { contract:sc || base.contract || null, journey_next:n ? { title:n.def.title, why:n.attention || n.why || '', status:n.status } : null }));
  }
  function assignCc(btn){
    const j = CJ.data.journey, people = (CJ.data.office || []);
    const el = ccPopOpen(btn, '<div style="font-weight:700;margin-bottom:6px;">Assigned Care Coordinator</div><div class="field-note" style="margin-bottom:6px;">Every Care Coordinator step follows them, and their My Work changes with it.</div><select id="cjCc">' + people.map(p => '<option value="' + esc(p.email) + '"' + (p.email === lc(j.assigned_cc) ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select><div style="display:flex;gap:8px;margin-top:10px;"><button class="primary" id="cjCcGo">Assign</button><button class="ghost" id="cjCcNo">Cancel</button></div>', { width:300 });
    el.querySelector('#cjCcNo').onclick = ccPopClose;
    el.querySelector('#cjCcGo').onclick = async () => { const v = el.querySelector('#cjCc').value; ccPopClose(); try{ await call({ action:'assign_cc', journey_id:j.journey_id, email:v }); CJ.flash = 'The journey is ' + first(v) + '\'s now.'; await reload(); }catch(e){ ccToast(e.message); } };
  }

  /* ── links: #p/<ref>/<tab>/<step> ── */
  const TAB = { start:'start', soc:'start', 'start-of-care':'start', assessment:'start', summary:'summary', overview:'summary', intake:'intake', family:'family', care:'care', team:'team', schedule:'team',
    checkins:'checkins', payer:'payer', home:'home', history:'history', activity:'history', documents:'history' };
  async function route(seg){
    const ref = decodeURIComponent(seg[0] || ''), tab = TAB[String(seg[1] || 'start').toLowerCase()] || 'summary', item = seg[2] ? decodeURIComponent(seg[2]) : null;
    /* wait for the data: a link opened before sign-in finishes loading still lands */
    for(let i = 0; i < 300 && !(typeof DATA !== 'undefined' && Array.isArray(DATA.leads) && DATA.leads.length); i++) await new Promise(r => setTimeout(r, 200));
    let seed = null;
    if(/^A\d+$/.test(ref)) seed = { ax:ref.slice(1) };
    else if(/^L.+/.test(ref)) seed = { lead_id:ref.slice(1) };
    else if(/^J[0-9a-f-]{36}$/i.test(ref)){ try{ const d = await call({ action:'get', journey_id:ref.slice(1) }); const j = d.journey; if(j) seed = j.lead_id && (DATA.leads || []).some(l => String(l.id) === String(j.lead_id)) ? { lead_id:j.lead_id } : j.axiscare_client_id ? { ax:j.axiscare_client_id } : null; }catch(e){} }
    if(!seed || (seed.lead_id && !(DATA.leads || []).some(l => String(l.id) === String(seed.lead_id)))){ ccToast('That link\'s person couldn\'t be found. It may have been archived, or you may not have access.'); return false; }
    CJ.focus = item && tab === 'start' ? item : null;
    await openClient(seed, tab);
    return true;
  }

  /* ── THE MOVE-OVER (483, 2026-10-06): the Getting ready lists and the stage chips read the journeys ──
     One list of every open (and recently active) journey, read once and kept for five minutes. Before staffing shows the
     journeys before the Team stage; First shift shows Team, Ready and First week, and a launch a journey already speaks for
     is not shown twice. The older checklists still show for anyone who has one (nobody new gets one once it's live). */
  const CJL = { at:0, rows:null, loading:false };
  const PRE_TEAM = ['intake', 'prechecks', 'assessment', 'signed', 'axiscare', 'billing', 'schedule'];
  const visible = j => !j.is_test || owner();
  function listRows(){
    if(!live() && !owner()) return [];
    if(!CJL.loading && Date.now() - CJL.at > 5 * 60e3){
      CJL.loading = true;
      call({ action:'list', include_active:true }).then(d => { CJL.rows = (d && d.journeys) || []; CJL.at = Date.now(); CJL.loading = false;
        /* Pause care / End care: who is paused or ended right now (check-in work and the Clients list read these) */
        window.CJ_QUIET = (d && d.quiet) || []; window.CJ_PAUSED = (d && d.paused) || [];
        try{ if(typeof activeTab !== 'undefined'){ if(activeTab === 'soc' && typeof renderSocTab === 'function') renderSocTab(); if(activeTab === 'clientqueue' && typeof cqRedraw === 'function') cqRedraw(); if(activeTab === 'leads' && typeof renderLeads === 'function') renderLeads(); } }catch(e){} })
        .catch(() => { CJL.loading = false; CJL.at = Date.now() - 4 * 60e3; });
    }
    return (CJL.rows || []).filter(visible);
  }
  function journeyFor(o){
    const rows = listRows(); if(!rows.length) return null;
    if(o && o.journey_id) return rows.find(j => j.journey_id === o.journey_id) || null;
    const lid = o && o.lead ? String(o.lead.id) : '', ax = String((o && (o.ax || (o.lead && o.lead.axiscare_client_id) || (o.r && o.r.axiscare_client_id))) || '').trim();
    return rows.find(j => lid && String(j.lead_id || '') === lid) || rows.find(j => ax && String(j.axiscare_client_id || '') === ax) || null;
  }
  /* the stage chip words for a journey (the six stage words the Hub already uses) */
  function stageFor(o){
    if(!live()) return null;
    const j = journeyFor(o); if(!j || j.is_test) return null;
    if(j.status === 'active') return { k:'care', d:'' };
    if(j.status === 'closed') return { k:'past', d:/^Care ended/.test(j.closed_reason || '') ? 'ended care' : 'did not start' };
    /* One Path stage 1: journeys start when a lead is saved, so a lead nobody has talked to yet is still New */
    if((j.stage === 'intake' || j.stage === 'prechecks') && o && o.lead && String(o.lead.status || 'New') === 'New') return { k:'new', d:'' };
    if(j.stage === 'intake' || j.stage === 'prechecks') return { k:'talking', d:j.stage === 'intake' ? 'intake' : 'pre-checks' };
    if(j.stage === 'assessment') return { k:'assessment', d:'' };
    /* CRM plan step A (Samantha 2026-10-15): past the assessment but the family hasn't said yes is still a lead,
       deciding. Calling it 'ready' took them off the Leads board while Starting care waited for the yes. */
    if(o && o.lead && !o.lead.said_yes_at && o.lead.status !== 'Converted') return { k:'assessment', d:'deciding' };
    return { k:'ready', d:PRE_TEAM.indexOf(j.stage) > -1 ? 'before staffing' : 'first shift' };
  }
  function ownsLaunch(c){
    if(!c) return false;
    const ax = String(c.axiscare_client_id || '').trim();
    return listRows().some(j => (j.launch_id && String(j.launch_id) === String(c.id)) || (ax && String(j.axiscare_client_id || '') === ax && j.status !== 'closed'));
  }
  function listBlock(which){
    if(!live() && !owner()) return '';
    const rows = listRows().filter(j => j.status === 'open' && (which === 'before' ? PRE_TEAM.indexOf(j.stage) > -1 : PRE_TEAM.indexOf(j.stage) < 0));
    if(CJL.rows === null) return '<div class="field-note" style="margin:0 0 10px;">Reading the client journeys…</div>';
    const word = which === 'before' ? 'before staffing' : 'at Team, Ready or First week';
    if(!rows.length) return '<div class="cj-list-empty field-note">No client journeys ' + word + ' right now.</div>';
    const st = j => j.stopped ? 'blocked' : (j.next && j.next.status) || 'ready';
    rows.sort((a, b) => ({ attention:0, blocked:1, ready:2, waiting:3 }[st(a)] ?? 4) - ({ attention:0, blocked:1, ready:2, waiting:3 }[st(b)] ?? 4) || String(a.target_start || '9').localeCompare(String(b.target_start || '9')));
    return '<div class="cj-list"><div class="cj-k" style="margin:0 0 6px;">Client journeys ' + word + ' (' + rows.length + ')</div>' + rows.map(j => {
      const n = j.next, s = st(j);
      return '<a class="cj-li cj-li-' + s + '" href="#p/' + esc(j.ref) + '/start' + (n ? '/' + esc(n.key) : '') + '">'
        + '<span class="cj-li-name">' + esc(j.client_name) + (j.is_test ? ' <span class="cj-chip cj-s-exc">TEST</span>' : '') + '</span>'
        + '<span class="cj-chip cj-s-na">' + esc(j.stage_label || j.stage) + '</span>' + chip(j.stopped ? 'blocked' : s)
        + '<span class="cj-li-next">' + (j.stopped ? 'Stopped at: ' : 'Next: ') + esc(n ? n.title : 'nothing open') + (n && n.why ? ' · ' + esc(String(n.why).replace(/\d{4}-\d{2}-\d{2}/g, d => day(d))) : '') + '</span>'
        + '<span class="cj-li-who">' + esc(personName((n && n.owner) || j.assigned_cc)) + (j.target_start ? ' · start ' + esc(day(j.target_start)) : '') + '</span></a>';
    }).join('') + '</div>';
  }
  function listRefresh(){ CJL.at = 0; listRows(); }

  /* ── STARTING CARE (Samantha 2026-10-07: "not across many pages and tabs"): no Getting ready tab once journeys are
     live. Care Coordinators work from My Work (one card per client, like a project) and the client's profile; the
     big picture is the Clients list's "Starting care" group. Older First shift launches no journey speaks for
     (Tommy Mason) show there too until they're finished. ── */
  const leadOf = j => j && j.lead_id && typeof DATA !== 'undefined' ? (DATA.leads || []).find(l => String(l.id) === String(j.lead_id)) || null : null;
  function progressOf(j){
    if(!j) return 0; if(j.status === 'active') return 100;
    if(j.catalog === 'nine') return Math.max(4, Math.round(((j.step_n || 1) - 1) / 9 * 100));
    const i = R.STAGES.indexOf(j.stage); return i < 0 ? 0 : Math.max(4, Math.round(i / (R.STAGES.length - 1) * 100));
  }
  /* the next thing in plain words: what's missing, not the step's name, when the Hub can tell */
  function plainNext(j, it){
    const n = j && j.next;
    if(it && it.card_kind === 'waiting') return 'Waiting on ' + (it.waiting_on || 'someone') + (it.check_back ? ' · back ' + day(it.check_back) : '');
    if(!n) return it ? String(it.title || '').replace(/^(Next|BLOCKED|NEEDS ATTENTION|Waiting): /, '') : 'Nothing open';
    if(j.stopped) return 'Stopped: ' + n.title + (n.why ? ' (' + n.why + ')' : '');
    if(n.key === 'intake.basics'){ const l = leadOf(j);
      if(l){ const has = v => !!String(v == null ? '' : v).trim(), miss = [];
        if(!has((l.client_first_name || '') + (l.client_last_name || ''))) miss.push('name');
        if(!has(l.client_phone || l.phone)) miss.push('phone'); if(!has(l.client_dob)) miss.push('date of birth'); if(!has(l.client_address)) miss.push('home address');
        if(miss.length){ const who = String(l.client_first_name || '').trim(); return 'Add ' + (who ? who + '\'s ' : 'the client\'s ') + (miss.length > 1 ? miss.slice(0, -1).join(', ') + ' and ' + miss[miss.length - 1] : miss[0]); } } }
    if(n.status === 'waiting') return 'Waiting: ' + n.title + (n.why ? ' (' + n.why + ')' : '');
    /* the shifts, as AxisCare has them: "Staff every shift: 2 of 3 still have no caregiver" */
    if(n.shifts && (n.key === 'team.staffed' || n.key === 'sched.axiscare')){ const f = n.shifts;
      if(!f.total) return n.title + ': no shifts in AxisCare yet';
      if(n.key === 'team.staffed' && f.unassigned) return n.title + ': ' + f.unassigned + ' of ' + f.total + ' shift' + (f.total === 1 ? '' : 's') + ' still ' + (f.unassigned === 1 ? 'has' : 'have') + ' no caregiver'; }
    return n.title;
  }
  const PAYER_SHORT = { private:'Private Pay', medicaid:'Medicaid', va:'VA', ltc:'LTC', guide:'GUIDE', other:'Other' };
  /* 2026-10-22 (her: "fix the phone lead no name"): the old AI named callers "(phone lead)" when GoHighLevel had no name,
     and a card made then still carries it. That is no name: show the lead's name if it has one now, else who called and
     their number, else say the name is not on file. (Fill from the call on the lead gives it a real name.) */
  const NO_NAME = /^\s*\(?phone lead\)?\s*$/i;
  function aboutOf(it, j){
    const a = String(it && it.about || '').trim();
    if(a && !NO_NAME.test(a)) return a;
    const l = j ? leadOf(j) : null;
    if(l){
      const client = [l.client_first_name, l.client_last_name].map(x => String(x || '').trim()).filter(x => x && !NO_NAME.test(x)).join(' ');
      if(client) return client;
      const caller = [l.first_name, l.last_name].map(x => String(x || '').trim()).filter(x => x && !NO_NAME.test(x)).join(' ');
      if(caller) return caller + ' (caller)';
      if(String(l.phone || '').trim()) return 'Name not on file · ' + String(l.phone).trim();
    }
    return 'Name not on file';
  }
  /* My Work's card for a client in motion: progress, the next thing in plain words, when, Open */
  function workCard(it, focused){
    const j = journeyFor({ journey_id:it.journey_id }), k = it.card_kind || 'next', pct = progressOf(j);
    const when = k === 'waiting' ? '' : it.start_in != null && it.start_in <= 7 ? (it.start_in < 0 ? 'start date passed' : it.start_in === 0 ? 'starts today' : 'starts in ' + it.start_in + ' day' + (it.start_in === 1 ? '' : 's'))
      : it.due ? (Date.parse(it.due) < Date.now() ? 'late' : 'due ' + new Date(it.due).toLocaleDateString('en-US', { weekday:'short' })) : '';
    const red = k === 'blocked' || k === 'attention' || when === 'late' || when === 'start date passed';
    const what = k === 'blocked' ? 'Blocked: ' + String(it.title || '').replace(/^BLOCKED: /, '') : k === 'attention' ? 'Needs attention: ' + String(it.title || '').replace(/^NEEDS ATTENTION: /, '') : plainNext(j, it);
    return '<div class="wkcard wk-jr wk-jr-' + esc(k) + (focused ? ' focused' : '') + '" data-id="' + esc(it.id) + '">'
      + '<div class="wk-jr-main"><div class="wk-jr-top"><b>' + esc(aboutOf(it, j)) + '</b>' + (it.is_test ? ' <span class="cj-chip cj-s-exc">TEST</span>' : '')
      + (j && j.payer ? ' <span class="wk-jr-pay">' + esc(PAYER_SHORT[j.payer] || j.payer) + '</span>' : j ? ' <span class="wk-jr-pay">Payer not known yet</span>' : '') + '</div>'
      + '<div class="wk-jr-prog"><div class="cj-bar"><i style="width:' + pct + '%"' + (k === 'waiting' ? ' class="cj-bar-wait"' : red ? ' class="cj-bar-stop"' : '') + '></i></div><span>' + esc(j ? j.stage_label || '' : '') + '</span></div>'
      + '<div class="wk-jr-what' + (k === 'waiting' ? ' cj-wait' : red ? ' cj-red' : '') + '">' + esc(what) + (when ? ' <span class="' + (red ? 'cj-red' : 'field-note') + '">· ' + esc(when) + '</span>' : '') + '</div></div>'
      + '<button class="primary" onclick="location.hash=\'' + esc(String(it.link || '').replace(/^#/, '')) + '\'">Open</button></div>';
  }
  /* the Clients list's "Starting care" group: every client being started, one row each */
  function startingRows(){
    /* starting care = the family said yes (the Leads desk hands them over then), or an AxisCare client with no inquiry */
    const js = listRows().filter(j => { if(j.status !== 'open') return false; const l = leadOf(j); return !j.lead_id || !l || !!l.said_yes_at || l.status === 'Converted'; });
    const old = (window.__cqRows || []).filter(c => c && c.status !== 'complete' && !ownsLaunch(c));
    return { js, old, n:js.length + old.length };
  }
  function startingHtml(){
    if(!live()) return '';
    const { js, old } = startingRows();
    if(CJL.rows === null && !(window.GRT && GRT.on())) return '<div class="field-note">Reading who is starting care…</div>';
    if(window.__cqRows === undefined && typeof cqLaunchFor === 'function' && !startingHtml._asked){ startingHtml._asked = true; cqLaunchFor({}).then(() => { try{ if(typeof renderClientsBoard === 'function') renderClientsBoard(); }catch(e){} }); }
    /* AxisCare clients nobody has matched yet ("Who is this?") sit at the top: they used to live on the First shift tab */
    let waitHtml = '';
    if(typeof CQF !== 'undefined' && typeof cqfWaitingHtml === 'function'){
      if(CQF.openCases === undefined && !CQF.loading && typeof cqfLoad === 'function' && !startingHtml._cqf){ startingHtml._cqf = true;
        cqfLoad(window.__cqRows || []).then(() => { try{ if(typeof activeTab !== 'undefined' && activeTab === 'clientsboard' && typeof renderClientsBoard === 'function') renderClientsBoard(); }catch(e){} }); }
      waitHtml = cqfWaitingHtml((window.__cqRows || []).filter(c => c && c.status !== 'complete'));
    }
    /* 2026-11-03 Getting ready as one table (getting-ready-table.js, switch getting_ready_table_live): the same families, one table */
    if(window.GRT && GRT.on()) return waitHtml + GRT.html();
    if(!js.length && !old.length) return waitHtml + '<div class="card" style="padding:16px 18px;color:var(--text-muted);">Nobody is starting care right now. A new client appears here once someone has talked to them.</div>';
    const rank = j => j.catalog === 'nine' ? (j.step_n || 1) / 9 : R.STAGES.indexOf(j.stage) / R.STAGES.length;
    js.sort((a, b) => rank(b) - rank(a) || String(a.client_name).localeCompare(String(b.client_name)));
    const row = (name, href, pct, where, next, who, start, cls) => '<tr class="' + (cls || '') + '"><td><a href="' + href + '" class="cj-sc-name">' + name + '</a></td>'
      + '<td><div class="cj-sc-where"><div class="cj-bar"><i style="width:' + pct + '%"></i></div><span>' + esc(where) + '</span></div></td><td>' + next + '</td><td>' + esc(who) + '</td><td class="field-note">' + esc(start) + '</td></tr>';
    return waitHtml + '<div class="card" style="padding:0;overflow-x:auto;"><table class="cj-sc"><thead><tr><th>Client</th><th>Where</th><th>Next</th><th>Who</th><th>Start</th></tr></thead><tbody>'
      + js.map(j => row(esc(j.client_name) + (j.is_test ? ' <span class="cj-chip cj-s-exc">TEST</span>' : ''), '#p/' + esc(j.ref) + '/start' + (j.next ? '/' + esc(j.next.key) : ''), progressOf(j), j.catalog === 'nine' ? 'Step ' + (j.step_n || 1) + ' of 9 · ' + (j.stage_label || '') : (j.stage_label || j.stage),
          '<span class="' + (j.stopped || (j.next && (j.next.status === 'blocked' || j.next.status === 'attention')) ? 'cj-red' : j.next && j.next.status === 'waiting' ? 'cj-wait' : '') + '">' + esc(plainNext(j)) + '</span>',
          personName((j.next && j.next.owner) || j.assigned_cc), j.target_start ? day(j.target_start) : '')).join('')
      + old.map(c => row(esc(c.client_name), 'javascript:void(0)" data-open-client="' + esc(String(c.axiscare_client_id || '')), 80, 'First week', esc('Finish the older First shift checklist'), c.caregiver_assigned_name ? String(c.caregiver_assigned_name).split(' ')[0] : '', '', 'cj-sc-old')).join('')
      + '</tbody></table></div>';
  }
  /* once journeys are live, the Getting ready tab steps aside: anyone landing there goes to Starting care */
  function navTidy(){
    const on = live();
    document.querySelectorAll('.fpill[data-parent="gettingready"]').forEach(el => { el.style.display = on ? 'none' : ''; });
    if(on && typeof activeTab !== 'undefined' && (activeTab === 'soc' || activeTab === 'clientqueue') && typeof switchTab === 'function'){
      try{ if(typeof CL !== 'undefined') CL.filter = 'Starting care'; }catch(e){}
      switchTab('clientsboard');
    }
  }
  setInterval(() => { navTidy(); try{ if(live() && typeof sb !== 'undefined') listRows(); }catch(e){} }, 1500); setTimeout(navTidy, 50);
  /* a first name for an email, from the Hub's people list (never the email itself) */
  function personName(e){
    const x = lc(e); if(!x) return 'Nobody yet';
    const p = (typeof OPS_PEOPLE !== 'undefined' && OPS_PEOPLE || []).find(q => lc(q.primary_email) === x);
    const n = p ? String(p.full_name || '').split(' ')[0] : x.split('@')[0];
    return n.charAt(0).toUpperCase() + n.slice(1);
  }

  /* ── Settings: the switch, and the routing RULE (which Care Coordinator gets a new client nobody has picked, by payer) ── */
  const CJ_ON = 'Turn on client journeys?\n\nEvery new client\'s start of care runs as one journey on their profile: the next required step, who owns it, and proof on each step. Care Coordinators see their next steps on My Work under Clients in motion. A lead starts its journey once someone has talked to them, and goes to the Care Coordinator for its payer (set in Hub settings, Client journeys). The older Start of Care checklist is no longer offered to anyone new; clients who already have one keep it.\n\nNobody is texted or emailed.';
  const CJ_OFF = 'Turn off client journeys? Journeys stop showing to Care Coordinators and nothing new starts by itself. Every step and its history is kept, and comes back when it is turned on again.';
  const ROUTE_ROWS = [['private', 'Private Pay'], ['va', 'VA Community Care'], ['ltc', 'Long-Term Care Insurance'], ['guide', 'Medicare GUIDE'], ['other', 'Other'], ['unknown', 'Payer not known yet (and any payer with no route)'], ['medicaid', 'Medicaid IHS / HCBS (ending)']];
  function setFill(){
    const box = document.getElementById('cjSet'); if(!box) return;
    const st = (typeof DATA !== 'undefined' && DATA.ops_settings) || {}, on = st.client_journey_live === true, routes = st.client_journey_routing || {};
    const people = (typeof OPS_PEOPLE !== 'undefined' && OPS_PEOPLE || []).filter(p => p.primary_email).sort((a, b) => String(a.full_name).localeCompare(String(b.full_name)));
    const can = owner();
    box.innerHTML = '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:10px;">' + (can ? '<button class="' + (on ? 'secondary' : 'primary') + '" onclick="cjSetToggle(this)">' + (on ? 'Turn off' : 'Turn on') + '</button>' : '')
      + '<span class="field-note" id="cjSetMsg">' + (on ? 'On.' : 'Off: only an owner sees journeys, and only on TEST clients.') + '</span></div>'
      + '<div class="cj-k" style="margin:4px 0 6px;">Who gets a new client nobody has picked</div>'
      + '<div class="cj-kv" style="align-items:center;">' + ROUTE_ROWS.map(([k, label]) => '<dt>' + esc(label) + '</dt><dd><select data-route="' + k + '"' + (can ? '' : ' disabled') + '><option value="">(nobody: the default, then whoever starts it)</option>'
        + people.map(p => '<option value="' + esc(lc(p.primary_email)) + '"' + (lc(routes[k]) === lc(p.primary_email) ? ' selected' : '') + '>' + esc(p.full_name) + '</option>').join('') + '</select></dd>').join('') + '</div>'
      + '<div class="field-note">A lead\'s own coordinator always comes first. A client routed while the payer wasn\'t known moves to that payer\'s person once the payer is answered. Anyone can hand a journey to someone else from its profile.</div>'
      + (can ? '<div style="margin-top:8px;"><button class="secondary" onclick="cjSetRoutes(this)">Save who gets which payer</button> <span class="field-note" id="cjRouteMsg"></span></div>' : '')
      /* STAGE B (2026-10-17): the nine-step Start of Care. The switch is on the Admin page; the preview is here, for owners */
      + '<div class="cj-k" style="margin:16px 0 6px;">Nine-step Start of Care</div>'
      + '<div class="field-note">' + (st.soc_nine_steps_live === true ? 'On. New clients start on the nine steps, and every open journey has moved (or moves on the next check, every few minutes).' : 'Off. Turn it on from Admin, Switches, Clients. Before you do, see where each open client would land.') + '</div>'
      + (can ? '<div style="margin-top:8px;"><button class="secondary" onclick="cjNinePreview(this)">Preview the move</button> <span class="field-note" id="cjNineMsg"></span></div><div id="cjNineList"></div>' : '');
  }
  async function ninePreview(b){
    const box = document.getElementById('cjNineList'), msg = document.getElementById('cjNineMsg'); if(b) b.disabled = true; if(msg) msg.textContent = 'Reading every open journey and AxisCare…';
    let d; try{ d = await call({ action:'place_nine', practice:true }); }catch(e){ d = { error:e.message }; }
    if(b) b.disabled = false;
    if(d.error){ if(msg) msg.textContent = 'Could not preview: ' + d.error; return; }
    const js = d.journeys || []; if(msg) msg.textContent = js.length ? js.length + ' open journey' + (js.length === 1 ? '' : 's') + '. Nothing was changed.' : 'No open journeys to move.';
    if(box) box.innerHTML = js.length ? '<table class="cj-sc" style="margin-top:8px"><thead><tr><th>Client</th><th>Now</th><th>Would land on</th><th>Why</th></tr></thead><tbody>' + js.map(x => '<tr><td>' + esc(x.client) + (x.is_test ? ' <span class="cj-chip cj-s-exc">TEST</span>' : '') + '</td><td>' + esc(x.from || '') + '</td><td>' + esc(x.outcome === 'not_checked' ? 'Not checked (AxisCare did not answer)' : x.to) + '</td><td class="field-note">' + esc(x.why || '') + '</td></tr>').join('') + '</tbody></table>' : '';
  }
  async function setToggle(b){
    const on = !(((typeof DATA !== 'undefined' && DATA.ops_settings) || {}).client_journey_live === true);
    if(!(await ccConfirm(on ? CJ_ON : CJ_OFF))) return;
    if(b) b.disabled = true;
    const out = await tkMerge(m => { m.client_journey_live = on; return ['client journeys ' + (on ? 'ON' : 'OFF')]; }, 'Client journeys');
    if(b) b.disabled = false;
    if(!out.error){ DATA.ops_settings = Object.assign({}, DATA.ops_settings || {}, { client_journey_live:on }); listRefresh(); }
    setFill(); const msg = document.getElementById('cjSetMsg'); if(msg && out.error) msg.textContent = 'Could not save: ' + out.error.message;
  }
  async function setRoutes(b){
    const pick = {}; document.querySelectorAll('#cjSet select[data-route]').forEach(el => { if(el.value) pick[el.dataset.route] = el.value; });
    if(b) b.disabled = true;
    const out = await tkMerge(m => { const was = JSON.stringify(m.client_journey_routing || {}); m.client_journey_routing = pick; return was === JSON.stringify(pick) ? [] : ['who gets which payer: ' + ROUTE_ROWS.filter(([k]) => pick[k]).map(([k, l]) => l + ' to ' + String(pick[k]).split('@')[0]).join(', ')]; }, 'Client journeys');
    if(b) b.disabled = false;
    const msg = document.getElementById('cjRouteMsg');
    if(out.error){ if(msg) msg.textContent = 'Could not save: ' + out.error.message; return; }
    DATA.ops_settings = Object.assign({}, DATA.ops_settings || {}, { client_journey_routing:pick }); if(msg) msg.textContent = '✓ Saved.';
  }


  /* styles (kept with the module) */
  try{ const st = document.createElement('style'); st.textContent = [
    '.cj-head{background:#fff;border:1px solid var(--border);border-radius:12px;padding:12px 14px;margin:0 0 12px}',
    '.cj-meta{font-size:13.5px;color:var(--text-muted);line-height:1.6}.cj-meta b{color:var(--navy)}',
    '.cj-rail{display:flex;flex-wrap:wrap;gap:5px;margin:8px 0 2px}.cj-st{font:600 12px/1 inherit;padding:7px 9px;border-radius:16px;border:1.5px solid var(--border);background:#fff;color:var(--text-muted);cursor:pointer}',
    '.cj-st-done{background:#E3F4F3;border-color:#2E8F8A;color:#1F6F6B}.cj-st-now{background:var(--navy);border-color:var(--navy);color:#fff}.cj-st-stopped{background:#FDECEA;border-color:#B42318;color:#B42318}',
    '.cj-first{border:2px solid #B45309;background:#FFFBEB;border-radius:10px;padding:10px 14px;margin-top:10px}.cj-first .cj-t{font-size:16px}.cj-sc-glow{box-shadow:0 0 0 3px #1F7A8C;transition:box-shadow .3s}',
    '.cj-next{border:2px solid var(--navy);border-radius:10px;padding:12px 14px;margin-top:10px;background:#fff}.cj-next-red{border-color:#B42318}',
    '.cj-k{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--text-muted)}.cj-t{font-size:18px;font-weight:800;color:var(--navy);margin:4px 0 6px;line-height:1.25}',
    '.cj-chip{display:inline-block;font-size:11.5px;font-weight:800;padding:4px 8px;border-radius:5px;vertical-align:1px;white-space:nowrap}',
    '.cj-s-ready{background:#E7EEFC;color:#1E4FB8}.cj-s-wait{background:#FFF4E1;color:#9A6412}.cj-s-block{background:#FDECEA;color:#B42318}.cj-s-attn{background:#B42318;color:#fff}.cj-s-done{background:#E6F4EC;color:#1E7B45}.cj-s-exc{background:#F1EBFB;color:#6B3FB0}.cj-s-na{background:#EEF2F6;color:#5B6B80}',
    '.cj-kv{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:3px 12px;font-size:13.5px;margin:8px 0}.cj-kv dt{color:var(--text-muted)}.cj-kv dd{margin:0}.cj-red{color:#B42318;font-weight:600}.cj-violet{color:#6B3FB0}',
    '.cj-form{margin-top:6px}.cj-field{display:block;font-size:12.5px;font-weight:700;color:var(--navy);margin:8px 0 3px}.cj-form input:not([type=checkbox]),.cj-form select,.cj-form textarea{width:100%;max-width:420px;box-sizing:border-box}',
    '.cj-check{display:flex;gap:8px;align-items:flex-start;font-size:14px;margin:6px 0;cursor:pointer}.cj-check input{width:auto;margin-top:3px}',
    '.cj-files{margin-top:4px}.cj-file{display:inline-block;background:#EEF3F9;border-radius:6px;padding:3px 8px;margin:0 6px 6px 0;font-size:13px}',
    '.cj-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.cj-violet-btn{background:#6B3FB0;color:#fff;border:none;border-radius:8px;padding:8px 12px;font-weight:700;cursor:pointer}',
    '.cj-mode{background:#F6F9FD;border:1px solid var(--border);border-radius:8px;padding:8px 12px;margin-top:10px}.cj-mode-exc{border-color:#6B3FB0}',
    '.cj-err{color:#B42318;font-size:13px;margin-top:6px;font-weight:600}.cj-err:empty{display:none}',
    '.cj-howto{margin-top:10px;font-size:14px}.cj-howto summary{cursor:pointer;font-weight:700;color:var(--teal,#2E8F8A)}.cj-howto ol{margin:6px 0 0;padding-left:20px}',
    '.cj-flash{margin-top:10px;background:#E6F4EC;color:#1E7B45;border-radius:8px;padding:8px 12px;font-weight:700;font-size:14px}.cj-flash-stop{background:#FDECEA;color:#B42318}',
    '.cj-also,.cj-coming{margin-top:8px;font-size:13.5px}.cj-coming{color:var(--text-muted)}',
    '.cj-card{background:#fff;border:1px solid var(--border);border-radius:12px;padding:12px 14px;margin:0 0 12px}.cj-start{display:flex;gap:12px;align-items:center;flex-wrap:wrap;justify-content:space-between}',
    '.cj-full{background:#fff;border:1px solid var(--border);border-radius:12px;padding:12px 14px;margin:0 0 12px}.cj-full-top{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:6px}',
    '.cj-stage{margin-top:10px}.cj-stage-h{font-size:12px;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:var(--navy);margin-bottom:4px}',
    '.cj-row{border-top:1px solid var(--border)}.cj-row-h{display:flex;gap:10px;align-items:flex-start;width:100%;text-align:left;background:none;border:none;padding:8px 2px;cursor:pointer;font:inherit;color:inherit}',
    '.cj-row-later .cj-row-h{opacity:.55}.cj-row-t{flex:1;min-width:0;font-weight:700;font-size:14px}.cj-row-s{display:block;font-weight:400;font-size:12.5px;color:var(--text-muted)}',
    '.cj-ic{flex:0 0 22px;height:22px;border-radius:50%;font-size:12px;font-weight:800;line-height:22px;text-align:center;background:#EEF2F6;color:#5B6B80}',
    '.cj-ic-complete{background:#E6F4EC;color:#1E7B45}.cj-ic-ready{background:#E7EEFC;color:#1E4FB8}.cj-ic-blocked,.cj-ic-attention{background:#FDECEA;color:#B42318}.cj-ic-waiting{background:#FFF4E1;color:#9A6412}.cj-ic-exception{background:#F1EBFB;color:#6B3FB0}',
    '.cj-row-body{padding:0 0 10px 32px}.cj-hist{margin-top:8px;font-size:13px}.cj-ev{padding:3px 0;border-top:1px dashed var(--border)}',
    '.cj-done-all{border-color:#2E8F8A}',
    '.cj-meta{font-size:15px;color:var(--text)}.cj-prog{display:flex;align-items:center;gap:10px;margin:10px 0 4px}.cj-bar{flex:1;height:8px;background:#EEF2F6;border-radius:99px;overflow:hidden}.cj-bar i{display:block;height:100%;background:var(--navy)}.cj-bar i.cj-bar-stop{background:#B42318}.cj-prog-t{font-size:13px;color:var(--text-muted);white-space:nowrap}',
    '.cj-simple .cj-line{font-size:13.5px;color:var(--text-muted)}.cj-wait{color:#9A6412;font-weight:600}.cj-say{font-size:15px;margin:2px 0 8px}',
    '.cj-need{list-style:none;padding:0;margin:4px 0 6px;font-size:15px}.cj-need li{display:flex;align-items:center;gap:10px;padding:4px 0;max-width:420px}.cj-need li.ok{color:var(--text-muted)}.cj-dot{flex:0 0 20px;height:20px;border-radius:50%;border:1.5px solid #B8C2CF;font-size:12px;line-height:18px;text-align:center;color:#1E7B45}.cj-need li.ok .cj-dot{border-color:#1E7B45;background:#E6F4EC}.cj-add{margin-left:auto;padding:4px 12px}',
    '.cj-meta .linklike{font-size:inherit;font-weight:700}.cj-contact{display:flex;flex-wrap:wrap;align-items:center;gap:6px 16px;font-size:14px;margin-bottom:6px}.cj-contact a{font-weight:600}.cj-mail{color:var(--text-muted)}.cj-status{margin-left:auto;width:auto;font-weight:600;font-size:13px;padding:4px 8px}',
    '.cj-every{display:flex;flex-wrap:wrap;gap:6px 16px;border-top:1px solid var(--border);padding-top:10px;margin-top:12px}.cj-every .linklike{font-size:13.5px}.cj-quiet{color:var(--text-muted)!important}',
    '.wk-jr{display:flex;gap:14px;align-items:center;padding:12px 15px;margin-bottom:8px}.wk-jr-main{flex:1;min-width:0}.wk-jr-top b{font-size:15.5px;color:var(--navy)}.wk-jr-pay{font-size:12.5px;color:var(--text-muted);margin-left:6px}',
    '.wk-jr-prog{display:flex;align-items:center;gap:8px;margin:6px 0 4px;max-width:340px}.wk-jr-prog .cj-bar{height:6px}.wk-jr-prog span{font-size:12px;color:var(--text-muted);white-space:nowrap}.wk-jr-what{font-size:14.5px}.cj-bar i.cj-bar-wait{background:#C98A1B}',
    '.cj-sc{width:100%;border-collapse:collapse;font-size:13.5px;min-width:640px}.cj-sc th{text-align:left;padding:8px 10px;font-size:11px;color:var(--text-muted);text-transform:uppercase;letter-spacing:.05em;background:var(--bg)}.cj-sc td{padding:9px 10px;border-top:1px solid var(--border);vertical-align:middle}',
    '.cj-sc-name{font-weight:700;color:var(--navy)}.cj-sc-where{display:flex;align-items:center;gap:8px;min-width:150px}.cj-sc-where .cj-bar{height:6px;max-width:90px}.cj-sc-where span{font-size:12.5px;color:var(--text-muted);white-space:nowrap}.cj-sc-old td{background:#FBFAF7}',
    '.cj-path{background:#fff;border:1px solid var(--border);border-radius:12px;padding:10px 12px;margin:0 0 12px}.cj-path-bar{display:flex;gap:4px;flex-wrap:wrap}',
    '.cj-path-w{flex:1 1 90px;text-align:center;font-size:12.5px;font-weight:700;padding:5px 4px;border-radius:7px;background:#F6F7F9;color:#7A8899}.cj-path-w small{font-weight:600;opacity:.85}',
    '.cj-path-done{background:#E6F4EC;color:#1E7B45}.cj-path-now{background:var(--navy);color:#fff}.cj-path-past{background:#F1F5F9;color:#64748B}',
    '.cj-path-tracks{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-top:10px}',
    '.cj-path-t{display:flex;flex-direction:column;gap:2px;text-align:left;background:#FAFBFC;border:1px solid var(--border);border-radius:8px;padding:8px 10px;cursor:pointer;font:inherit;color:inherit}.cj-path-t:disabled{cursor:default}',
    '.cj-path-tl{font-size:12px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:var(--navy)}.cj-path-tl small{font-weight:600;color:var(--text-muted);text-transform:none;letter-spacing:0}',
    '.cj-path-tx{font-size:13px;font-weight:700}.cj-path-tx small{font-weight:600}.cj-path-te{font-size:12px;color:var(--text-muted)}',
    '@media (max-width:720px){.wk-jr{flex-wrap:wrap}.wk-jr button.primary{width:100%;min-height:44px}}',
    '.cj-shifts{margin:2px 0 8px}.cj-shifts-n{font-size:15px;margin-bottom:6px}.cj-shifts .cj-bar{max-width:320px;height:7px;margin-bottom:6px}.cj-shifts .cj-dot{border-color:#C98A1B}',
    '.cj-menu{display:flex;flex-wrap:wrap;gap:6px;width:100%;padding:8px;background:#F6F9FD;border-radius:8px}',
    '.cj-list{margin:0 0 14px}.cj-list-empty{margin:0 0 12px}.cj-li{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;background:#fff;border:1px solid var(--border);border-left:5px solid #1E4FB8;border-radius:10px;padding:10px 12px;margin-bottom:8px;color:inherit;text-decoration:none}',
    '.cj-li-blocked,.cj-li-attention{border-left-color:#B42318}.cj-li-waiting{border-left-color:#9A6412}.cj-li-name{font-weight:800;color:var(--navy)}.cj-li-next{flex:1 1 240px;min-width:0;font-size:13.5px}.cj-li-who{font-size:12.5px;color:var(--text-muted)}',
    '.wk-jr{border-left:5px solid #1E4FB8}.wk-jr-blocked{border-left-color:#B42318}.wk-jr-attention{border-left-color:#B42318;background:#FFF6F5}.wk-jr-waiting{border-left-color:#9A6412}',
    '@media (max-width:720px){.cj-head,.cj-full{border-radius:0;margin-left:-4px;margin-right:-4px}.cj-t{font-size:20px}.cj-actions button{min-height:44px;flex:1 1 auto}.cj-form input:not([type=checkbox]),.cj-form select{font-size:16px;min-height:44px;max-width:none}.cj-row-body{padding-left:0}}'
  ].join(''); document.head.appendChild(st); }catch(e){}
  Object.assign(window, { cjTableRows:() => ({ rows:listRows(), loaded:CJL.rows !== null || (!live() && !owner()) }), cjPathOpen:pathOpen, cjAutoOpen:autoOpen, cjDrawPath:drawPath, cjWorkCard:workCard, cjStartingHtml:startingHtml, cjStartingCount:() => live() ? startingRows().n + (typeof cqfWaitingList === 'function' ? cqfWaitingList((window.__cqRows || []).filter(c => c && c.status !== 'complete')).length : 0) : 0, cjNavTidy:navTidy, cjOld:oldCard, cjMore:() => { CJ.more = !CJ.more; if(!CJ.more) CJ.mode = null; render(); }, cjHasJourney:hasJourney, cjSetFill:setFill, cjSetToggle:setToggle, cjSetRoutes:setRoutes, cjListBlock:listBlock, cjStageFor:stageFor, cjOwnsLaunch:ownsLaunch, cjListRefresh:listRefresh, cjJourneyFor:journeyFor, cjMountProfile:mountProfile, cjPick:pick, cjShowStage:showStage, cjFilter:filter, cjEditStart:editStart, cjSyncStart:syncStart, cjOneFor:oneFor, cjAssignCc:assignCc, cjRoute:route, cjSaidYes:saidYes, cjUndoYes:undoYes, cjCall:call, CJ_STATE:CJ });
})();
