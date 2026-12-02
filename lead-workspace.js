/* =====================================================================================================================
   THE LEAD WORKSPACE (screen 2 of her Leads design, 2026-10-07; mockup https://claude.ai/artifact/Q4TtPPMhwWTNxUdJTWiyXA).
   The profile's Overview while a family has not said yes: the five steps with dates, ONE next card in the urgency colour
   with the one task, a script line for that moment and the outcome buttons, what we know (red only where the next stage
   needs it), everything that happened, and a right rail (coming up, contacts, can we staff it, everything else as links).
   Draws only what lead-rules.js decides (boardRow, steps, timeline, scriptFor, staffingLook): the board and this page
   can never disagree. Every button reuses what the Hub already has (the office line, the log-call pop-up, the follow-up
   pop-up, the booking, the one status writer, the yes). Nothing here contacts the family by itself: the text box sends
   only what a person typed, as that person. Once they say yes, the client journey card takes over and this steps aside.
   ===================================================================================================================== */
(function(){
  'use strict';
  const esc = s => (typeof escapeHtmlComms === 'function' ? escapeHtmlComms(String(s == null ? '' : s)) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c])));
  const R = () => window.LeadRules;
  const TONE = { red:['#DC2626', '#B91C1C', 'Next · now'], amber:['#D97706', '#B45309', 'Next · now'], green:['#15803D', '#15803D', 'Next · now'], navy:['var(--navy)', 'var(--navy)', 'Next · scheduled'], muted:['#9A9388', '#6E6559', 'Waiting'] };
  const first = n => String(n || '').trim().split(/\s+/)[0] || '';
  const lead = () => (typeof CP !== 'undefined' && CP.lead) || null;
  const q = v => JSON.stringify(String(v)).replace(/"/g, '&quot;');

  /* the workspace speaks for a family from the inquiry until the yes (or while they are lost); after that the journey does */
  function active(){
    const l = lead(); if(!l || !R()) return false;
    if(typeof CP !== 'undefined' && CP.ax) return false;
    if(l.said_yes_at || String(l.status || '') === 'Converted' || l.soc) return false;
    return true;
  }
  function names(){ const o = {}; (typeof OPS_PEOPLE !== 'undefined' && OPS_PEOPLE || []).forEach(p => { if(p && p.primary_email) o[String(p.primary_email).toLowerCase()] = p.full_name || ''; }); return o; }
  function ctxFor(l){
    const st = (typeof ccLeadStage === 'function') ? ccLeadStage(l) : { k:'new' };
    const base = (window.LeadsBoard && LeadsBoard.ctxFor) ? LeadsBoard.ctxFor(l, st) : { hours:R().responseHours(DATA.ops_settings || {}), stage:'new', assessments:[] };
    const me = (typeof ccActor === 'function') ? ccActor() : { name:'' };
    return Object.assign(base, { now:new Date().toISOString(), today:R().ymd(new Date()), names:names(), me:me.name || '', scripts:(DATA.ops_settings || {}).lead_scripts || {}, st });
  }
  function people(){
    const byAx = {}; (DATA.caregivers || []).forEach(g => { if(g && g.axiscare_id) byAx[String(g.axiscare_id)] = g; });
    return (DATA.caregiver_availability || []).map(a => { const g = byAx[String(a.axiscare_id || '')]; return { name:a.name, town:(g && g.city) || '', windows:a.windows || {} }; });
  }
  /* the command box keeps only what the workspace doesn't say (learned from a call, open items); empty, it goes too */
  function trim(){
    const cmd = document.getElementById('cpCommand'); if(!cmd) return;
    const has = ['cpcLearned', 'cp_open_now'].some(id => { const e = document.getElementById(id); return e && e.innerText.trim(); });
    cmd.style.display = (active() && !has) ? 'none' : '';
  }
  /* 2026-11-23 (her approved mockup 1nPX3KE4umygkdu3VEtoHW): the simpler lead page, while the simpler Leads list shows
     (leads-groups.js): 4 tabs until the yes, one Next box in the list's words, What we know once (the Basics card). */
  function simpler(){ return !!(window.LeadGroups && LeadGroups.showing(DATA.ops_settings || {}, typeof ccIsOwner === 'function' && ccIsOwner())); }
  const LEAD_TABS = { summary:'', history:'Calls & texts', care:'Care details', payer:'' };
  function leadMode(on){
    const tabs = document.getElementById('cpTabs'), top = document.getElementById('cpTop');
    if(top) top.classList.toggle('lg-lead', on);
    if(!tabs) return;
    tabs.classList.toggle('lg-lead', on);
    tabs.querySelectorAll('.cp-tab').forEach(b => {
      const k = b.dataset.cp, word = LEAD_TABS[k];
      if(on && word){ if(!b.dataset.word) b.dataset.word = b.textContent; b.textContent = word; }
      else if(b.dataset.word){ b.textContent = b.dataset.word; delete b.dataset.word; }
    });
    if(!document.getElementById('lgLeadCss')){ const st = document.createElement('style'); st.id = 'lgLeadCss';
      st.textContent = '#cpTabs.lg-lead .cp-tab:not([data-cp="summary"]):not([data-cp="history"]):not([data-cp="care"]):not([data-cp="payer"]){display:none!important;}#cpTop.lg-lead .pt-next{display:none!important;}';
      document.head.appendChild(st); }
  }
  function hide(ids, on){ ids.forEach(id => { const el = document.getElementById(id); if(el) el.style.display = on ? 'none' : ''; }); }

  /* ── drawing ── */
  function btn(l, a, primary){
    const k = a.kind, id = esc(l.id), cls = primary ? 'lb-btn lb-btn-primary' : 'lb-btn';
    if(k === 'call'){ if(!l.phone) return '<span class="lb-btn lb-btn-dim" title="No phone number on the inquiry">No phone</span>';
      return '<a class="' + cls + '" href="#" role="button" data-oc-phone="' + esc(l.phone) + '"' + (l.email ? ' data-oc-email="' + esc(l.email) + '"' : '') + ' title="Call from the office line">Call from the office line</a>'; }
    if(k === 'draft') return '<button class="' + cls + '" onclick="lbDraft(\'' + id + '\', \'' + esc(a.id) + '\')">' + esc(a.label) + '</button>';
    if(k === 'text') return '<button class="' + cls + '" onclick="lwText(this)">' + esc(a.label) + '</button>';
    const fn = { log:'lwLog', followup:'lwFollowUp', schedule:'lwSchedule', open_asmt:'lwOpenAsmt', open:'lwFollowUp', dsds:'lwDsds' }[k];
    return fn ? '<button class="' + cls + '" onclick="' + fn + '(this)">' + esc(k === 'open' ? 'Move the check-back' : a.label) + '</button>' : '';
  }
  function stepsHtml(st){
    const C = { done:['#E7F6EC', '#BFE6CC', '#1F7A4D', '✓ '], now:['#FDF3E3', '#F3DDB3', '#A8660E', '● '], todo:['#fff', 'var(--border)', '#8a7f70', ''] };
    return '<div class="lw-steps">' + st.map(s => { const c = C[s.state]; return '<div class="lw-step" style="background:' + c[0] + ';border:1px ' + (s.state === 'todo' ? 'dashed' : 'solid') + ' ' + c[1] + ';"><div class="lw-step-k" style="color:' + c[2] + ';">' + c[3] + esc(s.label) + '</div><div class="lw-step-w" style="color:' + c[2] + ';">' + esc(s.words) + '</div></div>'; }).join('') + '</div>';
  }
  function fact(label, value, miss, tab){
    const v = value ? esc(value) : (miss ? '<span class="lw-miss">' + esc(miss) + '</span>' : '<span class="field-note">not asked yet</span>');
    return '<div class="lw-fact"' + (tab ? ' role="button" tabindex="0" onclick="cpShowTab(\'' + tab + '\');window.scrollTo(0,0)"' : '') + '><div class="lw-fact-k">' + esc(label) + '</div><div class="lw-fact-v">' + v + '</div></div>';
  }
  function knowHtml(l, ctx, r){
    const RR = R(), miss = {}; RR.missing(l, ctx.stage).forEach(m => { miss[m.key] = m.short; });
    const client = !l.client_name_not_provided ? ((l.client_first_name || '') + ' ' + (l.client_last_name || '')).trim() : '';
    const age = (typeof cpxAge === 'function') ? cpxAge(l.client_dob) : null;
    const caller = ((l.first_name || '') + ' ' + (l.last_name || '')).trim();
    const pay = l.funding_source ? (ctx.payer_label || RR.PAYER_WORDS[l.funding_source] || l.funding_source) + (l.price_quoted ? ' · quoted' + (l.quoted_price_amount ? ' ' + l.quoted_price_amount : '') : (l.funding_source === 'private' ? ' · no price quoted yet' : '')) : '';
    const care = (typeof cpxCareChips === 'function' ? cpxCareChips(l) : []).map(c => c.t);
    const needs = (Array.isArray(l.needs) ? l.needs : []).map(k => (typeof LPI_L !== 'undefined' && LPI_L.needs[k]) || k);
    const src = [l.source, ctx.referral].filter(Boolean).join(' · ') + (l.created_at ? ' · ' + RR.cameInWords(l.created_at, ctx.now).replace(/^came in /, '') : '');
    return '<div class="card lw-card"><div class="lw-head"><b>What we know</b><span class="field-note">red = needed before the next stage</span><span style="flex:1;"></span>'+(window.CallLead&&l.ghl_contact_id?'<button class="linklike" style="margin-right:12px;" onclick="CallLead.fillFromLead(lpLead.id,this)">Fill from the call</button>':'')+'<button class="linklike" onclick="openLeadModal(lpLead.id)">Edit the inquiry</button></div>'
      + '<div class="lw-facts">'
      + fact('Who needs care', client ? client + (age ? ', ' + age : '') + (RR.whyCalled(l) ? ' · ' + RR.whyCalled(l) : '') : '', miss.client || miss.why, 'intake')
      + fact('Decision-maker', caller ? caller + (l.relationship ? ' (' + l.relationship + ')' : '') + (l.phone ? ' · ' + l.phone : '') + (l.email ? ' · ' + l.email : '') : '', '', 'family')
      + fact('Wants to start', RR.desiredStartWords(l, ctx.today), miss.start, 'intake')
      + fact('Schedule', RR.scheduleWords(l), miss.schedule, 'intake')
      + fact('Payer', pay, miss.payer, 'payer')
      + programsFact(l, miss)
      + fact('Where', [l.client_address, l.client_city].filter(Boolean).join(', '), miss.town, 'intake')
      + fact('Needs and safety', care.concat(needs).join(' · '), '', 'care')
      + fact('Came from', src, '', '')
      + '</div></div>';
  }
  /* the five program questions (Samantha 2026-11-11): asked on the Payer tab, needed before an assessment */
  function programsFact(l, miss){
    const RR = R(); if(!RR.PROGRAM_QS) return '';
    const n = RR.programsAsked(l), total = RR.PROGRAM_QS.length;
    if(n === total) return fact('Program questions', 'All 5 asked', '', 'payer');
    return fact('Program questions', miss.programs ? '' : (n ? n + ' of 5 asked' : ''), miss.programs ? n + ' of 5 asked' : '', 'payer');
  }
  function hintsHtml(l){
    const RR = R(); if(!RR.programHints) return '';
    const hs = RR.programHints(l); if(!hs.length) return '';
    return '<div class="card lw-card" id="lwHints"><div class="lw-head"><b>Programs to look at</b><span class="field-note">from the five program questions. You decide; nothing changes who pays.</span></div>'
      + hs.map(h => '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:8px 0;border-top:1px solid var(--border);"><div style="flex:1;min-width:220px;font-size:13.5px;"><b>' + esc(h.title) + ':</b> ' + esc(h.text) + '</div>'
        + '<button class="lb-btn" onclick="ccOpenRef(' + q(h.ref) + ')">Open on Payors &amp; Programs</button>'
        + '<button class="linklike" style="font-size:12.5px;" onclick="lwHintDismiss(' + q(h.key) + ', this)">Not for them</button></div>').join('')
      + '</div>';
  }
  window.lwHintDismiss = async function(key, btn){
    const l = lead(); if(!l || typeof persist !== 'function') return;
    if(btn) btn.disabled = true;
    const pc = Object.assign({}, l.program_check || {}); pc.dismissed = Object.assign({}, pc.dismissed || {}); pc.dismissed[key] = true;
    l.program_check = pc;
    try{ await persist('leads', l); }catch(e){ if(btn) btn.disabled = false; if(typeof ccToast === 'function') ccToast('Could not save: ' + (e && e.message || e)); else alert('Could not save'); return; }
    const card = document.getElementById('lwHints'); if(card){ const tmp = document.createElement('div'); tmp.innerHTML = hintsHtml(l); card.replaceWith(tmp.firstChild || document.createTextNode('')); }
  };
  /* 2026-11-23 (her ask: "need easy way to put in notes about lead and attach other contacts as family or friend and who
     referred"): one card under the Next box. A note goes into the same log the timeline reads; a person goes onto the
     family's People involved (the Journey's own record_person door, nothing texted); who referred is the lead's referrer. */
  const QK = { open:'' };
  function quickHtml(l, ctx){
    const notes = (Array.isArray(l.comm_log) ? l.comm_log : []).filter(c => c && c.kind === 'note' && c.body).slice(-3).reverse();
    const fmt = iso => { try{ const c = R().chicago(iso); return R().dayWords(c.ymd, ctx.today).replace(/^\w/, ch => ch.toUpperCase()); }catch(e){ return ''; } };
    const who = e => String(e || '').split('@')[0].replace(/^\w/, c => c.toUpperCase());
    const ref = l.referrer || {}, org = l.referral_org_id ? (DATA.referral_orgs || []).find(o => o.id === l.referral_org_id) : null;
    const refWords = [ref.name, ref.phone, ref.email].filter(Boolean).join(' · ') + (org ? (ref.name ? ' from ' : '') + org.name : '');
    const rel = ['Family', 'Friend', 'Neighbor', 'Doctor or nurse', 'Social worker', 'Other'];
    return '<div class="card lw-card lwq" id="lwQuick">'
      + '<div class="lwq-sec"><b>Notes</b><div class="lwq-note"><textarea id="lwqNote" rows="2" placeholder="Type a note about this family. It saves to their history with your name."></textarea><button class="lb-btn lb-btn-primary" onclick="lwqNote(this)">Save note</button></div>'
      + (notes.length ? '<div class="lwq-list">' + notes.map(n => '<div><span class="field-note">' + esc(fmt(n.at)) + ' · ' + esc(who(n.by)) + '</span> ' + esc(n.body) + '</div>').join('') + '</div>' : '') + '</div>'
      + '<div class="lwq-sec"><b>People</b><div id="lwqPeople" class="lwq-list"><span class="field-note">Loading…</span></div>'
      + (QK.open === 'person' ? '<div class="lwq-form"><input id="lwqPName" placeholder="Name"><input id="lwqPPhone" placeholder="Phone (optional)" inputmode="tel"><select id="lwqPRel">' + rel.map(r => '<option>' + r + '</option>').join('') + '</select><input id="lwqPHow" placeholder="How they\'re related, e.g. daughter (optional)"><button class="lb-btn lb-btn-primary" onclick="lwqPerson(this)">Add</button><button class="linklike" onclick="lwqOpen(\'\')">Cancel</button></div>'
        : '<button class="linklike" onclick="lwqOpen(\'person\')">+ Add a family member or friend</button>') + '</div>'
      + '<div class="lwq-sec"><b>How they came in</b><div>' + esc(window.LeadGroups ? LeadGroups.cameWords(l, ctx.today) || 'Not recorded' : (l.source || 'Not recorded')) + '</div>'
      + (window.HeardAbout ? '<div class="lwq-heard"><span class="field-note"' + (l.heard_about ? '' : ' style="color:#A35A00;font-weight:700;"') + '>' + (l.heard_about ? 'How they heard about us:' : 'Ask them: how did you hear about us?') + '</span> ' + HeardAbout.OPTIONS.map(o => '<button class="lb-btn' + (l.heard_about === o[0] ? ' lb-btn-primary' : '') + '" onclick="lgSaveHeard(\'' + esc(l.id) + '\', \'' + o[0] + '\')">' + esc(o[1]) + '</button>').join('') + '</div>' : '') + '</div>'
      + '<div class="lwq-sec"><b>Who referred them</b>'
      + (QK.open === 'ref' ? '<div class="lwq-form"><input id="lwqRName" placeholder="Name" value="' + esc(ref.name || '') + '"><input id="lwqRPhone" placeholder="Phone (optional)" inputmode="tel" value="' + esc(ref.phone || '') + '"><input id="lwqREmail" placeholder="Email (optional)" value="' + esc(ref.email || '') + '"><button class="lb-btn lb-btn-primary" onclick="lwqRef(this)">Save</button><button class="linklike" onclick="lwqOpen(\'\')">Cancel</button></div>'
        : '<div>' + (refWords ? esc(refWords) + ' <button class="linklike" onclick="lwqOpen(\'ref\')">change</button>' : '<span class="field-note">' + esc(l.source ? 'Came in from ' + String(l.source).toLowerCase() + '.' : 'Not recorded.') + '</span> <button class="linklike" onclick="lwqOpen(\'ref\')">+ Add who referred them</button>') + '</div>')
      + '</div>'
      + '<div class="lwq-sec" style="border-top:1px solid var(--border);padding-top:8px;"><span class="field-note">Not a real family (a sales call, a wrong number)? <button class="linklike" onclick="lpMarkSpam(\'' + esc(l.id) + '\', this)">Mark as spam</button>. It leaves every list and count, and is never contacted.</span></div>'
      + '</div>';
  }
  async function quickPeople(l){
    const box = document.getElementById('lwqPeople'); if(!box) return;
    const caller = ((l.first_name || '') + ' ' + (l.last_name || '')).trim();
    let b = null; try{ b = typeof lpiLoadBegan === 'function' ? await lpiLoadBegan(l) : null; }catch(e){}
    const el = document.getElementById('lwqPeople'); if(!el) return;
    const ppl = ((b && b.people) || []).filter(p => p && p.name);
    const rows = (caller ? ['<div><b>' + esc(caller) + '</b>' + (l.relationship ? ' · ' + esc(l.relationship) : '') + (l.phone ? ' · ' + esc(l.phone) : '') + ' <span class="field-note">called us</span></div>'] : [])
      .concat(ppl.filter(p => String(p.name).trim().toLowerCase() !== caller.toLowerCase()).map(p => '<div><b>' + esc(p.name) + '</b>' + (p.relationship ? ' · ' + esc(p.relationship) : '') + (p.phone ? ' · ' + esc(p.phone) : '') + '</div>'));
    el.innerHTML = rows.length ? rows.join('') : '<span class="field-note">Nobody yet.</span>';
  }
  function lwqOpen(k){ QK.open = k || ''; render(); setTimeout(() => { const f = document.querySelector('#lwQuick .lwq-form input'); if(f) f.focus(); }, 0); }
  async function lwqNote(b){
    const l = lead(), inp = document.getElementById('lwqNote'); if(!l || !inp) return;
    const body = inp.value.trim(); if(!body){ inp.focus(); return; }
    if(b) b.disabled = true;
    const a = (typeof ccActor === 'function') ? ccActor() : { email:'' };
    l.comm_log = Array.isArray(l.comm_log) ? l.comm_log : []; l.comm_log.push({ body, at:new Date().toISOString(), by:a.email, kind:'note' });
    await persist('leads', l); if(typeof ccToast === 'function') ccToast('Note saved.'); render();
  }
  async function lwqPerson(b){
    const l = lead(); if(!l) return;
    const v = id => String((document.getElementById(id) || {}).value || '').trim();
    const name = v('lwqPName'); if(!name){ const f = document.getElementById('lwqPName'); if(f) f.focus(); return; }
    const relationship = [v('lwqPRel'), v('lwqPHow')].filter(Boolean).join(': ');
    if(b) b.disabled = true;
    let began = null; try{ if(typeof LPI !== 'undefined' && LPI.began) delete LPI.began[l.id]; began = await lpiLoadBegan(l); }catch(e){}
    if(!began || !began.ep){ if(b) b.disabled = false; alert('This family\'s record is not open yet, so people can\'t be added here. Try again in a minute.'); return; }
    let res; try{ res = await lpfCall({ action:'record_person', episode_id:began.ep, is_caller:false, change_kind:'first', person_key:null, supersedes_row_id:null, name, relationship:relationship || null,
      organization:null, roles:[], phone:v('lwqPPhone') || null, email:null, reach_way:null, reach_time:null, permission:'not_asked', permission_asked_by:null, permission_asked_at:null, reason:null }); }catch(e){ res = { error:String((e && e.message) || e) }; }
    if(!res || res.outcome !== 'recorded'){ if(b) b.disabled = false; alert('Not added: ' + ((res && (res.message || res.reason || res.error)) || 'no answer')); return; }
    try{ if(typeof LPI !== 'undefined' && LPI.began) delete LPI.began[l.id]; }catch(e){}
    QK.open = ''; if(typeof ccToast === 'function') ccToast(name + ' added. Nothing was sent to them.'); render();
  }
  async function lwqRef(b){
    const l = lead(); if(!l) return;
    const v = id => String((document.getElementById(id) || {}).value || '').trim();
    l.referrer = Object.assign({}, l.referrer || {}, { name:v('lwqRName'), phone:v('lwqRPhone'), email:v('lwqREmail') });
    if(b) b.disabled = true; await persist('leads', l); QK.open = ''; if(typeof ccToast === 'function') ccToast('Saved who referred them.'); render();
  }
  function timelineHtml(l, ctx){
    const items = R().timeline(l, ctx), fmt = iso => { const c = R().chicago(iso); return (c.ymd === ctx.today ? 'Today' : R().dayWords(c.ymd, ctx.today).replace(/^\w/, ch => ch.toUpperCase())) + ' ' + R().clockWords(iso); };
    const K = { family:'lw-tl-family', talked:'lw-tl-talked', try:'', sent:'', auto:'lw-tl-auto', clock:'lw-tl-auto', inquiry:'', note:'lw-tl-note', promise:'', stage:'lw-tl-stage' };
    return '<div class="card lw-card"><div class="lw-head"><b>What happened</b><span class="field-note">every call, text, email, automatic message and change, newest first</span></div>'
      + '<div class="lw-tl">' + (items.length ? items.map(it => '<div class="lw-tl-row ' + (K[it.kind] || '') + '"><div class="lw-tl-when">' + esc(fmt(it.at)) + '</div><div><b>' + esc(it.text) + '</b>' + (it.sub ? ' <span class="field-note">' + (it.kind === 'family' || it.kind === 'sent' ? '"' + esc(it.sub) + '"' : esc(it.sub)) + '</span>' : '') + '</div></div>').join('') : '<div class="field-note">Nothing yet.</div>') + '</div>'
      + '<div class="lw-note"><input id="lwNoteIn" placeholder="Add a note (a call goes through Log a call, so it counts)" onkeydown="if(event.key===\'Enter\')lwNote()"><button class="lb-btn" onclick="lwNote()">Add</button></div></div>';
  }
  function railHtml(l, ctx, r, simple){
    const RR = R(), nx = RR.leadNext(l, ctx.now), asm = (ctx.assessments || []).filter(a => a && a.status === 'Scheduled' && a.visit_date && a.visit_date >= ctx.today).sort((a, b) => a.visit_date.localeCompare(b.visit_date))[0];
    const up = [];
    if(nx) up.push('<div><b>' + esc(RR.dayWords(nx.day, ctx.today).replace(/^\w/, c => c.toUpperCase())) + (nx.kind === 'promise' || nx.timed ? ' ' + esc(RR.clockWords(nx.at)) : '') + '</b> · ' + esc(RR.nextWords(nx, ctx.now)) + '</div>');
    if(asm) up.push('<div><b>' + esc(RR.dayWords(asm.visit_date, ctx.today).replace(/^\w/, c => c.toUpperCase())) + '</b> · assessment at the home</div>');
    if(ctx.journey_next) up.push('<div><b>Journey</b> · ' + esc(ctx.journey_next.title) + '</div>');
    const cn = !nx ? RR.cadenceNext(l, ctx) : null;
    if(cn) up.push('<div class="field-note"><b>Suggested</b> · ' + esc(cn.words) + (cn.day ? ' · <a href="javascript:void(0)" onclick="lwFollowUp(this)">set it</a>' : '') + '</div>');
    const org = l.referral_org_id ? (DATA.referral_orgs || []).find(o => o.id === l.referral_org_id) : null;
    const caller = ((l.first_name || '') + ' ' + (l.last_name || '')).trim(), client = !l.client_name_not_provided ? ((l.client_first_name || '') + ' ' + (l.client_last_name || '')).trim() : '';
    const tel = (p, e) => p ? '<a href="#" data-oc-phone="' + esc(p) + '"' + (e ? ' data-oc-email="' + esc(e) + '"' : '') + ' title="Call from the office line">' + esc(p) + '</a>' : '';
    const look = RR.staffingLook(l, people());
    return '<div class="lw-rail">'
      + (simple ? '' : '<div class="card lw-card"><b class="lw-rail-t">Coming up</b>' + (up.length ? '<div class="lw-up">' + up.join('') + '</div>' : '<div class="field-note" style="margin-top:6px;">Nothing scheduled. The buttons on the next card set it.</div>') + '<div class="field-note" style="margin-top:8px;">Your tasks, never automatic messages. They move when you log what happened.</div></div>')
      + '<div class="card lw-card"><b class="lw-rail-t">Contacts</b><div class="lw-contacts">'
      + (caller ? '<div><b>' + esc(caller) + '</b>' + (l.relationship ? ' · ' + esc(l.relationship) : '') + (caller !== client ? ', decides' : '') + (l.phone ? ' · ' + tel(l.phone, l.email) : '') + (l.email ? '<div class="field-note">' + esc(l.email) + '</div>' : '') + (l.do_not_contact ? '<div style="color:var(--red);font-weight:700;font-size:12px;">asked us not to contact them</div>' : '') + '</div>' : '<div class="field-note">No caller name recorded.</div>')
      + (client && client !== caller ? '<div><b>' + esc(client) + '</b> · the client' + (l.client_phone ? ' · ' + tel(l.client_phone) : '') + '</div>' : '')
      + '</div></div>'
      + partnerHtml(l, ctx, org)
      + '<div class="card lw-card"><b class="lw-rail-t">Can we staff it?</b><div style="margin-top:6px;font-size:13px;' + (look.asked && look.count ? '' : 'color:var(--text-muted);') + '">' + (look.asked && look.count ? esc(look.words).replace(/^(\d+ caregivers? says? they are)/, '<b style="color:#15803D;">$1</b>') : esc(look.words)) + '</div>'
      + (look.asked && look.total && look.count < 2 && !ctx.pre_matched ? '<div class="lb-chip" style="display:inline-block;margin-top:6px;background:var(--amber-bg);color:var(--amber);">Staffing risk</div>' : '')
      + '<div class="field-note" style="margin-top:4px;">Read from the caregivers\' own availability; a stated window is not a promise.</div>'
      + '<div style="margin-top:8px;"><button class="lb-btn" onclick="openStaffingModal(lpLead.id)">Ask Staffing to pre-match</button></div></div>'
      + '<div class="card lw-card"><b class="lw-rail-t">Everything else</b><div class="lw-links">'
      + '<a href="javascript:void(0)" onclick="cpShowTab(\'payer\');window.scrollTo(0,0)">Payer and the state (Payer tab)</a><a href="javascript:void(0)" onclick="cpShowTab(\'care\');window.scrollTo(0,0)">Assessment and care plan (Care tab)</a>'
      + '<a href="javascript:void(0)" onclick="cpShowTab(\'intake\');window.scrollTo(0,0)">Everything the family told us (Lead intake)</a><a href="javascript:void(0)" onclick="cpShowTab(\'family\');window.scrollTo(0,0)">Texts and emails, the whole thread (Family &amp; Contacts)</a>'
      + '<a href="javascript:void(0)" onclick="cpShowTab(\'history\');window.scrollTo(0,0)">Documents and history</a><a href="javascript:void(0)" onclick="lwAi()">AI summary of the call notes</a>'
      + '<a href="javascript:void(0)" onclick="lpPrintFacesheet()">Print facesheet</a><a href="javascript:void(0)" onclick="openActivityModal(lpLead.id)">Schedule an activity</a><a href="javascript:void(0)" onclick="lpArchiveLead()">Archive</a>'
      + (typeof leadFromWebForm === 'function' && leadFromWebForm(l) ? '<a href="javascript:void(0)" onclick="lpMarkSpam(lpLead.id, this)">Not a real inquiry (spam)</a>' : '')
      + '</div></div></div>';
  }
  /* item 3 (2026-10-07): the referral partner loop. What the referrer has heard from us and what is due to go: every one
     a DRAFT a person reads, edits and sends (her audience law); the Hub only says which message is due and offers the words. */
  function partnerHtml(l, ctx, org){
    const RR = R(), pl = RR.partnerLoop(l, Object.assign({}, ctx, { templates:(DATA.ops_settings || {}).partner_templates || {} }));
    if(!pl.partner) return '<div class="card lw-card"><b class="lw-rail-t">Referral partner</b><div class="field-note" style="margin-top:6px;">No referral partner on this one' + (l.source ? ' (' + esc(l.source).toLowerCase() + ')' : '') + '.</div></div>';
    const tel = (p, e) => p ? '<a href="#" data-oc-phone="' + esc(p) + '"' + (e ? ' data-oc-email="' + esc(e) + '"' : '') + ' title="Call from the office line">' + esc(p) + '</a>' : '';
    const fmt = iso => { const c = RR.chicago(iso); return RR.dayWords(c.ymd, ctx.today) + ' ' + RR.clockWords(iso); };
    return '<div class="card lw-card"><b class="lw-rail-t">Referral partner</b>'
      + '<div style="margin-top:6px;font-size:13px;"><b>' + esc(pl.partner.name) + '</b>' + (pl.partner.label ? ' · ' + esc(pl.partner.label) : '') + (org && org.people ? '<div class="field-note">' + esc(org.people) + '</div>' : '')
      /* a web referral (2026-10-08): who referred, how to reach them, and whether the partner still needs confirming */
      + (l.referrer && (l.referrer.name || l.referrer.phone || l.referrer.email) ? '<div style="margin-top:4px;">Referred by <b>' + esc(l.referrer.name || 'the referrer') + '</b>' + (l.referrer.phone ? ' · ' + tel(l.referrer.phone, l.referrer.email) : '') + (l.referrer.email ? '<div class="field-note">' + esc(l.referrer.email) + '</div>' : '') + '</div>' : '')
      + (l.referral_org_suggest && !l.referral_org_id ? '<div class="field-note" style="margin-top:4px;color:var(--amber);">New partner to confirm: "' + esc(l.referral_org_suggest.name || '') + '" is not in Referrers yet. Pick it on the lead, or add it there.</div>' : '')
      + (l.family_contact_unknown && !l.phone && !l.email ? '<div class="field-note" style="margin-top:4px;">We don\'t have the family\'s number yet: ask the referrer.</div>' : '')
      /* Referral Partner Desk (Step 2): which of the partner's people referred (one exact phone/email match is offered) */
      + (typeof pdLeadWhoHtml === 'function' && org ? pdLeadWhoHtml(l, org) : '')
      /* Partner links (2026-10-26): how the referral came in, and every change to the source */
      + (window.PartnerLinks ? PartnerLinks.leadSourceHtml(l) : '')
      + (org && (org.phone || org.email) ? '<div class="field-note">' + (org.phone ? tel(org.phone, org.email) : '') + (org.phone && org.email ? ' · ' : '') + (org.email ? esc(org.email) : '') + '</div>' : '') + '</div>'
      /* the family's OK (2026-11-15): asked once, recorded with who and when; nothing about the family goes before a yes */
      + okHtml(l, pl)
      + (pl.due.length ? '<div class="lw-fact-k" style="margin-top:10px;">Due to go (a draft, you send it)</div>' + pl.due.map(d => '<div style="margin-top:6px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;"><span style="font-size:13px;font-weight:700;color:var(--navy);">' + esc(d.title) + '</span><button class="lb-btn" onclick="lwPartnerDraft(this, \'' + esc(d.kind) + '\')">Draft it</button></div>').join('') : '')
      + (pl.sent.length ? '<div class="lw-fact-k" style="margin-top:10px;">They heard from us</div>' + pl.sent.slice(0, 5).map(m => '<div style="font-size:12.5px;margin-top:4px;"><b>' + esc(RR.PARTNER_LABEL[m.kind] || 'An update') + '</b> · ' + esc(fmt(m.at)) + ' · ' + esc(m.channel) + (m.by ? ' · ' + esc(first(ctx.names[String(m.by).toLowerCase()] || String(m.by).split('@')[0])) : '') + '</div>').join('') : '<div class="field-note" style="margin-top:8px;">Nothing has gone to them yet about this family.</div>')
      + '<div class="field-note" style="margin-top:8px;">Nothing goes to a partner by itself. Each line is a draft you read, change and send.</div></div>';
  }
  function okHtml(l, pl){
    const ok = l.partner_ok || {}, who = esc(pl.partner.name), when = ok.at ? ' (' + esc(String(ok.by || '').split('@')[0]) + ', ' + esc(new Date(ok.at).toLocaleDateString('en-US', { timeZone:'America/Chicago', month:'short', day:'numeric' })) + ')' : '';
    const change = '<button class="lb-btn" style="margin-left:6px;" onclick="lwPartnerOk(\'' + (ok.v === 'yes' ? 'no' : 'yes') + '\')">Change to ' + (ok.v === 'yes' ? 'no' : 'yes') + '</button>';
    if(ok.v === 'yes') return '<div class="field-note" style="margin-top:10px;">✓ The family said we may update ' + who + when + '.' + change + '</div>';
    if(ok.v === 'no') return '<div class="field-note" style="margin-top:10px;">The family asked us not to share updates with ' + who + when + '. Only a general thank-you goes, with no family details.' + change + '</div>';
    return '<div style="margin-top:10px;padding:10px 12px;background:#FDF3E3;border-radius:8px;"><div style="font-size:13px;font-weight:700;color:var(--navy);">Ask the family: is it OK to let ' + who + ' know how things go?</div>'
      + '<div class="field-note" style="margin-top:2px;">' + (pl.waiting && pl.waiting.length ? esc(pl.waiting.map(d => d.title).join(', ')) + ' waits for their answer.' : 'Ask on your next call. Updates wait for their answer.') + '</div>'
      + '<div style="display:flex;gap:6px;margin-top:6px;"><button class="lb-btn" onclick="lwPartnerOk(\'yes\')">OK to update them</button><button class="lb-btn" onclick="lwPartnerOk(\'no\')">Don\'t update them</button></div></div>';
  }
  async function partnerOk(v){
    const l = lead(), RR = R(); if(!l || !RR) return;
    const a = (typeof ccActor === 'function') ? ccActor() : { email:'' };
    RR.setPartnerOk(l, v, a.email || a.name || '');
    await persist('leads', l); render();
  }
  /** every update owed to a referral partner (Operations Board count, Referral Partners list) */
  function partnerOwed(){
    const RR = R(); if(!RR || !RR.partnerOwed || typeof DATA === 'undefined') return [];
    const tpl = (DATA.ops_settings || {}).partner_templates || {};
    return RR.partnerOwed(DATA.leads || [], l => Object.assign({}, ctxFor(l), { templates:tpl }), RR.ymd(new Date()));
  }
  /* the draft: her words (or Settings\'), editable; Send by email (the partner\'s address, from you), or Copy and mark it told by call or text */
  function partnerDraft(b, kind){
    const l = lead(), RR = R(); if(!l || typeof ccPopOpen !== 'function') return;
    const ctx = ctxFor(l), org = ctx.org || null, pl = RR.partnerLoop(l, Object.assign({}, ctx, { templates:(DATA.ops_settings || {}).partner_templates || {} }));
    const d = pl.due.find(x => x.kind === kind) || { kind, title:RR.PARTNER_LABEL[kind] || 'An update', text:'' };
    const to = (org && org.email) || '';
    const el = ccPopOpen(b || document.body, '<div style="font-size:13.5px;font-weight:700;margin-bottom:6px;">To ' + esc(pl.partner.name) + ': ' + esc(d.title) + '</div>'
      + '<textarea id="lwPdText" rows="6" style="width:100%;box-sizing:border-box;font-size:13.5px;padding:8px 10px;border:1px solid var(--border);border-radius:8px;">' + esc(d.text) + '</textarea>'
      + '<div style="display:flex;gap:8px;margin-top:10px;align-items:center;flex-wrap:wrap;">'
      + (to ? '<button class="primary" id="lwPdEmail" style="padding:7px 14px;font-size:13px;">Email ' + esc(to) + '</button>' : '<span class="field-note">No email on the partner\'s record.</span>')
      + '<button class="ghost" id="lwPdCopy" style="padding:7px 14px;font-size:13px;">Copy, I will call or text</button><button class="ghost" id="lwPdNo" style="padding:7px 14px;font-size:13px;">Cancel</button><span class="field-note" id="lwPdMsg"></span></div>'
      + '<div class="field-note" style="margin-top:6px;">Sent from you, through the office email. The family is not copied.' + (/^outcome/.test(kind) ? ' Keep the reason brief and appropriate to share with a referral partner; the family\'s private details stay with us.' : '') + '</div>', { width:420 });
    el.querySelector('#lwPdNo').onclick = ccPopClose;
    const record = async (channel) => {
      const a = (typeof ccActor === 'function') ? ccActor() : { email:'' };
      RR.recordPartnerMsg(l, { kind, channel, to:pl.partner.name, text:el.querySelector('#lwPdText').value.trim(), by:a.email });
      if(org){ const act = { id:(typeof uid === 'function' ? uid() : String(Date.now())), org_id:org.id, kind:channel === 'email' ? 'email' : 'call', note:d.title + ' (about ' + ((l.client_first_name || l.first_name || 'a family')) + ')', at:new Date().toISOString(), by:a.email, lead_id:l.id };
        DATA.referral_activities = DATA.referral_activities || []; DATA.referral_activities.push(act); await persist('referral_activities', act); }
      await persist('leads', l); ccPopClose(); render();
    };
    el.querySelector('#lwPdCopy').onclick = async () => {
      const t = el.querySelector('#lwPdText').value.trim(); try{ await navigator.clipboard.writeText(t); }catch(e){}
      if((await ccConfirm('Copied. Mark this as told to ' + pl.partner.name + ' by call or text? (It goes on the record as sent by you.)'))) await record('call');
    };
    const em = el.querySelector('#lwPdEmail');
    if(em) em.onclick = async () => {
      const text = el.querySelector('#lwPdText').value.trim(), msg = el.querySelector('#lwPdMsg'); if(!text) return;
      em.disabled = true; msg.textContent = 'Sending…';
      try{ window.commsLead = l; try{ commsLead = l; }catch(e){}
        /* the partner's address, not the family's: the same door, pointed at the referrer (opt-out checked there too) */
        const contact = String((org && org.people) || '').split(/[,(]/)[0].trim();
        await commsCall({ action:'send_email', subject:'Caring Companions: ' + d.title + ' (' + ((l.client_first_name || '') + ' ' + (l.client_last_name || '')).trim() + ')', message:text, email:to, phone:undefined, first_name:contact.split(/\s+/)[0] || 'Referral', last_name:contact.split(/\s+/).slice(1).join(' ') || 'Partner' });
        await record('email'); if(typeof ccToast === 'function') ccToast('Sent to ' + pl.partner.name + '.'); }
      catch(e){ em.disabled = false; msg.textContent = 'Could not send: ' + e.message; }
    };
  }
  function partnerFill(){
    const box = document.getElementById('lwPartner'), RR = R(); if(!box || !RR) return;
    const cur = (DATA.ops_settings || {}).partner_templates || {};
    box.innerHTML = RR.PARTNER_KINDS.map(k => '<div style="margin-top:8px;"><label style="font-size:12.5px;font-weight:700;color:var(--navy);display:block;margin-bottom:3px;">' + esc(RR.PARTNER_LABEL[k]) + '</label>'
      + '<textarea data-partner="' + k + '" rows="2" placeholder="' + esc(RR.PARTNER_DEFAULT[k]) + '" style="width:100%;box-sizing:border-box;font-size:13px;">' + esc(cur[k] || '') + '</textarea></div>').join('')
      + '<div style="display:flex;gap:8px;align-items:center;margin-top:10px;"><button class="secondary" onclick="lwPartnerSave(this)">Save the partner lines</button><span class="field-note" id="lwPartnerMsg"></span></div>';
  }
  async function partnerSave(b){
    const out = {}; document.querySelectorAll('#lwPartner textarea[data-partner]').forEach(t => { const v = t.value.trim(); if(v) out[t.dataset.partner] = v; });
    const msg = document.getElementById('lwPartnerMsg'); if(b) b.disabled = true;
    const res = await tkMerge(m => { const was = JSON.stringify(m.partner_templates || {}); m.partner_templates = out; return was === JSON.stringify(out) ? [] : ['partner lines: ' + (Object.keys(out).join(', ') || 'back to the standard wording')]; }, 'Referral partner lines');
    if(b) b.disabled = false;
    if(res.error){ if(msg) msg.textContent = 'Could not save: ' + res.error.message; return; }
    DATA.ops_settings = Object.assign({}, DATA.ops_settings || {}, { partner_templates:out }); if(msg) msg.textContent = 'Saved. Blank lines use the standard wording shown in grey.';
  }
  function render(){
    const host = document.getElementById('lwHost'); if(!host) return;
    const on = active();
    hide(['lp_head_card', 'lp_ai_card', 'cpcPath', 'cpcGrid', 'cpcCare', 'cpcNeeded'], on);
    const simple = on && simpler(); leadMode(simple);
    if(!on){ host.innerHTML = ''; host.style.display = 'none'; tab(); trim(); return; }
    const l = lead(), RR = R(), ctx = ctxFor(l), r = RR.boardRow(l, ctx), st = RR.steps(l, ctx), sc = RR.scriptFor(l, r, ctx);
    const tone = TONE[r.when.tone] || TONE.navy, lost = String(l.status || '') === 'Lost';
    const gt = simple && LeadGroups.temp ? LeadGroups.temp({ l, r, ctx }, ctx.now) : null;
    const gp = simple ? LeadGroups.nextFor(l, r, ctx.now, (DATA.leads || []).filter(x => x && !x.archived && !(x.spam && x.spam.at) && ['Lost', 'Converted'].indexOf(String(x.status || '')) < 0)) : null;
    const callerFirst = first(l.first_name) || 'them';
    const owners = [...new Set((typeof OPS_PEOPLE !== 'undefined' && OPS_PEOPLE || []).map(p => first(p.full_name)).concat((DATA.leads || []).map(x => first(x.assigned_coordinator))).concat([first(l.assigned_coordinator)]).filter(Boolean))].sort();
    const yesOk = !!(l.first_human_contact_at && !l.said_yes_at && !lost);
    const reply = r.reason === 'replied' ? (RR.timeline(l, ctx).find(x => x.kind === 'family') || null) : null;
    /* 2026-10-15: the Basics card first (lead-basics.js) */
    const basics = window.LeadBasics ? LeadBasics.html(l) : '';
    let h = (simple ? '' : basics) + '<div class="card lw-card lw-top">'
      + '<div class="lw-top-row"><div style="flex:1 1 380px;min-width:0;">'
      + '<div class="lw-story"><b>' + esc(r.why || ('Inquiry' + (r.name ? ' for ' + r.name : ''))) + '</b>' + (r.last ? ' <span class="field-note">· ' + esc(r.last) + '</span>' : '') + '</div>'
      + (r.need ? '<div class="lw-need">' + esc(r.need) + '</div>' : '')
      + (r.chips.length ? '<div class="lb-chips">' + r.chips.map(c => '<span class="lb-chip" style="' + (c.tone === 'missing' ? 'background:#fff;color:#B91C1C;border:1px dashed #DC2626;' : c.tone === 'bad' ? 'background:var(--red-bg);color:var(--red);' : 'background:var(--amber-bg);color:var(--amber);') + '">' + esc(c.text) + '</span>').join('') + '</div>' : '')
      + '</div><div class="lw-moves">'
      + '<label for="lwOwner" class="lb-k">Owner</label><select id="lwOwner" onchange="lwOwner(this.value)"><option value="">Nobody</option>' + owners.map(o => '<option' + (o === first(l.assigned_coordinator) ? ' selected' : '') + '>' + esc(o) + '</option>').join('') + '</select>'
      + (yesOk ? '<button class="cj-yes-btn" onclick="lwYes(this)" title="The family chose Caring Companions. Moves them into Getting ready and lands you on the next step. Undo is right there if it was a slip.">They said yes</button>' : '')
      + (typeof lpStageControlHtml === 'function' ? lpStageControlHtml(l) : '')
      + (lost || l.status === 'Saved' || !window.FutureOpps ? '' : '<button class="lb-btn" onclick="FutureOpps.save(\'' + esc(l.id) + '\')">Save for future</button>')
      + (lost ? '' : '<button class="lb-btn" onclick="lwWaiting(this)">' + (RR.waiting(l) ? 'Waiting on: ' + esc(RR.WAITING[RR.waiting(l).reason].on.toLowerCase()) + ' ▾' : 'Waiting on…') + '</button>')
      + '</div></div>' + stepsHtml(st) + '</div>';   /* the Path card moved to the Start of Care tab (a calmer top, 2026-10-15), so the Overview says the stage here */
    /* the one next card */
    if(lost) h += '<div class="card lw-card lw-next" style="border-color:#9A9388;"><div class="lw-next-k" style="color:#6E6559;">Lost</div><div class="lw-next-t">' + esc(l.lost_reason || 'No reason recorded') + '</div><div class="field-note">Not lost after all puts them back where they were; the reason stays in the history.</div></div>';
    else if(l.status === 'Saved' && window.FutureOpps) h += FutureOpps.cardHtml(l);   /* 2026-10-15: saved for future, Reactivate here */
    else h += '<div class="card lw-card lw-next" style="border-color:' + tone[0] + ';">'
      + (gp ? '<div class="lw-next-head"><span class="lw-next-k" style="color:' + tone[1] + ';">Next · ' + esc(gp.date ? RR.dayWords(gp.date, ctx.today).replace(/^\w/, c => c.toUpperCase()) : gp.group === 'plan' || gp.group === 'call' || gp.group === 'odd' ? 'now' : 'set a date') + '</span>' + (gp.waited >= 1 && !gp.date ? '<span class="field-note">waiting ' + esc(LeadGroups.waitWords(gp.waited)) + '</span>' : '') + (gt ? '<span style="flex:1;"></span><span class="lg-temp lg-t-' + gt.v + '" title="' + esc(gt.why) + '" style="display:inline-block;font-weight:700;font-size:12px;border-radius:999px;padding:1px 9px;background:' + ({ hot:'#FDECEA', warm:'#FFF4E0', cold:'#E8EFFA' })[gt.v] + ';color:' + ({ hot:'#B42318', warm:'#A35A00', cold:'#2F5DA8' })[gt.v] + ';">● ' + ({ hot:'Hot', warm:'Warm', cold:'Cold' })[gt.v] + '</span><span class="field-note">' + (gt.by === 'hub' ? 'Hub: ' : '') + esc(gt.why) + ' · move to ' + ['hot', 'warm', 'cold'].filter(k => k !== gt.v).map(k => '<a href="javascript:void(0)" onclick="lgTemp(\'' + esc(l.id) + '\', \'' + k + '\')">' + ({ hot:'Hot', warm:'Warm', cold:'Cold' })[k] + '</a>').join(' or ') + '</span>' : '') + '</div>'
        + '<div class="lw-next-t" style="font-size:18px;">' + esc(gp.next) + '</div><div class="field-note">' + esc(gp.happened) + (LeadGroups.contactLink(l) ? ' · ' + LeadGroups.contactLink(l) : '') + '</div>'
      : '<div class="lw-next-head"><span class="lw-next-k" style="color:' + tone[1] + ';">' + esc(tone[2]) + '</span><span class="lw-next-big" style="color:' + tone[0] + ';">' + esc(r.when.big) + '</span>' + (r.when.sub ? '<span class="field-note">' + esc(r.when.sub) + '</span>' : '') + '</div>'
      + '<div class="lw-next-t">' + esc(r.next.text) + '</div>')
      + (reply ? '<div class="lw-quote"><div class="lw-quote-k">' + esc(callerFirst) + ' wrote</div>"' + esc(reply.sub || reply.text) + '"</div>' : '')
      + (sc.text || sc.hint ? '<div class="lw-script">' + (sc.text ? '<div class="lw-quote-k" style="color:#A8660E;">Script · ' + esc(sc.title) + (sc.custom ? ' (your wording)' : '') + '</div>' + esc(sc.text) : '') + (sc.hint ? '<div class="lw-hint">' + esc(sc.hint) + '</div>' : '') + '</div>' : '')
      + '<div class="lb-actions">' + btn(l, r.primary, true) + r.secondary.filter(a => !(a.kind === 'log' && recLive())).map(a => btn(l, a, false)).join('')
      + (r.primary.kind !== 'text' && !r.secondary.some(a => a.kind === 'text') && l.phone ? '<button class="lb-btn" onclick="lwText(this)">Text ' + esc(callerFirst) + '</button>' : '')
      + (R().afterCallDue(l, { autoLive:(DATA.ops_settings || {}).what_to_expect_text_live === true }) ? '<button class="lb-btn" onclick="lwText(this, LeadRules.afterCall(CP.lead, { me:(ccActor().name||\'\'), scripts:(DATA.ops_settings||{}).lead_scripts||{} }), \'what_to_expect\')">Text ' + esc(callerFirst) + ' what to expect</button>' : '')
      + (recLive() || (r.primary.kind !== 'log' && !r.secondary.some(a => a.kind === 'log')) ? '<button class="lb-btn" onclick="lwLog(this)"><span class="lr-off">Log a call</span><span class="lr-on">Log a call from another phone</span></button>' : '')
      + (r.primary.kind !== 'followup' && !r.secondary.some(a => a.kind === 'followup' || a.kind === 'open') ? '<button class="lb-btn" onclick="lwFollowUp(this)">Set a follow-up</button>' : '') + '</div>'
      + (l.what_to_expect_sent_at ? '<div class="field-note" style="margin-top:6px;">✓ What to expect text sent ' + esc(new Date(l.what_to_expect_sent_at).toLocaleDateString('en-US', { month:'short', day:'numeric' })) + (l.what_to_expect_sent_by === 'automatic' ? ' (automatic)' : '') + '.</div>'
        : (DATA.ops_settings || {}).what_to_expect_text_live === true && R().madeFromCall(l) && !l.said_yes_at && !l.auto_msgs_stopped_at ? '<div class="field-note" style="margin-top:6px;">The what to expect text goes to ' + esc(callerFirst) + ' automatically (7 AM to 8 PM).</div>' : '')
      + '<div class="field-note" style="margin-top:8px;">Each button writes what happened and sets the next step. Nothing goes to ' + esc(callerFirst) + ' unless you send it.</div></div>';
    /* 2026-12-01: Reaching them (lead-touches.js): their wish, how it ended, what we promised, a close the Hub suggests or Undo */
    if(window.LTU) h += LTU.leadHtml(l);
    /* 2026-12-01: Call coaching (call-grade.js): the six checks on each call with this family, ops_settings.call_grade_live */
    if(window.CallGrade) h += CallGrade.leadHtml(l);
    /* 2026-11-27: the VA intake (va-intake.js, ops_settings.va_intake_live): a Veteran? question on every open lead, and for a veteran
       the VA path and the whole intake. While it is off, the VA paperwork card as it was.
       2026-11-27 (her "move the VA intake up"): for a veteran (or a veterans page lead) it sits right under the Next box, so it is
       the first thing on the page after what to do now; for everyone else the Veteran? question stays where it was. */
    const vaOn = !lost && window.VaIntake && VaIntake.showing(DATA.ops_settings || {}, typeof ccIsOwner === 'function' && ccIsOwner());
    const vaUp = vaOn && (VaIntake.isVeteran(l) || !!VaIntake.fromForm(l));
    if(vaUp) h += VaIntake.html(l);
    if(simple) h += quickHtml(l, ctx) + basics;   /* 2026-11-23: notes, people, who referred, right under the Next box; the Basics card after them */
    if(!lost) h += hintsHtml(l);   /* 2026-11-11: what the five program questions point to */
    if(!lost && l.funding_source === 'guide') h += guideHtml(l);   /* 2026-10-15: the Medicare GUIDE intake, right where the call happens */
    if(vaOn){ if(!vaUp) h += VaIntake.html(l); }
    else if(!lost && vaShows(l)) h += vaHtml(l);   /* 2026-11-11: VA paperwork, filled in over the phone */
    h = '<div class="lw-grid"><div class="lw-main">' + h + (simple ? '' : knowHtml(l, ctx, r)) + timelineHtml(l, ctx) + '</div>' + railHtml(l, ctx, r, simple) + '</div>';
    host.innerHTML = h; host.style.display = '';
    if(window.LeadBasics) setTimeout(() => LeadBasics.fill(l.id), 0);   /* fills the empty lines from the call, once */
    if(simple) quickPeople(l);
    tab(); trim();
  }
  /* ── MEDICARE GUIDE INTAKE (Samantha 2026-10-15: "a place to embed or link https://app.crosbyhealth.com/login to do the intake
     over the phone for Medicare GUIDE program"; "lets do 2"). On a GUIDE lead: what to copy into Crosby from our lead, the
     eligibility questions with what the lead already says (a facility is flagged: assisted living and memory care are not
     eligible since June 2026), and Crosby itself, opened inside the Hub on a click (or in its own tab, which always works).
     Nothing here saves or sends anything. ── */
  const CROSBY = 'https://app.crosbyhealth.com/login';
  const LIVING_W = { alone:'lives alone', spouse_partner:'lives with a spouse or partner', family:'lives with family', paid_help:'lives with paid help', facility:'lives in a facility', other:'other living situation' };
  function guideHtml(l){
    const pr = l.call_profile || {}, f = pr.facts || {}, conds = Array.isArray(l.medical_conditions) ? l.medical_conditions : [];
    const client = [l.client_first_name, l.client_last_name].filter(Boolean).join(' '), caller = [l.first_name, l.last_name].filter(Boolean).join(' ');
    const home = [f.living_situation ? LIVING_W[f.living_situation] : '', f.facility_name || '', [l.client_address, l.client_city, l.client_state, l.client_zip].filter(Boolean).join(', ')].filter(Boolean).join(' · ');
    const fact = (k, v) => '<div class="lw-gd-f"><span class="field-note">' + esc(k) + '</span><span>' + (v ? esc(v) : '<span class="field-note">not asked yet</span>') + '</span></div>';
    const dem = conds.indexOf('dementia') > -1 || conds.indexOf('alzheimers') > -1, inFacility = f.living_situation === 'facility' || !!f.facility_name;
    const q = (txt, state, note) => '<li class="lw-gd-q lw-gd-' + state + '">' + esc(txt) + (note ? '<span class="field-note"> · ' + esc(note) + '</span>' : '') + '</li>';
    return '<div class="card lw-card lw-guide" id="lwGuide"><div class="lw-gd-head"><b>Medicare GUIDE intake</b><span class="field-note">enter the patient in Crosby while you are on the phone</span><span style="flex:1;"></span>'
      + '<button class="lb-btn" onclick="lwCrosby(this)">Open Crosby here</button><a class="lb-btn" href="' + CROSBY + '" target="_blank" rel="noopener">Open Crosby in its own tab ↗</a></div>'
      + '<div class="lw-gd-grid"><div>'
      + '<div class="lb-k" style="margin:4px 0;">From our lead, to copy into Crosby</div>'
      + fact('Patient', client) + fact('Date of birth', l.client_dob || '') + fact('Caregiver', caller + (l.relationship ? ' (' + l.relationship + ')' : '')) + fact('Phone', l.phone || '') + fact('Home', home)
      + '<div class="lb-k" style="margin:10px 0 4px;">Ask before the assessment (any no: not eligible)</div><ul class="lw-gd-list">'
      + q('A dementia diagnosis', dem ? 'ok' : 'ask', dem ? 'the lead says dementia; confirm it is diagnosed' : '')
      + q('Original Medicare Parts A and B, not Medicare Advantage', 'ask')
      + q('Not on the Medicare hospice benefit, not in PACE', 'ask')
      + q('An unpaid caregiver (family or friend)', l.relationship && !/self/i.test(l.relationship) ? 'ok' : 'ask', l.relationship && !/self/i.test(l.relationship) ? caller ? caller + ', ' + l.relationship.toLowerCase() : l.relationship : '')
      + q('Not already in another GUIDE program', 'ask')
      + q('Lives in a private home or independent living', inFacility ? 'no' : 'ask', inFacility ? 'the call said ' + (f.facility_name || 'a facility') + ': assisted living and memory care are not eligible (June 2026)' : '')
      + '</ul><div class="field-note" style="margin-top:6px;">Never promise free care or that they are approved. Our account in Crosby is Troutman Enterprises, LLC. <a href="guide.html" target="_blank" rel="noopener">The GUIDE page</a> has the full screener.</div>'
      + '</div><div id="lwCrosbyBox" class="lw-gd-frame"><div class="field-note">Crosby opens here when you press "Open Crosby here". If the sign-in will not stay inside the Hub, use "Open Crosby in its own tab".</div></div></div></div>';
  }
  /* ── VA PAPERWORK, OVER THE PHONE (Samantha 2026-11-11: "fillable va forms that are required and fill them over the phone
     for the veteran"; no Optum form exists). VA Community Care home aide care (H/HHA) is referred by the veteran's own VA
     primary care team or social worker, so what we fill in is a request to that team, sent with the veteran's OK. Not
     enrolled yet: the VA takes the 10-10EZ by phone (877-222-8387), so we do a three-way call and never write down a
     Social Security number. Aid & Attendance pension forms are claims only VA-accredited people may help prepare, so we
     send those families to a Veterans Service Officer. Saved on the lead as va_referral. Nothing is sent by the Hub. ── */
  const VA_PHONE = '877-222-8387', CC_PHONE = '(417) 234-8494', CC_FAX = '(417) 719-7870';
  /* 2026-11-27 (her rules): what the VA sees asks for Caring Companions In-Home Senior Care by its full name, never a specific
     caregiver; choosing a family member or friend as the caregiver is ours to decide and never goes to the VA. */
  const CC_FULL = 'Caring Companions In-Home Senior Care';
  const VA_HOW = { fax:'Faxed to the VA clinic', mhv:'The veteran sent it as a My HealtheVet message', mail:'Mailed', call:'Read to the care team on a call', person:'Taken in person' };
  function vaShows(l){ return l.funding_source === 'va' || (R().programAnswer ? R().programAnswer(l, 'veteran') === 'yes' : false); }
  function vaDob(v){ const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || '')); return m ? m[2] + '/' + m[3] + '/' + m[1] : String(v || ''); }
  function vaDefaults(l){
    const needs = (Array.isArray(l.needs) ? l.needs : []).map(k => (typeof LPI_L !== 'undefined' && LPI_L.needs && LPI_L.needs[k]) || k);
    const care = (typeof cpxCareChips === 'function' ? cpxCareChips(l) : []).map(c => c.t);
    const hrs = l.schedule && l.schedule.hours_per_week ? String(l.schedule.hours_per_week) : (l.number_of_hours ? String(l.number_of_hours) : '');
    return { needs:care.concat(needs).join(', '), hours:hrs };
  }
  function vaData(l){ const d = vaDefaults(l), v = Object.assign({}, l.va_referral || {}); if(v.needs == null) v.needs = d.needs; if(v.hours == null) v.hours = d.hours; return v; }
  function vaDay(iso){ const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric', timeZone:'America/Chicago' }); }
  function vaVet(l){ return [l.client_first_name, l.client_last_name].filter(Boolean).join(' ') || 'the veteran'; }
  function vaHtml(l){
    const v = vaData(l), en = v.enrolled || '';
    const inp = (id, label, val, ph) => '<div><label class="lb-k" style="display:block;margin:8px 0 3px;">' + esc(label) + '</label><input id="lwVa_' + id + '" value="' + esc(val || '') + '" placeholder="' + esc(ph || '') + '"></div>';
    const pick = (val, label) => '<button class="lb-btn"' + (en === val ? ' style="background:var(--navy);color:#fff;"' : '') + ' onclick="lwVaSet(\'enrolled\',' + q(val) + ')">' + esc(label) + '</button>';
    let h = '<div class="card lw-card" id="lwVa"><div class="lw-head"><b>VA paperwork</b><span class="field-note">fill it in with the veteran on the phone. Nothing is sent until you send it.</span></div>'
      + '<div style="font-size:13.5px;margin:4px 0 8px;"><b>1. Are they signed up for VA health care?</b> <span class="field-note">They need a VA doctor or care team before the VA can refer them.</span></div>'
      + '<div class="lb-actions" style="margin:0 0 6px;">' + pick('yes', 'Yes') + pick('no', 'No') + pick('not_sure', 'Not sure') + '</div>';
    if(en === 'no' || en === 'not_sure')
      h += '<div style="background:var(--cream,#faf9f6);border:1px solid var(--border);border-radius:10px;padding:10px 12px;font-size:13.5px;margin:6px 0 10px;">'
        + '<b>Apply together by phone (VA Form 10-10EZ).</b> Do a three-way call with the veteran, or the person with their power of attorney, to the VA at <b>' + VA_PHONE + '</b>, Monday to Friday, 8 AM to 8 PM Eastern. Press 1 to apply. The VA fills in the application with them on the phone.'
        + '<ul style="margin:6px 0 0 18px;"><li>Have ready: discharge papers (DD214) if they have them, health insurance cards, and last year\'s household income.</li>'
        + '<li>Applying with a power of attorney: the VA needs a copy of it.</li>'
        + '<li><b>We never write down their Social Security number.</b> They give it to the VA directly.</li>'
        + '<li>Can\'t do it today? They can also apply at VA.gov or at a VA clinic.</li></ul>'
        + '<div style="margin-top:8px;">' + (v.applied_at ? '<span class="field-note">✓ Applied ' + esc(vaDay(v.applied_at)) + (v.applied_by ? ' with ' + esc(v.applied_by) : '') + '. Once they are enrolled and have a care team, fill in step 2.</span>'
          : '<button class="lb-btn" onclick="lwVaSet(\'applied_at\', new Date().toISOString())">They applied today</button>') + '</div></div>';
    h += '<div style="font-size:13.5px;margin:10px 0 2px;"><b>2. Ask their VA care team for the referral</b> <span class="field-note">Homemaker and Home Health Aide (H/HHA) care through VA Community Care. Their VA doctor or social worker makes it.</span></div>'
      + '<div class="grid2">'
      + inp('clinic', 'VA clinic', v.clinic, 'e.g. the VA clinic they go to')
      + inp('doctor', 'Primary care doctor or team', v.doctor, 'Dr. name or team name')
      + inp('social', 'VA social worker, if they know', v.social, '')
      + inp('clinic_phone', 'Clinic phone', v.clinic_phone, '')
      + inp('clinic_fax', 'Clinic fax', v.clinic_fax, 'ask the clinic for it')
      + inp('hours', 'Hours a week they are asking about', v.hours, 'e.g. 20')
      + '</div>'
      + '<label class="lb-k" style="display:block;margin:8px 0 3px;">Help they need</label><textarea id="lwVa_needs" rows="2" style="width:100%;">' + esc(v.needs || '') + '</textarea>'
      + '<div class="grid2">' + inp('cg_name', 'A family member or friend as caregiver (for our office only, never sent to the VA)', v.cg_name, 'a family member or friend') + inp('cg_rel', 'How they know the veteran', v.cg_rel, 'e.g. daughter, neighbor') + '</div>'
      + '<label style="display:flex;gap:8px;align-items:baseline;font-size:13.5px;margin:10px 0 4px;cursor:pointer;"><input type="checkbox" id="lwVa_ok" style="width:auto;flex:none;"' + (v.ok_at ? ' checked' : '') + '>'
      + '<span>' + esc(vaVet(l)) + ' (or the person with their power of attorney) said OK to send this request to the VA' + (v.ok_at ? '<span class="field-note"> · ' + esc(vaDay(v.ok_at)) + (v.ok_by ? ', ' + esc(v.ok_by) : '') + '</span>' : '') + '</span></label>'
      + '<div class="lb-actions" style="margin-top:8px;"><button class="lb-btn" onclick="lwVaSave(this)">Save</button>'
      + '<button class="lb-btn" onclick="lwVaLetter()">Print or fax the letter</button>'
      + '<button class="lb-btn" onclick="lwVaCopy(this)">Copy as a My HealtheVet message</button>'
      + '<button class="linklike" style="font-size:12.5px;" onclick="officeFaxOpen(this)">Our fax and eFax sign-in</button></div>'
      + '<span class="field-note" id="lwVaMsg"></span>';
    h += '<div style="font-size:13.5px;margin:12px 0 4px;"><b>3. Mark it sent</b></div>'
      + (v.sent_at ? '<div style="font-size:13.5px;">✓ ' + esc(VA_HOW[v.sent_how] || 'Sent') + ' on ' + esc(vaDay(v.sent_at)) + (v.sent_by ? ' by ' + esc(v.sent_by) : '') + '. <span class="field-note">If they hear nothing, call the VA care team to check it arrived. VA-paid visits start only once we have the authorization number.</span> <button class="linklike" style="font-size:12.5px;" onclick="lwVaSet(\'sent_at\', \'\')">Undo</button></div>'
        : '<div class="lb-actions" style="margin:0;"><select id="lwVa_how" style="width:auto;">' + Object.keys(VA_HOW).map(k => '<option value="' + k + '">' + esc(VA_HOW[k]) + '</option>').join('') + '</select><button class="lb-btn" onclick="lwVaSent(this)">Mark sent today</button></div>')
      + '<div class="field-note" style="margin-top:12px;border-top:1px solid var(--border);padding-top:8px;"><b>Aid &amp; Attendance is different.</b> We don\'t fill in VA pension forms: only VA-accredited people, like a Veterans Service Officer, may help prepare them, for free. Send the family to a VSO and give them our signed agreement and paid invoices. Their doctor fills in VA Form 21-2680. <a href="javascript:void(0)" onclick="ccOpenRef(\'va\')">VA on Payors &amp; Programs</a></div>'
      + '</div>';
    return h;
  }
  function vaRead(l){
    const v = vaData(l), g = id => { const e = document.getElementById('lwVa_' + id); return e ? String(e.value || '').trim() : null; };
    ['clinic', 'doctor', 'social', 'clinic_phone', 'clinic_fax', 'hours', 'needs', 'cg_name', 'cg_rel'].forEach(k => { const x = g(k); if(x !== null) v[k] = x; });
    const ok = document.getElementById('lwVa_ok');
    if(ok){ if(ok.checked && !v.ok_at){ v.ok_at = new Date().toISOString(); v.ok_by = (typeof ccActor === 'function' && ccActor().name) || ''; } if(!ok.checked){ delete v.ok_at; delete v.ok_by; } }
    return v;
  }
  async function vaPut(v, msg){
    const l = lead(); if(!l || typeof persist !== 'function') return false;
    v.updated_at = new Date().toISOString(); v.updated_by = (typeof ccActor === 'function' && ccActor().name) || '';
    l.va_referral = v;
    try{ await persist('leads', l); }catch(e){ if(typeof ccToast === 'function') ccToast('Could not save: ' + (e && e.message || e)); else alert('Could not save'); return false; }
    const card = document.getElementById('lwVa'); if(card){ const tmp = document.createElement('div'); tmp.innerHTML = vaHtml(l); card.replaceWith(tmp.firstChild); }
    else if(document.getElementById('vaiCard')) render();   /* the VA intake draws the same record */
    const m = document.getElementById('lwVaMsg'); if(m && msg){ m.textContent = msg; m.style.color = 'var(--green)'; }
    return true;
  }
  window.lwVaSave = function(){ const l = lead(); if(l) vaPut(vaRead(l), 'Saved.'); };
  window.lwVaSet = function(k, val){
    const l = lead(); if(!l) return; const v = vaRead(l), me = (typeof ccActor === 'function' && ccActor().name) || '';
    if(val === '') { delete v[k]; if(k === 'sent_at'){ delete v.sent_how; delete v.sent_by; } } else v[k] = val;
    if(k === 'applied_at' && val) v.applied_by = me;
    vaPut(v, 'Saved.');
  };
  window.lwVaSent = function(){
    const l = lead(); if(!l) return; const v = vaRead(l);
    if(!v.ok_at){ const m = document.getElementById('lwVaMsg'); if(m){ m.textContent = 'Tick that the veteran said OK first.'; m.style.color = 'var(--red)'; } return; }
    const how = document.getElementById('lwVa_how'); v.sent_how = how ? how.value : 'fax'; v.sent_at = new Date().toISOString(); v.sent_by = (typeof ccActor === 'function' && ccActor().name) || '';
    vaPut(v, 'Marked sent.');
  };
  function vaNeedsLine(v){ return [v.needs ? 'help with ' + String(v.needs).toLowerCase() : '', v.hours ? 'about ' + v.hours + ' hours a week' : ''].filter(Boolean).join(', '); }
  window.lwVaCopy = function(btn){
    const l = lead(); if(!l) return; const v = vaRead(l);
    const t = 'To my VA primary care team' + (v.doctor ? ' (' + v.doctor + ')' : '') + ':\n\n'
      + 'I am having a harder time at home. I would like to be assessed for Homemaker and Home Health Aide care through VA Community Care, and I would like ' + CC_FULL + ' to provide it. They are in network with the VA Community Care Network, phone ' + CC_PHONE + '.\n\n'
      + (vaNeedsLine(v) ? 'I need ' + vaNeedsLine(v) + '.\n\n' : '')
      + 'Thank you,\n' + vaVet(l);
    const done = () => { if(btn){ btn.textContent = 'Copied'; setTimeout(() => { btn.textContent = 'Copy as a My HealtheVet message'; }, 1600); } };
    if(navigator.clipboard) navigator.clipboard.writeText(t).then(done, () => prompt('Copy this:', t)); else prompt('Copy this:', t);
  };
  window.lwVaLetter = function(){
    const l = lead(); if(!l) return; const v = vaRead(l);
    const m = document.getElementById('lwVaMsg');
    if(!v.ok_at){ if(m){ m.textContent = 'Tick that the veteran said OK before printing or faxing.'; m.style.color = 'var(--red)'; } return; }
    vaPut(v, '');
    const caller = [l.first_name, l.last_name].filter(Boolean).join(' '), vet = vaVet(l), me = (typeof ccActor === 'function' && ccActor().name) || '';
    const today = new Date().toLocaleDateString('en-US', { month:'long', day:'numeric', year:'numeric' });
    const okDay = new Date(v.ok_at).toLocaleDateString('en-US', { month:'long', day:'numeric', year:'numeric', timeZone:'America/Chicago' });
    const row = (k, val) => val ? '<tr><td style="padding:3px 12px 3px 0;color:#444;">' + esc(k) + '</td><td style="padding:3px 0;"><b>' + esc(val) + '</b></td></tr>' : '';
    const w = window.open('', '_blank'); if(!w){ if(m){ m.textContent = 'Allow pop-ups to print the letter.'; m.style.color = 'var(--red)'; } return; }
    w.document.write('<html><head><title>VA referral request: ' + esc(vet) + '</title></head><body style="font-family:Arial,sans-serif;font-size:14px;color:#111;max-width:680px;margin:32px auto;line-height:1.5;">'
      + '<div style="border-bottom:2px solid #0D365F;padding-bottom:8px;margin-bottom:16px;"><b style="font-size:18px;color:#0D365F;">' + CC_FULL + '</b><br>Phone ' + CC_PHONE + ' · Fax ' + CC_FAX + '</div>'
      + '<p>' + esc(today) + '</p>'
      + '<table style="border-collapse:collapse;margin-bottom:12px;">' + row('To', [v.doctor || 'Primary care team', v.social ? 'Social worker: ' + v.social : ''].filter(Boolean).join(' · ')) + row('Clinic', v.clinic) + row('Clinic phone', v.clinic_phone) + row('Clinic fax', v.clinic_fax) + '</table>'
      + '<p><b>Re: Request for a Homemaker and Home Health Aide (H/HHA) referral through VA Community Care</b></p>'
      + '<table style="border-collapse:collapse;margin-bottom:12px;">' + row('Veteran', vet) + row('Date of birth', vaDob(l.client_dob)) + row('Address', [l.client_address, l.client_city, l.client_state, l.client_zip].filter(Boolean).join(', ')) + row('Phone', l.client_phone || '') + '</table>'
      + '<p>' + esc(vet) + ' asked us to send this request on their behalf on ' + esc(okDay) + '.</p>'
      + '<p>' + esc(vet) + ' is asking the VA primary care team to consider a referral for Homemaker and Home Health Aide care at home, provided by ' + CC_FULL + '. We are in network with the VA Community Care Network.</p>'
      + (v.needs ? '<p><b>Help needed:</b> ' + esc(v.needs) + '</p>' : '')
      + (v.hours ? '<p><b>Hours a week the family is asking about:</b> ' + esc(v.hours) + '</p>' : '')
      + '<p>Please contact ' + (caller && caller !== vet ? esc(caller) + (l.relationship ? ' (' + esc(l.relationship) + ')' : '') + (l.phone ? ' at ' + esc(l.phone) : '') + ', or ' : '') + CC_FULL + ' at ' + CC_PHONE + ' with any questions.</p>'
      + '<p style="margin-top:22px;">Thank you,<br><br>' + esc(me || '__________________') + '<br>Care Coordinator, ' + CC_FULL + '</p>'
      + '<p style="margin-top:28px;color:#444;">Veteran or representative signature (optional): ______________________ &nbsp; Date: __________</p>'
      + '<p style="font-size:11px;color:#666;margin-top:24px;">Confidential: this fax contains health information about a veteran and is meant only for the VA care team named above. If you received it in error, please call ' + CC_PHONE + '.</p>'
      + '</body></html>');
    w.document.close(); setTimeout(() => { try{ w.print(); }catch(e){} }, 300);
  };
  function lwCrosby(btn){
    const box = document.getElementById('lwCrosbyBox'); if(!box) return;
    if(box.querySelector('iframe')){ box.innerHTML = '<div class="field-note">Crosby closed. Press "Open Crosby here" to open it again.</div>'; if(btn) btn.textContent = 'Open Crosby here'; return; }
    box.innerHTML = '<iframe src="' + CROSBY + '" title="Crosby Health" style="width:100%;height:640px;border:1px solid var(--border);border-radius:8px;background:#fff;" referrerpolicy="no-referrer"></iframe>';
    if(btn) btn.textContent = 'Close Crosby';
  }
  /* the journey card sits above the tabs on every tab; on the Overview the workspace speaks for them, so it steps aside there */
  function tab(){
    const head = document.getElementById('cjHead'); if(!head) return;
    const on = active() && (typeof CP === 'undefined' || !CP.tab || CP.tab === 'summary') && typeof cjHasJourney === 'function' && cjHasJourney();
    head.style.display = on ? 'none' : '';
  }

  /* ── the actions: the Hub's own, pointed at this family, then redraw ── */
  const afterPop = () => { const t = setInterval(() => { if(!document.querySelector('.ccpop')){ clearInterval(t); render(); } }, 400); setTimeout(() => clearInterval(t), 120000); };
  const redrawBoard = () => { try{ if(typeof renderLeadsStarts === 'function') renderLeadsStarts(); }catch(e){} };
  /* 769: once calls and texts record themselves, Log a call is only for a call from another phone */
  function recLive(){ return !!(window.LeadRecorder && LeadRecorder.isLive()); }
  function lwLog(b){ const l = lead(); if(!l) return; lbLog(l.id, b); afterPop(); }
  function lwFollowUp(b){ const l = lead(); if(!l) return; lbFollowUp(l.id, b); afterPop(); }
  function lwSchedule(){ const l = lead(); if(!l) return; lbSchedule(l.id); }
  function lwOpenAsmt(){ if(typeof cpShowTab === 'function') cpShowTab('care'); window.scrollTo(0, 0); }
  async function lwDsds(){ const l = lead(); if(!l) return; await lbDsds(l.id); render(); }
  function lwYes(b){ const l = lead(); if(!l) return; lbYes(l.id, b); }
  /* Lead turns (Stage 1, policy 2026-10-18): while turns are on, only Samantha or Zachary change an owner, with a reason */
  async function lwOwner(v){ const l = lead(); if(!l) return;
    if(typeof leadTurnsOn === 'function' && leadTurnsOn()){
      if(!(typeof ccIsOwner === 'function' && ccIsOwner())){ alert('Only Samantha or Zachary can change who owns a lead. Helping never changes it.'); render(); return; }
      const why = await ccPrompt('Why is this lead moving' + (l.assigned_coordinator ? ' from ' + l.assigned_coordinator : '') + ' to ' + (v || 'nobody') + '? (kept in its history)', '');
      const r = v ? R().changeOwner(l, v, { by_owner:true, by:(ccActor() || {}).email || '', why:why || '' }) : { error:'Pick who should own this lead.' };
      if(r.error){ alert(r.error + ' The owner was not changed.'); render(); return; }
    } else l.assigned_coordinator = v || '';
    await persist('leads', l); try{ opsReconcileLeads(); }catch(e){} redrawBoard(); render(); }
  function lwAi(){ const c = document.getElementById('lp_ai_card'); if(!c) return; c.style.display = c.style.display === 'none' ? '' : 'none'; if(c.style.display !== 'none') c.scrollIntoView({ behavior:'smooth', block:'start' }); }
  async function lwNote(){
    const l = lead(), inp = document.getElementById('lwNoteIn'); if(!l || !inp) return;
    const body = inp.value.trim(); if(!body) return;
    const a = (typeof ccActor === 'function') ? ccActor() : { email:'' };
    l.comm_log = Array.isArray(l.comm_log) ? l.comm_log : []; l.comm_log.push({ body, at:new Date().toISOString(), by:a.email, kind:'note' });
    await persist('leads', l); render();
  }
  /* a text, typed by a person, sent as that person (the same door the Family tab uses); their reply is then answered */
  function lwText(b, prefill, mark){   /* mark 'what_to_expect': remember it went, so the button steps aside */
    const l = lead(); if(!l || typeof ccPopOpen !== 'function') return;
    if(!l.phone){ alert('This family has no phone number on the inquiry. Add one first.'); return; }
    const el = ccPopOpen(b || document.body, '<div style="font-size:13.5px;font-weight:700;margin-bottom:6px;">Text ' + esc(first(l.first_name) || 'them') + ' at ' + esc(l.phone) + '</div>'
      + '<textarea id="lwTextIn" rows="' + (prefill && prefill.length > 200 ? 9 : 4) + '" style="width:100%;box-sizing:border-box;font-size:13.5px;padding:8px 10px;border:1px solid var(--border);border-radius:8px;" placeholder="Your words. It goes out from the office number, from you.">' + esc(prefill || '') + '</textarea>'
      + '<div style="display:flex;gap:8px;margin-top:10px;align-items:center;"><button class="primary" id="lwTextGo" style="padding:7px 14px;font-size:13px;">Send text</button><button class="ghost" id="lwTextNo" style="padding:7px 14px;font-size:13px;">Cancel</button><span class="field-note" id="lwTextMsg"></span></div>', { width:380 });
    el.querySelector('#lwTextNo').onclick = ccPopClose;
    el.querySelector('#lwTextGo').onclick = async () => {
      const text = el.querySelector('#lwTextIn').value.trim(), go = el.querySelector('#lwTextGo'), msg = el.querySelector('#lwTextMsg'); if(!text) return;
      if(l.do_not_contact && !(await ccConfirm('This family asked us not to contact them. Send anyway, as a person, because they asked for this specific reply?'))) return;
      go.disabled = true; msg.textContent = 'Sending…';
      try{ window.commsLead = l; try{ commsLead = l; }catch(e){}
        await commsCall({ action:'send_sms', message:text });
        ldPush(l, { channel:'sms', direction:'out', outcome:'sent', actor:'human', by:ccActor().email, ref:text.slice(0, 120) });
        if(mark === 'what_to_expect') l.what_to_expect_sent_at = new Date().toISOString();
        await persist('leads', l); ccPopClose(); try{ opsReconcileLeads(); }catch(e){} redrawBoard(); render(); try{ if(typeof cjMountProfile === 'function' && l.said_yes_at) cjMountProfile({ lead:l, ax:'' }); }catch(e){} if(typeof ccToast === 'function') ccToast('Sent.'); }
      catch(e){ go.disabled = false; msg.textContent = 'Could not send: ' + e.message; }
    };
  }
  /* Waiting on…: the reason, the check-back date (always), a note; through the same form rules the intake uses */
  function lwWaiting(b){ waitingFor(lead(), b, null); }
  function waitingFor(l, b, after){
    const RR = R(); if(!l || typeof ccPopOpen !== 'function') return;
    const w = RR.waiting(l), today = RR.ymd(new Date());
    const el = ccPopOpen(b || document.body, '<div style="font-size:13.5px;font-weight:700;margin-bottom:6px;">What are we waiting on?</div>'
      + '<select id="lwWaitReason" style="width:100%;font-size:13px;"><option value="">Nothing: back on the working board</option>' + RR.WAITING_KEYS.map(k => '<option value="' + k + '"' + (w && w.reason === k ? ' selected' : '') + '>' + esc(RR.WAITING[k].label) + '</option>').join('') + '</select>'
      + '<div class="field-note" style="margin:8px 0 4px;">Check back on</div><input id="lwWaitDate" type="date" value="' + esc(w && w.check_back ? w.check_back : '') + '" style="width:100%;font-size:13px;padding:6px;">'
      + '<input id="lwWaitNote" placeholder="A few words (shows on the board)" value="' + esc(w ? w.note : '') + '" style="width:100%;margin-top:8px;padding:8px 10px;font-size:13px;border:1px solid var(--border);border-radius:8px;box-sizing:border-box;">'
      + '<div style="display:flex;gap:8px;margin-top:10px;"><button class="primary" id="lwWaitGo" style="padding:7px 14px;font-size:13px;">Save</button><button class="ghost" id="lwWaitNo" style="padding:7px 14px;font-size:13px;">Cancel</button></div>', { width:340 });
    const sel = el.querySelector('#lwWaitReason'), date = el.querySelector('#lwWaitDate');
    sel.onchange = () => { if(sel.value && !date.value) date.value = RR.defaultCheckBack(sel.value, today); };
    el.querySelector('#lwWaitNo').onclick = ccPopClose;
    el.querySelector('#lwWaitGo').onclick = async () => {
      const reason = sel.value; if(reason && !date.value) date.value = RR.defaultCheckBack(reason, today);
      RR.compose(l, { waiting_reason:reason, waiting_check_back:date.value, waiting_note:el.querySelector('#lwWaitNote').value }, today);
      ccPopClose(); await persist('leads', l); try{ opsReconcileLeads(); }catch(e){} redrawBoard(); render(); if(typeof after === 'function') after();
    };
  }
  /* item 5 (2026-10-07): after the yes, the handoff: what carried forward (read only) and what goes out now, as drafts a person
     sends: the thank-you text to the family, the outcome to the referrer. Drawn inside the journey card. */
  function handoffHtml(l){
    const RR = R(); if(!l || !RR || !l.said_yes_at) return '';
    const ctx = ctxFor(l), pl = RR.partnerLoop(l, Object.assign({}, ctx, { templates:(DATA.ops_settings || {}).partner_templates || {} }));
    const thanked = (Array.isArray(l.contact_events) ? l.contact_events : []).some(e => e && e.actor === 'human' && e.direction === 'out' && e.channel === 'sms' && e.at >= l.said_yes_at);
    const toldPartner = pl.partner && pl.sent.some(m => m && m.kind === 'outcome_started');
    return '<div class="lw-handoff"><div class="lw-fact-k">Carried forward</div><div style="font-size:13px;">' + esc(RR.carriedForward(l, ctx)) + '</div>'
      + '<div class="lw-fact-k" style="margin-top:8px;">Goes out now, when you send it</div><div class="lb-actions" style="margin-top:4px;">'
      + (l.phone ? (thanked ? '<span class="field-note">✓ ' + esc(first(l.first_name) || 'The family') + ' was texted after the yes.</span>' : '<button class="lb-btn" onclick="lwText(this, LeadRules.yesThanks(CP.lead, { me:(ccActor().name||\'\'), scripts:(DATA.ops_settings||{}).lead_scripts||{} }))">Thank-you text to ' + esc(first(l.first_name) || 'the family') + '</button>') : '')
      + (pl.partner ? (toldPartner ? '<span class="field-note">✓ ' + esc(pl.partner.name) + ' was told.</span>' : pl.ok !== 'yes' ? '<span class="field-note">' + (pl.ok === 'no' ? 'The family asked us not to update ' + esc(pl.partner.name) + '.' : 'Ask the family if ' + esc(pl.partner.name) + ' may hear how it went (Referral partner card).') + '</span>' : '<button class="lb-btn" onclick="lwPartnerDraft(this, \'outcome_started\')">Tell ' + esc(pl.partner.name) + ': they chose us</button>') : '')
      + '</div><div class="field-note" style="margin-top:4px;">Both are drafts in your words; nothing goes out by itself. Creating the client in AxisCare is the journey step below.</div></div>';
  }

  /* ── Settings: the script lines in her words ── */
  function scriptsFill(){
    const box = document.getElementById('lwScripts'), RR = R(); if(!box || !RR) return;
    const cur = (DATA.ops_settings || {}).lead_scripts || {};
    box.innerHTML = RR.SCRIPT_KEYS.map(k => '<div style="margin-top:8px;"><label style="font-size:12.5px;font-weight:700;color:var(--navy);display:block;margin-bottom:3px;">' + esc(RR.SCRIPT_LABEL[k]) + '</label>'
      + '<textarea data-script="' + k + '" rows="2" placeholder="' + esc(RR.SCRIPT_DEFAULT[k]) + '" style="width:100%;box-sizing:border-box;font-size:13px;">' + esc(cur[k] || '') + '</textarea></div>').join('')
      + '<div style="display:flex;gap:8px;align-items:center;margin-top:10px;"><button class="secondary" onclick="lwScriptsSave(this)">Save the script lines</button><span class="field-note" id="lwScriptsMsg"></span></div>';
  }
  async function scriptsSave(b){
    const out = {}; document.querySelectorAll('#lwScripts textarea[data-script]').forEach(t => { const v = t.value.trim(); if(v) out[t.dataset.script] = v; });
    const msg = document.getElementById('lwScriptsMsg'); if(b) b.disabled = true;
    const res = await tkMerge(m => { const was = JSON.stringify(m.lead_scripts || {}); m.lead_scripts = out; return was === JSON.stringify(out) ? [] : ['lead script lines: ' + (Object.keys(out).join(', ') || 'back to the standard wording')]; }, 'Lead script lines');
    if(b) b.disabled = false;
    if(res.error){ if(msg) msg.textContent = 'Could not save: ' + res.error.message; return; }
    DATA.ops_settings = Object.assign({}, DATA.ops_settings || {}, { lead_scripts:out }); if(msg) msg.textContent = 'Saved. Blank lines use the standard wording shown in grey.';
  }

  try{ const st = document.createElement('style'); st.textContent = [
    '#lwHost{margin-bottom:14px}.lw-grid{display:flex;gap:14px;flex-wrap:wrap;align-items:flex-start}.lw-main{flex:999 1 560px;min-width:0;display:flex;flex-direction:column;gap:14px}.lw-rail{flex:1 1 280px;min-width:0;display:flex;flex-direction:column;gap:14px}',
    '.lw-guide{border-left:4px solid #6B4FBB}.lw-gd-head{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px}.lw-gd-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.6fr);gap:14px}@media (max-width:900px){.lw-gd-grid{grid-template-columns:1fr}}',
    '.lw-gd-f{display:flex;gap:8px;font-size:13.5px;padding:2px 0}.lw-gd-f>.field-note{min-width:92px}.lw-gd-list{margin:0;padding-left:0;list-style:none;font-size:13.5px}.lw-gd-q{padding:3px 0 3px 22px;position:relative}.lw-gd-q:before{position:absolute;left:0;font-weight:800}.lw-gd-ok:before{content:"✓";color:#1E7B45}.lw-gd-ask:before{content:"?";color:#9A6412}.lw-gd-no:before{content:"✕";color:#B42318}.lw-gd-no{color:#B42318}.lw-gd-frame{min-height:120px;background:#FAFBFC;border:1px dashed var(--border);border-radius:8px;padding:8px}',
    '.lw-card{padding:14px 18px;margin:0}.lw-head{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap}.lw-head b{font-size:14px;color:var(--navy)}',
    '.lw-top-row{display:flex;gap:14px;align-items:flex-start;flex-wrap:wrap}.lw-story{font-size:14px}.lw-need{font-size:13px;color:var(--text-muted);margin-top:3px}',
    '.lw-moves{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.lw-moves select{width:auto;font-size:13px;padding:6px 10px;min-height:34px}',
    '.lw-steps{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;margin-top:12px}.lw-step{padding:8px 10px;border-radius:8px;min-width:0}.lw-step-k{font-size:11px;font-weight:800;letter-spacing:.05em;text-transform:uppercase}.lw-step-w{font-size:12px;margin-top:2px;overflow-wrap:anywhere}',
    '.lw-next{border-width:2px!important}.lw-next-head{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap}.lw-next-k{font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase}.lw-next-big{font-size:17px;font-weight:800}.lw-next-t{font-size:15.5px;font-weight:700;color:var(--navy);margin-top:6px}',
    '.lw-quote{margin-top:8px;background:var(--bg);border:1px solid var(--border);border-radius:8px;padding:10px 12px;font-size:13px}.lw-quote-k{font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--text-muted);margin-bottom:4px}',
    '.lw-script{margin-top:8px;background:#FFFBEB;border:1px solid #F3DDB3;border-radius:8px;padding:10px 12px;font-size:13px;white-space:pre-wrap}.lw-hint{color:var(--text-muted);margin-top:4px;white-space:normal}',
    '.lw-facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 24px;margin-top:10px;font-size:13px}.lw-fact{min-width:0}.lw-fact[role=button]{cursor:pointer}.lw-fact[role=button]:hover .lw-fact-v{text-decoration:underline}.lw-fact-k{font-size:11px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--text-muted)}.lw-fact-v{overflow-wrap:anywhere}',
    '.lw-miss{display:inline-block;padding:1px 8px;border-radius:12px;font-size:10.5px;font-weight:700;background:#fff;color:#B91C1C;border:1px dashed #DC2626}',
    '.lw-tl{margin-top:10px;max-height:460px;overflow-y:auto}.lw-tl-row{display:grid;grid-template-columns:120px minmax(0,1fr);gap:12px;padding:7px 0;border-top:1px solid var(--border);font-size:13px}.lw-tl-when{font-size:12px;color:var(--text-muted)}.lw-tl-family b{color:#B91C1C}.lw-tl-talked b{color:#15803D}.lw-tl-auto b{color:var(--text-muted);font-weight:600}.lw-tl-note b{font-weight:600}.lw-tl-stage b{color:var(--navy)}',
    '.lw-note{display:flex;gap:8px;margin-top:10px}.lw-note input{flex:1;font-size:13px}',
    '.lwq{display:grid;gap:12px}.lwq-sec{display:grid;gap:5px}.lwq-sec>b{font-size:13px;color:var(--navy)}.lwq-note{display:flex;gap:8px;align-items:flex-start}.lwq-note textarea{flex:1;font:inherit;font-size:13.5px;padding:7px 9px;border:1px solid var(--border);border-radius:8px}.lwq-list{display:grid;gap:3px;font-size:13px}.lwq-form{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.lwq-heard{display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin-top:3px}.lwq-heard .lb-btn{font-size:12px;padding:3px 9px}.lwq-form input,.lwq-form select{font-size:13px;padding:6px 8px;width:auto;flex:1 1 140px}',
    '.lw-handoff{margin-top:10px;padding:10px 12px;background:#F6F9FD;border:1px solid var(--border);border-radius:8px}',
    '.lw-rail-t{font-size:13.5px;color:var(--navy)}.lw-up{margin-top:8px;font-size:13px;display:flex;flex-direction:column;gap:6px}.lw-contacts{margin-top:8px;font-size:13px;display:flex;flex-direction:column;gap:8px}.lw-links{margin-top:6px;font-size:13px;display:flex;flex-direction:column;gap:4px}',
    '@media (max-width:720px){.lw-steps{grid-template-columns:repeat(2,minmax(0,1fr))}.lw-facts{grid-template-columns:1fr}.lw-tl-row{grid-template-columns:1fr;gap:2px}}'
  ].join(''); document.head.appendChild(st); }catch(e){}
  Object.assign(window, { lwCrosby, LeadWorkspace:{ render, active, people, waitingFor, handoffHtml }, lwRender:render, lwPartnerDraft:partnerDraft, lwPartnerOk:partnerOk, lwPartnerOwed:partnerOwed, lwPartnerFill:partnerFill, lwPartnerSave:partnerSave, lwActive:active, lwTab:tab, lwTrim:trim, lwLog, lwFollowUp, lwSchedule, lwOpenAsmt, lwDsds, lwYes, lwOwner, lwAi, lwNote, lwqNote, lwqPerson, lwqRef, lwqOpen, lwText, lwWaiting, lwScriptsFill:scriptsFill, lwScriptsSave:scriptsSave });
})();
