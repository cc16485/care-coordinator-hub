/* =====================================================================================================================
   VA AUTHORIZATIONS TRACKER (Samantha 2026-12-18, "Build it now"). Behind ops_settings.va_tracker_live (off until she turns
   it on; an owner can preview it in their own browser).
   Why: a real VA Community Care authorization (Homemaker / Home Health Aide) arrived in July 2026 and was never started,
   and VA leads sat uncalled. One small list on the Leads page that says, loudly, when an authorization is about to end
   (30 days) or was received and not started (7 days).
   - No second record of the veteran: each authorization is kept ON the veteran's existing lead (lead.va_auths), and the
     list shows the lead's own name as a link to it. A veteran with no lead is added as a lead first.
   - What an authorization holds: the service, hours a week, received / start / end dates, the VA contact (the VA
     office's person and number, not the veteran's), status (received, started, renewal asked, renewed, ended).
   - Hours used: the Hub does not read past AxisCare visits for this, so the list shows the client's regular AxisCare
     schedule a week next to the authorized hours instead (the same client-glance read the client card uses).
   - It starts empty. Nothing is sent to the veteran, the family or the VA.
   Pure parts are tested by tests/va-tracker-test.js; the card by tests/browser/va_tracker_look.py.
   ===================================================================================================================== */
