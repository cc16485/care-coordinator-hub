/* lead-touches.js · LEAD TOUCHES TODAY + the lead page's "Their wish" box (Samantha 2026-12-01, approved mockup
   https://claude.ai/artifact/Kn2fy2zHBNRMcQ4AD6Bfio, "Yes, build it"). The rules are lead-touches-rules.js (window.LeadTouches,
   the same file the server runs); this file only draws and saves.
   - At the top of the Leads page: each coordinator's families due today, with everything needed before dialing (their
     wish, who and why, quick facts, last time, how it ended, what we promised, the goal) and a text ready to send that
     she can change first. Send text goes out from the office line as her, and is logged on the lead. No STOP line.
   - On the lead page, under the Next box: Their wish (change it, and then it sticks), how it ended, what we promised,
     a close the Hub suggests (Close or Not now), and Undo when the Hub closed it.
   - Owners: who works which hours (ops_settings.lead_shifts) and the switches, in a small Settings box here.
   Shown while ops_settings.lead_touches_live is on, or as an owner's own preview (localStorage ltuPreview). */
(function(root){
  'use strict';
  const T = () => root.LeadTouches, R = () => root.LeadRules;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const PREVIEW = 'ltuPreview';
  const D = () => (typeof DATA !== 'undefined' ? DATA : root.DATA) || {};
  const S = () => D().ops_settings || {};
  const first = s => String(s || '').trim().split(/\s+/)[0] || '';
  const owner = () => typeof root.ccIsOwner === 'function' && root.ccIsOwner();
  const actor = () => (typeof root.ccActor === 'function' ? root.ccActor() : {}) || {};
  function preview(){ try{ return root.localStorage.getItem(PREVIEW) === '1'; }catch(e){ return false; } }
  function liveOn(){ return S().lead_touches_live === true; }
  function on(){ return !!T() && (liveOn() || (owner() && preview())); }
  function isOut(name){
    if(typeof root.leadTurnIsOut === 'function') return root.leadTurnIsOut(name);
    const t = T().chicago(new Date().toISOString()).ymd, f = first(name).toLowerCase();
    return !!f && (D().coordinator_staff || []).some(s => s && String(s.out_until || '').slice(0, 10) >= t && !(String(s.out_from || '').slice(0, 10) > t) && first(s.name).toLowerCase() === f);
  }
  function stageOf(l){ try{ return typeof root.ccLeadStage === 'function' ? root.ccLeadStage(l).k : null; }catch(e){ return null; } }
  function lead(id){ return (D().leads || []).find(x => x && String(x.id) === String(id)); }
  function people(){
    const ss = T().shiftSettings(S()).people.map(p => p.name);
    const rot = (S().lead_rotation && S().lead_rotation.people || []).filter(p => p && p.on !== false).map(p => first(p.name));
    const own = (D().leads || []).filter(l => l && !T().closed(l)).map(l => first(l.assigned_coordinator));
    return [...new Set(ss.concat(rot).concat(own).filter(Boolean))];
  }
  let VIEW = '';
  function viewer(){ const me = first(actor().name); const list = people(); if(VIEW && list.indexOf(VIEW) > -1) return VIEW; return list.indexOf(me) > -1 ? me : (list[0] || me); }

  /* ── style (once) ─────────────────────────────────────────────────────────────────────────────────────────────── */
  function style(){
    if(document.getElementById('ltuStyle')) return;
    const s = document.createElement('style'); s.id = 'ltuStyle';
    s.textContent = '.ltu{margin:0 0 16px;}.ltu-head{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;justify-content:space-between;margin-bottom:10px;}'
      + '.ltu-h{margin:0;font-size:20px;color:#0D365F;}.ltu-sub{font-size:13px;color:var(--text-muted,#55677a);}'
      + '.ltu-tabs{display:flex;gap:6px;flex-wrap:wrap;}.ltu-tab{border:1px solid #e4e1d8;background:#fff;border-radius:999px;padding:6px 14px;font-size:13px;cursor:pointer;color:#0D365F;min-height:34px;}.ltu-tab.on{background:#0D365F;color:#fff;border-color:#0D365F;}'
      + '.ltu-card{display:flex;flex-direction:column;gap:14px;}'
      + '.ltu-row{display:flex;flex-wrap:wrap;gap:18px;padding:16px 18px 16px 20px;background:#fff;border:1px solid #d6dbe1;border-left:5px solid #9DB0C3;border-radius:14px;box-shadow:0 1px 3px rgba(13,54,95,.08);}'
      + '.ltu-row.t-hot{border-left-color:#F0A63A;}.ltu-row.t-warm{border-left-color:#1F7A8C;}.ltu-row.t-cold{border-left-color:#9DB0C3;}.ltu-row.quiet{padding:10px 16px;box-shadow:none;}'
      + '.ltu-n{font-size:12px;font-weight:700;color:#55677a;}.ltu-stop{background:#f2f0e9;border-radius:9px;padding:8px 12px;font-size:13px;margin-top:6px;}'
      + '.ltu-l{flex:999 1 400px;min-width:0;display:flex;flex-direction:column;gap:6px;}.ltu-r{flex:1 1 340px;min-width:0;display:flex;flex-direction:column;gap:8px;}'
      + '.ltu-name{font-size:16px;font-weight:700;color:#0D365F;cursor:pointer;background:none;border:0;padding:0;text-align:left;}.ltu-chip{font-size:11.5px;font-weight:700;padding:2px 9px;border-radius:999px;}'
      + '.ltu-hot{background:#FDE9CC;color:#7A4A06;}.ltu-warm{background:#EAF4F6;color:#14606F;}.ltu-cold{background:#EEF0F3;color:#3C4E60;}'
      + '.ltu-k{color:#0D365F;font-weight:700;}.ltu-line{font-size:13.5px;color:#16283a;}.ltu-muted{font-size:12.5px;color:var(--text-muted,#55677a);}'
      + '.ltu-wish{background:#FDE9CC;border-radius:9px;padding:8px 12px;font-size:13.5px;}.ltu-wish b{color:#7A4A06;}.ltu-nowish{background:#f2f0e9;border-radius:9px;padding:8px 12px;font-size:13px;}'
      + '.ltu-ended{background:#faf9f6;border-radius:8px;padding:7px 11px;font-size:13.5px;}.ltu-promise{font-size:13.5px;color:#7A4A06;}.ltu-goal{font-size:13.5px;color:#14606F;}'
      + '.ltu-facts{display:flex;flex-wrap:wrap;gap:5px;}.ltu-fact{font-size:12.5px;padding:3px 9px;border-radius:7px;background:#f2f0e9;}'
      + '.ltu-draft{background:#EAF4F6;border-radius:12px;padding:12px 14px;display:flex;flex-direction:column;gap:6px;}.ltu-draft label{font-size:11.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#14606F;}'
      + '.ltu-draft textarea{width:100%;box-sizing:border-box;resize:vertical;font:inherit;font-size:14px;line-height:1.45;border:1px solid #8FD1C7;border-radius:9px;padding:9px 11px;background:#fff;}'
      + '.ltu-btns{display:flex;gap:7px;flex-wrap:wrap;}.ltu-btn{min-height:40px;padding:0 14px;border-radius:9px;border:1px solid #e4e1d8;background:#fff;color:#0D365F;font-size:13.5px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;}'
      + '.ltu-btn.go{background:#1F7A8C;border-color:#1F7A8C;color:#fff;font-weight:600;}.ltu-btn:disabled{opacity:.6;cursor:default;}.ltu-done{font-size:13px;color:#1F7A8C;font-weight:600;}'
      + '.ltu-foot{display:flex;flex-wrap:wrap;gap:10px;margin-top:10px;}.ltu-note{flex:1 1 300px;background:#fff;border:1px solid #e4e1d8;border-radius:12px;padding:12px 14px;font-size:13px;color:var(--text-muted,#55677a);}'
      + '.ltu-lp{border-color:#F0A63A;}.ltu-lp .lw-next-k{color:#7A4A06;}';
    document.head.appendChild(s);
  }

  /* ── one family ───────────────────────────────────────────────────────────────────────────────────────────────── */
  function tempOf(l){ const v = String(l.lead_temp && l.lead_temp.v || '').toLowerCase(); return ['hot', 'warm', 'cold'].indexOf(v) > -1 ? v : ''; }
  function wishHtml(l, withEdit){
    const w = T().wish(l), id = esc(l.id);
    if(w) return '<div class="ltu-wish"><b>Their wish:</b> ' + esc(T().wishWords(l)) + (w.said ? ' <span class="ltu-muted">("' + esc(w.said) + '")</span>' : '')
      + ' <span class="ltu-muted">' + esc(w.from || (w.by === 'hub' ? 'heard by the Hub' : '')) + '</span>'
      + (withEdit ? ' <button class="linklike" onclick="LTU.editWish(\'' + id + '\', this)">change</button>' : '') + '</div>';
    return '<div class="ltu-nowish"><span class="ltu-k">How and when to reach them:</span> not said yet. Ask: "What is the best way and time to reach you?"'
      + (withEdit ? ' <button class="linklike" onclick="LTU.editWish(\'' + id + '\', this)">add it</button>' : '') + '</div>';
  }
  function facts(l){
    const RR = R(), today = T().chicago(new Date().toISOString()).ymd, out = [];
    try{ const s = RR.desiredStartWords(l, today); if(s) out.push(['Start', s]); }catch(e){}
    try{ const h = RR.scheduleWords(l); if(h) out.push(['Hours', h]); }catch(e){}
    if(l.funding_source) out.push(['Pays', (RR.PAYER_WORDS || {})[l.funding_source] || l.funding_source]);
    if(l.quoted_price_amount) out.push(['Quoted', String(l.quoted_price_amount)]);
    if(l.client_city) out.push(['Town', l.client_city]);
    return out;
  }
  function whyOf(l){ try{ return R().whyCalled(l) || ''; }catch(e){ return String(l.why_called || '').trim(); } }
  function lastOf(l){ try{ return R().lastEventWords(l, new Date().toISOString()) || ''; }catch(e){ return ''; } }
  const CH = { call:'Call', text:'Text', email:'Email' };
  function rowHtml(x){
    const l = x.lead, t = x.t, id = esc(l.id), tp = tempOf(l), e = T().ended(l), p = T().promise(l), fs = facts(l), why = whyOf(l), last = lastOf(l);
    const draft = T().draftText(l, { me:actor().name || '', t });
    const tel = String(l.phone || '').replace(/[^\d+]/g, '');
    return '<div class="ltu-row' + (tp ? ' t-' + tp : '') + '" data-lead="' + id + '"><div class="ltu-l">'
      + '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">' + (x.n ? '<span class="ltu-n">' + x.n + ' of ' + x.of + '</span>' : '') + '<button class="ltu-name" onclick="LTU.open(\'' + id + '\')">' + esc(T().who(l)) + '</button>'
      + (tp ? '<span class="ltu-chip ltu-' + tp + '">' + tp.charAt(0).toUpperCase() + tp.slice(1) + '</span>' : '')
      + '<span class="ltu-muted">' + esc(t.words) + (x.covering ? ' · covering for ' + esc(x.covering) : '') + '</span></div>'
      + '<div class="ltu-muted">' + esc([l.phone, l.email, l.source].filter(Boolean).join(' · ')) + '</div>'
      + wishHtml(l, true)
      + (why ? '<div class="ltu-line"><span class="ltu-k">Who and why:</span> ' + esc(why) + '</div>' : '')
      + (fs.length ? '<div class="ltu-facts">' + fs.map(f => '<span class="ltu-fact"><span class="ltu-muted">' + esc(f[0]) + '</span> ' + esc(f[1]) + '</span>').join('') + '</div>' : '')
      + (last ? '<div class="ltu-line"><span class="ltu-k">Last time:</span> ' + esc(last) + '</div>' : '')
      + (e ? '<div class="ltu-ended"><span class="ltu-k">How it ended:</span> ' + esc(e.words) + (e.from ? ' <span class="ltu-muted">(' + esc(e.from) + ')</span>' : '') + '</div>' : '')
      + (p ? '<div class="ltu-promise"><b>We promised:</b> ' + esc(p.words) + '</div>' : '')
      + '<div class="ltu-goal"><b>This touch:</b> ' + esc((CH[t.channel] || 'Call') + (t.kind === 'park' ? '. Five tries with no answer.' : '')) + '</div>'
      + '</div><div class="ltu-r">'
      + (t.kind === 'park'
        ? '<div class="ltu-draft"><span class="ltu-muted">Five tries and no answer. Send the last check-in below, then close the lead as Unable to reach.</span></div>'
        : '')
      + (l.phone ? '<div class="ltu-draft"><label for="ltuT-' + id + '">Text, ready to send · change anything first</label><textarea id="ltuT-' + id + '" rows="4">' + esc(draft) + '</textarea>'
        + '<span class="ltu-muted">What is in the box is what goes out, from the office line, as you.</span></div>' : '<div class="ltu-muted">No phone number on this lead.</div>')
      + '<div class="ltu-btns">'
      + (l.phone ? '<button class="ltu-btn go" onclick="LTU.sendText(\'' + id + '\', this)">Send text</button>' : '')
      + (tel ? '<a class="ltu-btn" href="tel:' + esc(tel) + '">Call</a><button class="ltu-btn" onclick="LTU.logCall(\'' + id + '\', this)">Log the call</button>' : '')
      + (l.email ? '<button class="ltu-btn" onclick="LTU.email(\'' + id + '\', this)">Email</button>' : '')
      + (t.kind === 'park' ? '<button class="ltu-btn" onclick="LTU.closeUnable(\'' + id + '\', this)">Close: Unable to reach</button>' : '')
      + '<button class="ltu-btn" onclick="LTU.stop(\'' + id + '\', this)">Stop follow-up</button>'
      + '</div><span class="ltu-muted" id="ltuM-' + id + '"></span></div></div>';
  }
  function doneHtml(x){
    const l = x.lead, today = T().chicago(new Date().toISOString()).ymd;
    const last = (l.contact_events || []).filter(e => e && e.actor === 'human' && e.direction === 'out' && T().chicago(e.at).ymd === today).pop();
    const what = last ? ({ call:'Called', sms:'Texted', text:'Texted', email:'Emailed' }[last.channel] || 'Touched') + ' at ' + T().clock(last.at) + (last.outcome && last.channel === 'call' ? ' (' + String(last.outcome).replace(/_/g, ' ') + ')' : '') : 'Done';
    return '<div class="ltu-row quiet" style="opacity:.75;"><div class="ltu-l"><button class="ltu-name" onclick="LTU.open(\'' + esc(l.id) + '\')">' + esc(T().who(l)) + '</button></div><div class="ltu-r"><span class="ltu-done">' + esc(what) + '</span></div></div>';
  }
  function listHtml(){
    const who = viewer(), list = people(), now = new Date().toISOString();
    const r = T().touchesFor(D().leads || [], who, { now, settings:S(), isOut, stageOf });
    const tabs = (owner() || list.indexOf(first(actor().name)) < 0) && list.length > 1
      ? '<div class="ltu-tabs">' + list.map(n => '<button class="ltu-tab' + (n === who ? ' on' : '') + '" onclick="LTU.view(\'' + esc(n) + '\')">' + esc(n) + '</button>').join('') + '</div>' : '';
    return '<div class="ltu"><div class="ltu-head"><div><h2 class="ltu-h">Lead touches today' + (who ? ' · ' + esc(who) : '') + '</h2>'
      + '<div class="ltu-sub">' + r.due.length + ' due · ' + r.done.length + ' done today. A call, a text or an email each count. Nothing goes to a family unless you send it.'
      + (!liveOn() ? ' <b>Owner preview</b> (only you see this). <button class="linklike" onclick="LTU.preview(false)">Hide it</button>' : '') + '</div></div><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">' + tabs + (root.CallGrade ? root.CallGrade.headerHtml() : '') + '</div></div>'
      + (r.due.length ? '<div class="ltu-card">' + r.due.map((x, i) => rowHtml(Object.assign({}, x, { n:i + 1, of:r.due.length }))).join('') + '</div>' : '<div class="ltu-card"><div class="ltu-row quiet"><span class="ltu-done">Everyone due today has been reached. Thank you.</span></div></div>')
      + (r.done.length ? '<details style="margin-top:8px;"><summary class="ltu-muted" style="cursor:pointer;">Done today (' + r.done.length + ')</summary><div class="ltu-card" style="margin-top:6px;">' + r.done.map(doneHtml).join('') + '</div></details>' : '')
      + (owner() ? settingsHtml() : '') + '</div>';
  }
  function mount(){
    const board = document.getElementById('lbBoard'); if(!board) return;
    let box = document.getElementById('ltuBox');
    if(!on() && !owner()){ if(box) box.remove(); return; }
    style();
    if(!box){ box = document.createElement('div'); box.id = 'ltuBox'; board.parentNode.insertBefore(box, board); }
    if(!on()){ box.innerHTML = '<div class="ltu-muted" style="margin:0 0 10px;">New: <b>Lead touches today</b> (each coordinator\'s families due today, with a text ready to send). Off for the team. <button class="linklike" onclick="LTU.preview(true)">Preview it (only you)</button></div>'; return; }
    const keep = {}; box.querySelectorAll('textarea[id^="ltuT-"]').forEach(t => { if(t.value !== t.defaultValue) keep[t.id] = t.value; });   /* never throw away what she typed */
    box.innerHTML = listHtml();
    Object.keys(keep).forEach(k => { const t = document.getElementById(k); if(t) t.value = keep[k]; });
  }
  function redraw(){ try{ mount(); }catch(e){ console.warn('[lead touches]', e); } try{ if(typeof root.lwRender === 'function') root.lwRender(); }catch(e){} }

  /* ── doing things ─────────────────────────────────────────────────────────────────────────────────────────────── */
  function setComms(l){ try{ root.commsLead = l; }catch(e){} try{ commsLead = l; }catch(e){} }   // eslint-disable-line no-undef
  function say(id, m){ const el = document.getElementById('ltuM-' + id); if(el) el.textContent = m; }
  async function save(l){ if(typeof root.persist === 'function') await root.persist('leads', l); try{ if(typeof root.opsReconcileLeads === 'function') root.opsReconcileLeads(); }catch(e){} }
  async function sendText(id, btn){
    const l = lead(id); if(!l) return; const ta = document.getElementById('ltuT-' + id), text = String(ta && ta.value || '').trim();
    if(!text){ say(id, 'The text is empty.'); return; }
    if(l.do_not_contact){ const ask = typeof root.ccConfirm === 'function' ? await root.ccConfirm('This family asked us not to contact them. Send anyway, because they asked for this reply?') : false; if(!ask) return; }
    btn.disabled = true; say(id, 'Sending…');
    try{
      setComms(l);
      await root.commsCall({ action:'send_sms', message:text });
      root.ldPush(l, { channel:'sms', direction:'out', outcome:'sent', actor:'human', by:actor().email || '', ref:text.slice(0, 120), note:'lead touch' });
      if(l.next_text && !l.next_text.used_at) l.next_text.used_at = new Date().toISOString();
      await save(l); if(typeof root.ccToast === 'function') root.ccToast('Sent to ' + (first(l.first_name) || 'them') + '.'); redraw();
    }catch(e){ btn.disabled = false; say(id, 'Could not send: ' + (e && e.message || e)); }
  }
  function logCall(id, btn){ if(typeof root.lbLog === 'function') root.lbLog(id, btn); else if(typeof root.LeadsBoard !== 'undefined' && root.LeadsBoard.log) root.LeadsBoard.log(id, btn); }
  function email(id, btn){
    const l = lead(id); if(!l || typeof root.ccPopOpen !== 'function') return;
    const ta = document.getElementById('ltuT-' + id), body = String(ta && ta.value || T().draftText(l, { me:actor().name || '' }));
    const el = root.ccPopOpen(btn, '<div style="font-size:13.5px;font-weight:700;margin-bottom:6px;">Email ' + esc(first(l.first_name) || 'them') + ' at ' + esc(l.email) + '</div>'
      + '<label class="ltu-muted" for="ltuES">Subject</label><input id="ltuES" style="width:100%;box-sizing:border-box;margin:3px 0 8px;padding:7px 9px;border:1px solid #e4e1d8;border-radius:8px;" value="Checking in from Caring Companions">'
      + '<label class="ltu-muted" for="ltuEB">Message (change anything first)</label><textarea id="ltuEB" rows="8" style="width:100%;box-sizing:border-box;margin-top:3px;padding:8px 10px;border:1px solid #e4e1d8;border-radius:8px;font:inherit;font-size:13.5px;">' + esc(body) + '</textarea>'
      + '<div style="display:flex;gap:8px;margin-top:10px;align-items:center;"><button class="primary" id="ltuEGo">Send email</button><button class="ghost" id="ltuENo">Cancel</button><span class="field-note" id="ltuEMsg"></span></div>', { width:420 });
    el.querySelector('#ltuENo').onclick = root.ccPopClose;
    el.querySelector('#ltuEGo').onclick = async () => {
      const sub = el.querySelector('#ltuES').value.trim(), msg = el.querySelector('#ltuEB').value.trim(), go = el.querySelector('#ltuEGo'), m = el.querySelector('#ltuEMsg');
      if(!sub || !msg){ m.textContent = 'A subject and a message, please.'; return; }
      go.disabled = true; m.textContent = 'Sending…';
      try{ setComms(l); await root.commsCall({ action:'send_email', subject:sub, message:msg });
        root.ldPush(l, { channel:'email', direction:'out', outcome:'sent', actor:'human', by:actor().email || '', ref:sub.slice(0, 120), note:'lead touch' });
        await save(l); root.ccPopClose(); if(typeof root.ccToast === 'function') root.ccToast('Email sent.'); redraw(); }
      catch(e){ go.disabled = false; m.textContent = 'Could not send: ' + (e && e.message || e); }
    };
  }
  async function closeUnable(id, btn){
    const l = lead(id); if(!l) return;
    const ok = typeof root.ccConfirm === 'function' ? await root.ccConfirm('Close ' + T().who(l) + ' as Unable to reach? It leaves the lists. "Not lost after all" on the lead page brings them back.') : true; if(!ok) return;
    btn.disabled = true;
    Object.assign(l, R().lostRecord(l, 'unable_to_reach', 'Five tries, no answer') || {});
    R().setStatus(l, 'Lost', { by:actor().email || '', why:'Five tries, no answer' });
    await save(l); redraw();
  }
  /* stop following up (the lead stays open; they come back on their own if the family reaches out) */
  const STOP_WHY = ['Not interested right now', 'Already has care', 'Wrong number or not a family', 'Going with CDS or Medicaid', 'We decided not to'];
  function stop(id, btn){
    const l = lead(id); if(!l || typeof root.ccPopOpen !== 'function') return;
    root.ccPopOpen(btn, '<div style="font-size:13.5px;font-weight:700;margin-bottom:6px;">Stop following up with ' + esc(T().who(l)) + '?</div>'
      + '<div class="ltu-muted" style="margin-bottom:8px;">They move to Inactive: off the board, the list and the emails. The lead stays open. If they text, email or we talk on a call, they come back on their own.</div>'
      + '<label class="ltu-muted" for="ltuStW">Why</label><select id="ltuStW" style="width:100%;margin:3px 0 8px;">' + STOP_WHY.map(w => '<option>' + esc(w) + '</option>').join('') + '<option value="">Other (say why)</option></select>'
      + '<input id="ltuStN" placeholder="A few words (optional)" style="width:100%;box-sizing:border-box;margin-bottom:8px;">'
      + '<div class="ltu-btns"><button class="ltu-btn go" id="ltuStGo">Stop follow-up</button><button class="ltu-btn" onclick="ccPopClose()">Cancel</button></div><div class="ltu-muted" id="ltuStM"></div>');
    const go = document.getElementById('ltuStGo');
    go.onclick = async () => {
      const pick = document.getElementById('ltuStW').value, note = String(document.getElementById('ltuStN').value || '').trim();
      const why = [pick, note].filter(Boolean).join(': ');
      if(!why){ document.getElementById('ltuStM').textContent = 'Say why in a few words.'; return; }
      go.disabled = true; T().stopFollowUp(l, why, actor().email || '');
      try{ await save(l); root.ccPopClose(); if(typeof root.ccToast === 'function') root.ccToast('Moved to Inactive. They come back if they reach out.'); try{ if(typeof root.renderLeadsStarts === 'function') root.renderLeadsStarts(); }catch(e){} redraw(); }
      catch(e){ go.disabled = false; document.getElementById('ltuStM').textContent = 'Not saved: ' + (e && e.message || e); }
    };
  }
  async function restart(id, btn){ const l = lead(id); if(!l) return; btn.disabled = true; T().bringBack(l, actor().email || ''); await save(l); try{ if(typeof root.renderLeadsStarts === 'function') root.renderLeadsStarts(); }catch(e){} redraw(); }
  function open(id){ if(typeof root.openLeadProfile === 'function') root.openLeadProfile(id, 'summary'); }
  function view(n){ VIEW = n; mount(); }
  function setPreview(onOff){ try{ if(onOff) root.localStorage.setItem(PREVIEW, '1'); else root.localStorage.removeItem(PREVIEW); }catch(e){} redraw(); }

  /* their wish: a person sets it, and then it sticks */
  function editWish(id, btn){
    const l = lead(id); if(!l || typeof root.ccPopOpen !== 'function') return; const w = T().wish(l) || {};
    const opt = (v, t) => '<option value="' + v + '"' + (w.how === v ? ' selected' : '') + '>' + t + '</option>';
    const el = root.ccPopOpen(btn, '<div style="font-size:13.5px;font-weight:700;margin-bottom:8px;">How and when to reach ' + esc(first(l.first_name) || 'them') + '</div>'
      + '<label class="ltu-muted" for="ltuWH">Their way</label><select id="ltuWH" style="width:100%;margin:3px 0 8px;">' + opt('', 'Any') + opt('call', 'Call') + opt('text', 'Text') + opt('email', 'Email') + '</select>'
      + '<div style="display:flex;gap:8px;"><div style="flex:1;"><label class="ltu-muted" for="ltuWS">After</label><input id="ltuWS" type="time" value="' + esc(w.start || '') + '" style="width:100%;"></div>'
      + '<div style="flex:1;"><label class="ltu-muted" for="ltuWE">Before</label><input id="ltuWE" type="time" value="' + esc(w.end || '') + '" style="width:100%;"></div></div>'
      + '<label class="ltu-muted" for="ltuWN" style="display:block;margin-top:8px;">Not before (a date they gave)</label><input id="ltuWN" type="date" value="' + esc(w.not_before || '') + '" style="width:100%;">'
      + '<label class="ltu-muted" for="ltuWW" style="display:block;margin-top:8px;">In their words</label><input id="ltuWW" value="' + esc(w.said || w.words || '') + '" placeholder="Text me, I am at work until 3" style="width:100%;box-sizing:border-box;">'
      + '<div style="display:flex;gap:8px;margin-top:10px;"><button class="primary" id="ltuWGo">Save</button><button class="ghost" id="ltuWNo">Cancel</button>' + (T().wish(l) ? '<button class="linklike" id="ltuWClr">Clear</button>' : '') + '</div>', { width:340 });
    el.querySelector('#ltuWNo').onclick = root.ccPopClose;
    const clr = el.querySelector('#ltuWClr'); if(clr) clr.onclick = async () => { l.contact_wish = null; await save(l); root.ccPopClose(); redraw(); };
    el.querySelector('#ltuWGo').onclick = async () => {
      const said = el.querySelector('#ltuWW').value.trim();
      T().setWish(l, { how:el.querySelector('#ltuWH').value, start:el.querySelector('#ltuWS').value, end:el.querySelector('#ltuWE').value, not_before:el.querySelector('#ltuWN').value, said, words:'' }, actor().name || actor().email || 'a person');
      if(said && !l.contact_wish.how && !l.contact_wish.start && !l.contact_wish.end && !l.contact_wish.not_before) l.contact_wish.words = said;
      await save(l); root.ccPopClose(); redraw();
    };
  }
  async function promiseDone(id){ const l = lead(id); if(!l || !l.our_promise) return; l.our_promise.done = true; l.our_promise.done_at = new Date().toISOString(); l.our_promise.done_by = actor().email || ''; await save(l); redraw(); }
  async function closeAsSuggested(id, btn){
    const l = lead(id); if(!l || !l.close_suggest) return; const c = l.close_suggest, key = c.key === 'do_not_contact' ? 'no_longer_needs' : c.key;
    btn.disabled = true;
    Object.assign(l, R().lostRecord(l, key, c.said ? 'They said: "' + c.said + '"' : '') || {});
    if(c.key === 'do_not_contact'){ l.do_not_contact = true; l.do_not_contact_at = new Date().toISOString(); l.do_not_contact_reason = c.said || 'Asked us to stop'; }
    R().setStatus(l, 'Lost', { by:actor().email || '', why:'Closed from the Hub\'s suggestion: ' + (T().AUTO_CLOSE[c.key] || c.key) });
    l.close_suggest_done = Object.assign({}, c, { closed_at:new Date().toISOString(), by:actor().email || '' }); delete l.close_suggest;
    await save(l); redraw();
  }
  async function notNow(id){ const l = lead(id); if(!l || !l.close_suggest) return; l.close_suggest_dismissed = Object.assign({}, l.close_suggest, { at:new Date().toISOString(), by:actor().email || '' }); delete l.close_suggest; await save(l); redraw(); }
  async function undo(id, btn){ const l = lead(id); if(!l) return; btn.disabled = true; T().undoClose(l, actor().email || ''); await save(l); redraw(); }

  /* the lead page box (lead-workspace.js puts it under the Next box) */
  function leadHtml(l){
    if(!on() || !l) return ''; style();
    const id = esc(l.id);
    if(l.status === 'Lost' && l.hub_closed){
      const h = l.hub_closed;
      return '<div class="card lw-card ltu-lp"><div class="lw-next-k">Closed by the Hub</div><div class="lw-next-t">' + esc(T().AUTO_CLOSE[h.key] || h.key) + '</div>'
        + '<div class="field-note">' + (h.said ? 'They said: "' + esc(h.said) + '"' : '') + (h.from ? ' (' + esc(h.from) + ')' : '') + '</div>'
        + '<div class="lb-actions" style="margin-top:8px;"><button class="lb-btn" onclick="LTU.undo(\'' + id + '\', this)">Undo, reopen the lead</button></div></div>';
    }
    if(T().closed(l)) return '';
    const ia = T().inactive(l, { stage:stageOf(l) });
    if(ia){
      const st = l.touch_stop, d = new Date(ia.since || '');
      const by = st && st.by ? ' by ' + esc(String(st.by).split('@')[0].replace(/^./, c => c.toUpperCase())) : '';
      return '<div class="card lw-card ltu-lp"><div class="lw-next-k">Reaching them</div><div class="ltu-stop"><b>Inactive</b>' + (isNaN(d) ? '' : ' since ' + (d.getMonth() + 1) + '/' + d.getDate()) + by + ': ' + esc(ia.words)
        + '. Off the board and the touches list. They come back on their own if they text, call or email.'
        + ' <button class="lb-btn" onclick="LTU.restart(\'' + id + '\', this)">Bring back</button></div></div>';
    }
    const e = T().ended(l), p = T().promise(l), c = l.close_suggest, t = T().touch(l, {});
    return '<div class="card lw-card ltu-lp"><div class="lw-next-k">Reaching them</div>'
      + wishHtml(l, true)
      + (t.kind !== 'none' ? '<div class="ltu-goal" style="margin-top:6px;"><b>' + esc(t.words) + ':</b> ' + esc((CH[t.channel] || 'Call') + ' · ' + (t.due ? 'due now' : T().dayWords(t.day, T().chicago(new Date().toISOString()).ymd) + ' ' + T().clock(t.at))) + '</div>' : '')
      + (e ? '<div class="ltu-ended" style="margin-top:6px;"><span class="ltu-k">How it ended:</span> ' + esc(e.words) + (e.from ? ' <span class="ltu-muted">(' + esc(e.from) + ')</span>' : '') + '</div>' : '')
      + (p ? '<div class="ltu-promise" style="margin-top:6px;"><b>We promised:</b> ' + esc(p.words) + ' <button class="linklike" onclick="LTU.promiseDone(\'' + id + '\')">done</button></div>' : '')
      + (c ? '<div class="ltu-nowish" style="margin-top:8px;"><b>The Hub heard:</b> "' + esc(c.said) + '"' + (c.from ? ' (' + esc(c.from) + ')' : '') + '. Close as <b>' + esc(T().AUTO_CLOSE[c.key] || c.key) + '</b>?'
        + ' <button class="lb-btn" onclick="LTU.closeAsSuggested(\'' + id + '\', this)">Close it</button> <button class="linklike" onclick="LTU.notNow(\'' + id + '\')">Not now</button></div>' : '')
      + '<div style="margin-top:8px;"><button class="linklike" onclick="LTU.stop(\'' + id + '\', this)">Stop follow-up</button></div>'
      + '</div>';
  }

  /* ── owner settings: who works when, the emails, the switches ─────────────────────────────────────────────────── */
  const SW = [
    ['lead_touches_live', 'Lead touches list on for everyone', 'The list at the top of Leads and the Reaching them box on each lead.'],
    ['lead_read_live', 'The Hub reads calls and texts onto leads', 'How it ended, what we promised, their wish, Hot, Warm or Cold, and a fresh text draft.'],
    ['lead_auto_close_live', 'The Hub may close a lead', 'Only when the family said it plainly (passed away, cannot afford it, went elsewhere, stop calling). Undo on the lead. Off: it only suggests.'],
    ['lead_touch_emails_live', 'Coordinator lead emails and the 4:30 PM check', 'Each coordinator gets her families by email at her time; you get one line at 4:30 PM naming anyone not touched.']
  ];
  function settingsHtml(){
    const s = S(), ss = T().shiftSettings(s), em = (s.lead_touch_emails && s.lead_touch_emails.people) || [];
    const rows = (ss.people.length ? ss.people : [{ name:'Krystal', start:'06:00', end:'12:00', days:[1, 2, 3, 4, 5] }, { name:'Mary', start:'12:00', end:'17:00', days:[1, 2, 3, 4, 5] }]);
    const emailAt = n => { const p = em.find(x => x && first(x.name).toLowerCase() === first(n).toLowerCase()); return p && p.at || ''; };
    return '<details style="margin-top:10px;"><summary class="ltu-muted" style="cursor:pointer;">Settings (owners): who gets new leads, the emails, the switches</summary><div class="ltu-card" style="padding:14px 16px;margin-top:6px;">'
      /* 2026-12-17 (her words: "I would like the leads to be Mary's responsibility - she is growth", then "B"): one person can own every new lead */
      + '<div class="ltu-line" style="margin-bottom:6px;"><label><b>Every new lead belongs to</b> <select id="ltuSOwner" onchange="LTU.ownerNote()" style="font:inherit;padding:3px 6px;"><option value="">whoever is working when it comes in</option>'
        + rows.map(p => '<option value="' + esc(p.name) + '"' + (ss.owner && first(ss.owner).toLowerCase() === first(p.name).toLowerCase() ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select></label></div>'
      + '<div class="ltu-line ltu-muted" id="ltuSOwnerNote" style="margin-bottom:6px;">' + esc(ownerWords(ss.owner)) + '</div>'
      + '<table style="border-collapse:collapse;font-size:13px;"><thead><tr><th style="text-align:left;padding:4px 8px;">Name</th><th style="padding:4px 8px;">From</th><th style="padding:4px 8px;">To</th><th style="padding:4px 8px;">Her lead email at</th></tr></thead><tbody>'
      + rows.map((p, i) => '<tr><td style="padding:4px 8px;"><input id="ltuSN' + i + '" value="' + esc(p.name) + '" style="width:110px;" aria-label="Name ' + (i + 1) + '"></td>'
        + '<td style="padding:4px 8px;"><input id="ltuSS' + i + '" type="time" value="' + esc(p.start) + '" aria-label="From"></td><td style="padding:4px 8px;"><input id="ltuSE' + i + '" type="time" value="' + esc(p.end) + '" aria-label="To"></td>'
        + '<td style="padding:4px 8px;"><input id="ltuSM' + i + '" type="time" value="' + esc(emailAt(p.name) || (i === 0 ? '06:00' : '12:45')) + '" aria-label="Email time"></td></tr>').join('')
      + '</tbody></table>'
      + '<label class="ltu-muted" style="display:flex;gap:6px;align-items:center;margin-top:8px;"><input type="checkbox" id="ltuSLive"' + (ss.live ? ' checked' : '') + '> New leads by who is working (off: the old turns)</label>'
      + '<div style="margin-top:8px;"><button class="primary" onclick="LTU.saveShifts(this)" style="padding:6px 14px;font-size:13px;">Save hours</button> <span class="ltu-muted" id="ltuSMsg"></span></div>'
      + '<div style="margin-top:12px;border-top:1px solid #f2f0e9;padding-top:10px;display:flex;flex-direction:column;gap:8px;">'
      + SW.map(w => '<label style="display:flex;gap:8px;align-items:flex-start;font-size:13px;"><input type="checkbox"' + (s[w[0]] === true ? ' checked' : '') + ' onchange="LTU.toggle(\'' + w[0] + '\', this)"><span><b>' + esc(w[1]) + '</b><br><span class="ltu-muted">' + esc(w[2]) + '</span></span></label>').join('')
      + '</div></div></details>';
  }
  function ownerWords(name){
    return name ? 'The hours below say who makes the first call. When ' + name + ' is not in, whoever is working gets the 5-minute text and calls. The lead stays ' + name + '\'s and nothing counts against ' + name + '. With nobody in, the text goes to ' + name + '. When ' + name + ' is marked out, new leads go to whoever is working.'
      : 'New leads go to whoever is working when they come in. Nights and weekends take turns. When someone is off, the other covers. Weekdays only.';
  }
  function ownerNote(){ const s = document.getElementById('ltuSOwner'), n = document.getElementById('ltuSOwnerNote'); if(s && n) n.textContent = ownerWords(s.value); }
  async function saveShifts(btn){
    const msg = document.getElementById('ltuSMsg'), people = [], emails = [];
    for(let i = 0; i < 6; i++){
      const n = document.getElementById('ltuSN' + i); if(!n) break;
      const name = first(n.value), start = document.getElementById('ltuSS' + i).value, end = document.getElementById('ltuSE' + i).value, at = document.getElementById('ltuSM' + i).value;
      if(!name) continue;
      if(!start || !end || end <= start){ if(msg) msg.textContent = name + ': the hours need a From before the To.'; return; }
      const st = (D().coordinator_staff || []).find(s => s && first(s.name).toLowerCase() === name.toLowerCase());
      const mail = String((st && st.email) || '').toLowerCase();
      people.push({ name, email:mail, start, end, days:[1, 2, 3, 4, 5], on:true });
      if(at) emails.push({ name, email:mail, at });
    }
    if(!people.length){ if(msg) msg.textContent = 'Add at least one person.'; return; }
    const live = !!(document.getElementById('ltuSLive') || {}).checked;
    const pick = first((document.getElementById('ltuSOwner') || {}).value || ''), owner = people.some(p => p.name.toLowerCase() === pick.toLowerCase()) ? pick : '';
    btn.disabled = true;
    const out = await root.tkMerge(m => {
      m.lead_shifts = Object.assign({ live, people }, owner ? { owner } : {}, { set_by:actor().name || '', set_at:new Date().toISOString() });
      if(live && !m.lead_shifts_live_since) m.lead_shifts_live_since = new Date().toISOString();
      m.lead_touch_emails = Object.assign({}, m.lead_touch_emails || {}, { people:emails, owner_check:(m.lead_touch_emails && m.lead_touch_emails.owner_check) || { email:'samantha@mo-care.com', at:'16:30' } });
      return ['lead hours: ' + people.map(p => p.name + ' ' + p.start + '-' + p.end).join(', ') + (owner ? '; every new lead is ' + owner + '\'s' : '') + (live ? ' (on)' : ' (off)')];
    }, 'lead hours');
    btn.disabled = false; if(msg) msg.textContent = out.error ? 'Not saved: ' + out.error : 'Saved.'; redraw();
  }
  async function toggle(key, box){
    const v = !!box.checked, out = await root.tkMerge(m => { m[key] = v; if(v && !m[key + '_since']) m[key + '_since'] = new Date().toISOString(); return [key + (v ? ' ON' : ' OFF')]; }, 'lead touches');
    if(out.error){ box.checked = !v; alert('Not saved: ' + out.error); } redraw();
  }

  const api = { on, liveOn, mount, leadHtml, sendText, logCall, email, closeUnable, stop, restart, open, view, preview:setPreview, editWish, promiseDone, closeAsSuggested, notNow, undo, saveShifts, ownerNote, toggle, _listHtml:listHtml };
  root.LTU = api;
})(typeof window !== 'undefined' ? window : globalThis);