(function (root) {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const T = s => String(s == null ? '' : s).trim();
  const isYmd = s => /^\d{4}-\d{2}-\d{2}$/.test(T(s));

  const PREVIEW_KEY = 'cc_va_tracker_preview';
  function liveOn(settings) { return !!(settings && settings.va_tracker_live === true); }
  function previewOn() { try { return !!root.localStorage && root.localStorage.getItem(PREVIEW_KEY) === '1'; } catch (e) { return false; } }
  function setPreview(on) { try { if (on) root.localStorage.setItem(PREVIEW_KEY, '1'); else root.localStorage.removeItem(PREVIEW_KEY); } catch (e) {} }
  function showing(settings, isOwner) { return liveOn(settings) || (!!isOwner && previewOn()); }

  const SERVICES = [['hm_hha', 'Homemaker / Home Health Aide'], ['homemaker', 'Homemaker'], ['hha', 'Home Health Aide'], ['respite', 'Respite'], ['other', 'Other']];
  const SERVICE_NAME = Object.fromEntries(SERVICES);
  const STATUSES = [['received', 'Received'], ['started', 'Started'], ['renewal_asked', 'Renewal asked'], ['renewed', 'Renewed'], ['ended', 'Ended']];
  const STATUS_NAME = Object.fromEntries(STATUSES);
  const ENDING_DAYS = 30, START_DAYS = 7;

  /* today in Chicago, as YYYY-MM-DD */
  function todayCT(now) { return new Date(now == null ? Date.now() : now).toLocaleString('sv-SE', { timeZone: 'America/Chicago' }).slice(0, 10); }
  function days(a, b) { return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000); }
  function niceDay(ymd) {
    if (!isYmd(ymd)) return '';
    const d = new Date(ymd + 'T12:00:00Z');
    return d.toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  }

  /* The warnings for one authorization on a day. Renewed and ended ones are done: no warnings. */
  function warnings(a, today) {
    const w = []; if (!a) return w;
    const st = a.status || 'received';
    if (st === 'renewed' || st === 'ended') return w;
    if (isYmd(a.end)) {
      const left = days(today, a.end);
      if (left < 0) w.push({ kind: 'past_end', level: 'red', days: -left, text: 'The end date passed ' + (-left) + ' day' + (left === -1 ? '' : 's') + ' ago. Mark it Renewed or Ended.' });
      else if (left <= ENDING_DAYS) w.push({ kind: 'ending', level: left <= 14 ? 'red' : 'amber', days: left,
        text: (left === 0 ? 'Ends today. ' : 'Ends in ' + left + ' day' + (left === 1 ? '' : 's') + '. ') + (st === 'renewal_asked' ? 'Renewal asked; check with the VA contact.' : 'Ask the VA for the renewal now.') });
    }
    if (st === 'received') {
      const since = isYmd(a.received) ? days(a.received, today) : null;
      if (since != null && since >= START_DAYS) w.push({ kind: 'not_started', level: 'red', days: since, text: 'Received ' + since + ' days ago and not started. Call the family today and book the home visit.' });
    }
    return w;
  }

  function leadName(l) {
    const c = [T(l.client_first_name), T(l.client_last_name)].filter(Boolean).join(' ');
    return c || [T(l.first_name), T(l.last_name)].filter(Boolean).join(' ') || 'Lead ' + T(l.id).slice(0, 6);
  }

  /* Every authorization on every lead, most urgent first; and the VA intake's "the authorization arrived" leads with none here yet. */
  function rows(leads, today) {
    const out = [], hints = [];
    (leads || []).forEach(l => {
      if (!l) return;
      const list = Array.isArray(l.va_auths) ? l.va_auths : [];
      list.forEach(a => { if (a && a.id) out.push({ lead: l, auth: a, name: leadName(l), warns: warnings(a, today) }); });
      if (!list.length && l.va_referral && l.va_referral.auth_at && !l.spam) hints.push({ lead: l, name: leadName(l), at: T(l.va_referral.auth_at).slice(0, 10) });
    });
    const score = r => r.warns.length ? (r.warns.some(w => w.level === 'red') ? 0 : 1) : (['renewed', 'ended'].includes(r.auth.status) ? 3 : 2);
    out.sort((a, b) => score(a) - score(b) || T(a.auth.end || '9999').localeCompare(T(b.auth.end || '9999')) || a.name.localeCompare(b.name));
    return { rows: out, hints, attention: out.filter(r => r.warns.length).length };
  }

  /* The form's values -> the authorization to save, or an error in her words. */
  function clean(f, today) {
    const service = T(f.service), status = T(f.status) || 'received';
    if (!SERVICE_NAME[service]) return { error: 'Pick the service the VA authorized.' };
    if (!STATUS_NAME[status]) return { error: 'Pick a status.' };
    const hrs = T(f.hours_week) === '' ? null : Number(T(f.hours_week));
    if (hrs != null && !(hrs > 0 && hrs <= 168)) return { error: 'Hours a week must be a number from 1 to 168.' };
    for (const k of ['received', 'start', 'end']) if (T(f[k]) && !isYmd(f[k])) return { error: 'Dates must be full dates.' };
    if (!isYmd(f.received)) return { error: 'When did the authorization arrive? (Received date)' };
    if (isYmd(f.start) && isYmd(f.end) && f.end < f.start) return { error: 'The end date is before the start date.' };
    if (status !== 'received' && !isYmd(f.start)) return { error: 'A started authorization needs its start date.' };
    if (isYmd(f.received) && today && f.received > today) return { error: 'The received date is in the future.' };
    const contact = T(f.va_contact).slice(0, 120), phone = T(f.va_phone).slice(0, 40), note = T(f.note).slice(0, 300);
    /* the VA contact and the note are for the VA office's details; a Social Security number never goes here */
    if (/\b\d{3}-?\d{2}-?\d{4}\b/.test(contact + ' ' + note) && !/\b\d{3}[-. ]\d{3}[-. ]\d{4}\b/.test(contact + ' ' + note)) return { error: 'That looks like a Social Security number. It belongs only in the VA intake\'s locked box.' };
    return { auth: { service, hours_week: hrs, received: T(f.received), start: isYmd(f.start) ? T(f.start) : '', end: isYmd(f.end) ? T(f.end) : '', status, va_contact: contact, va_phone: phone, note } };
  }

  /* Which leads the "Add" picker offers: veterans first (VA intake Yes, a VA record, a VA payer), then everyone else open. */
  function pickList(leads) {
    const vet = l => !!(l.va_referral || (l.program_check && l.program_check.veteran === 'yes') || /\bva\b|veteran/i.test(T(l.funding_source)));
    return (leads || []).filter(l => l && !l.spam).map(l => ({ id: l.id, name: leadName(l), vet: vet(l), client: !!T(l.axiscare_client_id) || l.status === 'Converted' }))
      .sort((a, b) => (b.vet - a.vet) || a.name.localeCompare(b.name));
  }

  /* ── drawing ── */
  function render(model, opts) {
    opts = opts || {}; const sched = opts.sched || {};
    let h = '';
    if (!model.rows.length) h += '<div class="field-note" style="padding:6px 0;">No VA authorizations yet. When the VA sends one, add it here so its start and end dates are watched.</div>';
    else {
      h += '<div style="overflow-x:auto;"><table class="vat-t"><thead><tr>' + ['Veteran', 'Service', 'Hours a week', 'Received', 'Start', 'End', 'VA contact', 'Status', ''].map(x => '<th>' + x + '</th>').join('') + '</tr></thead><tbody>';
      model.rows.forEach(r => {
        const a = r.auth, red = r.warns.some(w => w.level === 'red'), cls = red ? 'vat-red' : r.warns.length ? 'vat-amber' : '';
        const ax = T(r.lead.axiscare_client_id), s = ax && sched[ax];
        const hrs = (a.hours_week ? '<b>' + esc(a.hours_week) + '</b> authorized' : '<span class="field-note">not entered</span>')
          + (s && s.h != null ? '<div class="field-note">AxisCare schedule: ' + esc(s.h) + ' a week' + (a.hours_week && s.h > a.hours_week ? ' <b style="color:#C0392B;">(more than authorized)</b>' : '') + '</div>' : '');
        h += '<tr class="vat-r ' + cls + '" data-auth="' + esc(a.id) + '"><td><button class="linklike vat-open" onclick="VaTrack.openLead(\'' + esc(r.lead.id) + '\')">' + esc(r.name) + '</button></td>'
          + '<td>' + esc(SERVICE_NAME[a.service] || a.service) + '</td><td>' + hrs + '</td><td>' + esc(niceDay(a.received)) + '</td><td>' + esc(niceDay(a.start)) + '</td><td>' + esc(niceDay(a.end)) + '</td>'
          + '<td>' + esc(a.va_contact || '') + (a.va_phone ? '<div class="field-note">' + esc(a.va_phone) + '</div>' : '') + '</td>'
          + '<td><span class="vat-st vat-st-' + esc(a.status || 'received') + '">' + esc(STATUS_NAME[a.status || 'received']) + '</span></td>'
          + '<td>' + (opts.canEdit ? '<button class="linklike" onclick="VaTrack.edit(\'' + esc(r.lead.id) + '\',\'' + esc(a.id) + '\')">Edit</button>' : '') + '</td></tr>';
        if (r.warns.length) h += '<tr class="vat-w ' + cls + '"><td colspan="9">' + r.warns.map(w => '<div class="vat-warn vat-warn-' + w.level + '">⚠ ' + esc(w.text) + '</div>').join('') + '</td></tr>';
      });
      h += '</tbody></table></div>';
    }
    if (model.hints.length) h += '<div class="vat-hint">The VA intake says an authorization arrived for ' + model.hints.map(x => '<button class="linklike" onclick="VaTrack.add(\'' + esc(x.lead.id) + '\')">' + esc(x.name) + '</button> (' + esc(niceDay(x.at)) + ')').join(', ') + ', and it is not on this list. Add it so its dates are watched.</div>';
    return h;
  }
  function summary(model) {
    if (!model.rows.length) return 'none yet';
    const live = model.rows.filter(r => !['renewed', 'ended'].includes(r.auth.status)).length;
    return live + ' active' + (model.attention ? ' · <b style="color:#C0392B;">' + model.attention + ' need' + (model.attention === 1 ? 's' : '') + ' attention</b>' : '');
  }

  const CSS = '.vat-card{border-left:5px solid #2F6FB0;}.vat-card.vat-alert{border-left-color:#C0392B;}.vat-card summary{cursor:pointer;font-weight:800;color:var(--navy);list-style:none;}'
    + '.vat-t{width:100%;border-collapse:collapse;font-size:13.5px;min-width:820px;margin-top:8px;}.vat-t th{text-align:left;padding:6px 9px;font-size:11px;color:var(--text-muted);text-transform:uppercase;letter-spacing:.05em;background:var(--bg,#f7f5f0);}'
    + '.vat-t td{padding:6px 9px;border-top:1px solid var(--border,#e6e1d6);vertical-align:top;}.vat-w td{border-top:none;padding-top:0;}'
    + '.vat-red{background:#FEF3F2;}.vat-amber{background:#FFF8EB;}.vat-warn{font-weight:700;font-size:13px;}.vat-warn-red{color:#B42318;}.vat-warn-amber{color:#B45309;}'
    + '.vat-st{font-size:11.5px;font-weight:700;border-radius:999px;padding:2px 9px;background:#EEF2F6;color:#344054;white-space:nowrap;}.vat-st-started{background:#E7F4EC;color:#14532D;}.vat-st-renewal_asked{background:#FFF4DE;color:#B45309;}.vat-st-ended,.vat-st-renewed{background:#F2F0E9;color:#6E6559;}'
    + '.vat-hint{margin-top:8px;background:#FFF4DE;border:1px solid #F3D9B1;border-radius:8px;padding:8px 10px;font-size:13px;}'
    + '.vat-form{margin-top:10px;background:var(--bg,#f7f5f0);border-radius:10px;padding:12px;display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:8px 12px;}.vat-form label{font-size:12px;font-weight:700;}.vat-form .vat-wide{grid-column:1/-1;}';

  /* ── the page glue ── */
  /* the page's own globals (DATA, sb and CONFIG are script constants, not on window) */
  const G = n => { try { return Function('return typeof ' + n + ' !== "undefined" ? ' + n + ' : undefined')(); } catch (e) { return undefined; } };
  const S = { sched: {}, busy: false, form: null };
  function css() { if (root.document && !root.document.getElementById('vatCss')) { const st = root.document.createElement('style'); st.id = 'vatCss'; st.textContent = CSS; root.document.head.appendChild(st); } }
  function on() { const D = G('DATA') || {}; return showing(D.ops_settings || {}, typeof G('ccIsOwner') === 'function' && G('ccIsOwner')()); }
  function allLeads() { return ((G('DATA') || {}).leads || []).filter(l => l && !l.spam); }
  function canEdit() { return typeof G('ME') !== 'undefined' || typeof G('ccActor') === 'function'; }
  function draw() {
    const d = root.document, host = d && d.getElementById('vatHost'); if (!host) return;
    if (!on()) { host.innerHTML = ''; host.style.display = 'none'; return; }
    css(); host.style.display = '';
    const model = rows(allLeads(), todayCT());
    const wasOpen = host.querySelector('details') ? host.querySelector('details').open : model.attention > 0;
    const live = liveOn((G('DATA') || {}).ops_settings || {});
    host.innerHTML = '<details class="card vat-card' + (model.attention ? ' vat-alert' : '') + '" style="padding:12px 16px;margin-bottom:12px;"' + (wasOpen || S.form ? ' open' : '') + '>'
      + '<summary>VA authorizations <span class="field-note" style="font-weight:600;">· ' + summary(model) + '</span></summary>'
      + '<div class="field-note" style="margin-top:4px;">Never start care before the written VA authorization. Each one is kept on the veteran\'s lead; click the name to open it.'
      + (live ? '' : ' <b style="color:#B7791F;">Preview: only you see this until the VA tracker is turned on in Settings &gt; Growth sources.</b>') + '</div>'
      + render(model, { sched: S.sched, canEdit: canEdit() })
      + (S.form ? formHtml() : '<div style="margin-top:10px;"><button class="secondary" onclick="VaTrack.add()">+ Add a VA authorization</button></div>')
      + '</details>';
    loadSched(model);
  }
  async function loadSched(model) {
    if (S.busy) return;
    const need = [...new Set(model.rows.filter(r => !['renewed', 'ended'].includes(r.auth.status)).map(r => T(r.lead.axiscare_client_id)).filter(ax => /^\d{1,9}$/.test(ax) && !(ax in S.sched)))];
    if (!need.length || !G('sb') || !G('CONFIG')) return;
    S.busy = true;
    try {
      const sess = await G('sb').auth.getSession(), tok = sess && sess.data && sess.data.session && sess.data.session.access_token;
      if (tok) for (const ax of need.slice(0, 20)) {
        try {
          const r = await fetch(G('CONFIG').supabase_url + '/functions/v1/client-glance', { method: 'POST',
            headers: { Authorization: 'Bearer ' + tok, apikey: G('CONFIG').supabase_anon_key, 'Content-Type': 'application/json' }, body: JSON.stringify({ axiscare_client_id: ax }) });
          const d = await r.json().catch(() => null);
          S.sched[ax] = { h: d && d.schedule ? Number(d.schedule.weekly_hours) || 0 : null };
        } catch (e) { S.sched[ax] = { h: null }; }
      }
    } finally { S.busy = false; }
    draw();
  }
  function formHtml() {
    const f = S.form, pick = pickList(allLeads());
    const opt = (list, sel) => list.map(([k, n]) => '<option value="' + k + '"' + (k === sel ? ' selected' : '') + '>' + n + '</option>').join('');
    const leadSel = f.auth_id ? '<div class="vat-wide"><b>' + esc(leadName(allLeads().find(l => l.id === f.lead_id) || {})) + '</b></div>'
      : '<div class="vat-wide"><label>Veteran (their lead or client record)</label><select id="vat_lead"><option value="">Pick the veteran…</option>'
        + pick.map(p => '<option value="' + esc(p.id) + '"' + (p.id === f.lead_id ? ' selected' : '') + '>' + esc(p.name) + (p.vet ? ' · veteran' : '') + (p.client ? ' · client' : '') + '</option>').join('')
        + '</select><div class="field-note">Not in the Hub yet? Add them with + Add lead first, so their details live in one place.</div></div>';
    return '<div class="vat-form" id="vatForm">' + leadSel
      + '<div><label>Service</label><select id="vat_service">' + opt(SERVICES, f.service || 'hm_hha') + '</select></div>'
      + '<div><label>Hours a week authorized</label><input id="vat_hours" type="number" min="1" max="168" step="0.5" value="' + esc(f.hours_week == null ? '' : f.hours_week) + '"></div>'
      + '<div><label>Status</label><select id="vat_status">' + opt(STATUSES, f.status || 'received') + '</select></div>'
      + '<div><label>Received</label><input id="vat_received" type="date" value="' + esc(f.received || todayCT()) + '"></div>'
      + '<div><label>Start</label><input id="vat_start" type="date" value="' + esc(f.start || '') + '"></div>'
      + '<div><label>End</label><input id="vat_end" type="date" value="' + esc(f.end || '') + '"></div>'
      + '<div><label>VA contact (their name)</label><input id="vat_contact" maxlength="120" value="' + esc(f.va_contact || '') + '" placeholder="e.g. the VA community care nurse"></div>'
      + '<div><label>VA contact phone</label><input id="vat_phone" maxlength="40" value="' + esc(f.va_phone || '') + '"></div>'
      + '<div class="vat-wide"><label>Note (optional)</label><input id="vat_note" maxlength="300" value="' + esc(f.note || '') + '" placeholder="What the VA said about renewal, for example"></div>'
      + '<div class="vat-wide" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;"><button class="primary" onclick="VaTrack.save(this)">Save</button><button class="secondary" onclick="VaTrack.cancel()">Cancel</button>'
      + (f.auth_id ? '<button class="linklike" style="margin-left:auto;color:#B42318;" onclick="VaTrack.remove()">Remove this authorization</button>' : '')
      + '<span class="field-note" id="vatMsg"></span></div></div>';
  }
  function add(leadId) { S.form = { lead_id: leadId || '', status: 'received', received: todayCT() }; draw(); }
  function edit(leadId, authId) {
    const l = allLeads().find(x => x.id === leadId), a = l && (l.va_auths || []).find(x => x.id === authId); if (!a) return;
    S.form = Object.assign({ lead_id: leadId, auth_id: authId }, a); draw();
  }
  function cancel() { S.form = null; draw(); }
  const val = id => { const e = root.document.getElementById(id); return e ? e.value : ''; };
  async function save(btn) {
    const msg = root.document.getElementById('vatMsg'), say = t => { if (msg) msg.textContent = t; };
    const leadId = S.form.auth_id ? S.form.lead_id : val('vat_lead');
    const l = allLeads().find(x => x.id === leadId); if (!l) { say('Pick the veteran first.'); return; }
    const c = clean({ service: val('vat_service'), hours_week: val('vat_hours'), status: val('vat_status'), received: val('vat_received'), start: val('vat_start'), end: val('vat_end'),
      va_contact: val('vat_contact'), va_phone: val('vat_phone'), note: val('vat_note') }, todayCT());
    if (c.error) { say(c.error); return; }
    const who = (typeof G('ccActor') === 'function' && (G('ccActor')() || {}).name) || '';
    const at = new Date().toISOString();
    const list = Array.isArray(l.va_auths) ? l.va_auths.slice() : [];
    if (S.form.auth_id) {
      const i = list.findIndex(x => x.id === S.form.auth_id); if (i < 0) { say('That authorization is gone. Refresh the page.'); return; }
      list[i] = Object.assign({}, list[i], c.auth, { updated_at: at, updated_by: who });
    } else list.push(Object.assign({ id: 'vaa_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) }, c.auth, { added_at: at, added_by: who }));
    if (btn) btn.disabled = true;
    l.va_auths = list;
    try { await G('persist')('leads', l); } finally { if (btn) btn.disabled = false; }
    S.form = null; draw();
  }
  async function remove() {
    const l = allLeads().find(x => x.id === S.form.lead_id); if (!l) return;
    if (!(await G('ccConfirm')('Remove this VA authorization from the list? Use this only for one added by mistake. An authorization that finished should be marked Ended.'))) return;
    l.va_auths = (l.va_auths || []).filter(x => x.id !== S.form.auth_id);
    await G('persist')('leads', l); S.form = null; draw();
  }
  function openLead(id) { if (typeof G('openClient') === 'function') G('openClient')({ lead_id: id }, 'summary'); }

  /* Settings > Growth sources: the switch (owners only) */
  function settingsFill() {
    const d = root.document; if (!d) return; const now = d.getElementById('vatSetNow'); if (!now) return;
    const D = G('DATA') || {}, live = liveOn(D.ops_settings || {}), owner = typeof G('ccIsOwner') === 'function' && G('ccIsOwner')();
    now.innerHTML = (live ? '<b style="color:#1E8449;">On.</b> The Leads page shows the VA authorizations list to everyone.'
      : '<b style="color:#B7791F;">Off.</b> The Leads page is as it was' + (previewOn() ? ', except for you (preview, this browser).' : '.')) + (owner ? '' : ' Only Samantha or Zachary can change this.');
    const b = d.getElementById('vatToggleBtn'), pv = d.getElementById('vatPreviewBtn');
    if (b) { b.textContent = live ? 'Turn off the VA tracker' : 'Turn on the VA tracker for everyone'; b.style.display = owner ? '' : 'none'; }
    if (pv) { pv.textContent = previewOn() ? 'Stop previewing the VA tracker' : 'Preview the VA tracker (only me)'; pv.style.display = owner && !live ? '' : 'none'; }
  }
  async function toggleLive(btn) {
    if (!G('ccIsOwner')()) { alert('Only Samantha or Zachary can turn the VA tracker on or off.'); return; }
    const want = !liveOn((G('DATA') || {}).ops_settings || {});
    const ok = await G('ccConfirm')(want ? 'Turn on the VA tracker?\n\nEveryone sees the VA authorizations list on the Leads page, with a warning when one ends within 30 days or was received and not started within 7 days. Nothing is sent to anyone.'
      : 'Turn off the VA tracker? The authorizations stay on the leads.');
    if (!ok) return;
    if (btn) btn.disabled = true;
    const out = await G('tkMerge')(m => { m.va_tracker_live = want; if (want && !m.va_tracker_live_since) m.va_tracker_live_since = new Date().toISOString(); return ['VA tracker ' + (want ? 'ON' : 'OFF')]; }, 'VA tracker');
    if (btn) btn.disabled = false;
    const sv = root.document.getElementById('vatSaved'); if (sv) sv.textContent = out.error ? 'Could not save: ' + out.error.message : (want ? 'On.' : 'Off.');
    settingsFill(); draw();
  }
  function togglePreview() { setPreview(!previewOn()); settingsFill(); draw(); }

  const api = { SERVICES, STATUSES, ENDING_DAYS, START_DAYS, liveOn, previewOn, setPreview, showing, todayCT, warnings, rows, clean, pickList, leadName, render, summary,
    draw, add, edit, cancel, save, remove, openLead, settingsFill, toggleLive, togglePreview, _state: S };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.VaTrack = api;
})(typeof window !== 'undefined' ? window : globalThis);
