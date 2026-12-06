/* =====================================================================================================================
   OFFICE LISTS (Samantha 2026-12-02: "I want a check box thing that comes up on the dashboard instead of these individual
   things, like this being a shared card that is specifically for these expiration that we need to check off as we get
   them, a list card for the badges we need to mail, and list for those we need to do write ups for, etc").
   Her picks 12-02: top of My Work; filled from the Hub's own data AND by hand; the whole office checks off (name + time
   saved); owners can start a new list themselves.

   One row of cards above the board. Everyone sees the same boxes.
     drivers   Driver license and insurance: every active caregiver the driver-compliance server says is not complete
               (DRV._call({action:'audit'})), with what is still missing. They drop off on their own once complete.
               A check means "the office has handled this for now"; if what is missing changes, they come back.
     badges    Badges to mail: the same list and the same saves as the old Onboarding box (badgeToMail / ckdBadgeMailed,
               moved here, not copied). Checking = Mailed.
     writeups  Write-ups to do: attendance steps reached under the Attendance Standard, counted from attendance_events
               (only from the start date in Settings > attendance.standard_start; empty date = nothing counts). The
               write-up itself is done ONLY in AxisCare (her 12-01 rule); this card names who and links to AxisCare.
               SHORT NOTICE (her 12-05 ask: "a write up for EVERY SINGLE call in with less than 4 hours notice", 5 PM rule
               kept): every short-notice call-in is on the list from settings attendance.short_notice_start, even before
               standard_start is set. Short = AxisCare reason "Caregiver Called In (LESS Than 4 Hours Notice)" (office_says
               'short', from the server's _shared/short-notice.ts), or the timing (under 4 h, or a 7-9 AM shift reported
               after 5 PM the day before). Office picked "4+ Hours" but the timing says short = on the list as "Check":
               the office may have entered it late; a person decides (write-up, or check it off as not short).
     custom    Lists an owner starts with "+ New list" (hand items only).
   Any list takes hand-added items ("+ Add").
   Saved in ops_settings.office_lists through ccMergeSave (field-by-field, never the whole record):
     { lists:{ id:{ name, at, by, archived_at } }, items:{ id:{ list, text, at, by } }, marks:{ 'list|key':{ at, by, sig } } }
   ===================================================================================================================== */
(function(){
  'use strict';
  const W = window;
  const D = () => (typeof DATA !== 'undefined' ? DATA : null);
  const ME_ = () => (typeof ME !== 'undefined' ? ME : null);
  const esc = t => String(t == null ? '' : t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  const AX = id => 'https://16485.axiscare.com/?caregivers-profile.php&id=' + encodeURIComponent(String(id));
  const SHOW = 5, KEEP_DONE_DAYS = 14, PRUNE_DAYS = 120;
  const S = { open:{}, adding:'', drv:null, drvAt:0, drvBusy:false, saving:false, msg:'' };

  const actor = () => { try{ const a = W.ccActor(); return a.name || a.email || 'Someone'; }catch(e){ return 'Someone'; } };
  const owner = () => { try{ return typeof W.ccIsOwner === 'function' ? W.ccIsOwner() : (ME_() && ME_().shift === 'manager'); }catch(e){ return false; } };
  const store = () => { const o = (D() && D().ops_settings && D().ops_settings.office_lists) || {}; return { lists:o.lists || {}, items:o.items || {}, marks:o.marks || {} }; };
  const short = (first, last) => (String(first || '').trim() + (last ? ' ' + String(last).trim().charAt(0) + '.' : '')).trim() || 'Someone';
  const shortName = full => { const p = String(full || '').trim().split(/\s+/); return p.length > 1 ? p[0] + ' ' + p[p.length - 1].charAt(0) + '.' : (p[0] || 'Someone'); };
  const when = iso => { try{ return new Date(iso).toLocaleString('en-US', { timeZone:'America/Chicago', month:'short', day:'numeric', hour:'numeric', minute:'2-digit' }); }catch(e){ return ''; } };
  const day = d => { try{ const x = new Date(String(d).slice(0,10) + 'T12:00:00'); return x.toLocaleDateString('en-US', x.getFullYear() === new Date().getFullYear() ? { month:'short', day:'numeric' } : { month:'short', day:'numeric', year:'numeric' }); }catch(e){ return String(d || ''); } };
  const time12 = hm => { const m = String(hm || '').match(/^(\d{1,2}):(\d{2})/); if(!m) return ''; let h = +m[1]; const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return h + ':' + m[2] + ' ' + ap; };
  /* the caregiver list lives inside the lazy caregiver engine; ckdRoster() is its read-only window onto it */
  const cgs = () => { try{ if(typeof W.ckdRoster === 'function'){ const l = W.ckdRoster(); if(Array.isArray(l)) return l; } }catch(e){} return (typeof caregivers !== 'undefined' && Array.isArray(caregivers)) ? caregivers : []; };
  const nkey = s => String(s || '').toLowerCase().replace(/[^a-z]/g, '');

  /* ---------------- drivers: the driver-compliance server's own reading ---------------- */
  async function loadDrivers(force){
    if(S.drvBusy) return;
    if(!force && S.drv && Date.now() - S.drvAt < 30 * 60e3) return;
    if(!W.DRV || typeof W.DRV._call !== 'function'){ S.drv = { err:'The driver check is not loaded on this page.' }; return; }
    S.drvBusy = true;
    try{ const r = await W.DRV._call({ action:'audit' }); S.drv = r.ok ? { rows:r.data.rows || [], source:r.data.source } : { err:r.error || 'no answer' }; }
    catch(e){ S.drv = { err:(e && e.message) || 'no answer' }; }
    S.drvBusy = false; S.drvAt = Date.now(); draw();
  }
  /* one plain next step instead of the server's full list (the full list stays in the hover and on the Driving tab) */
  /* expiry (dates from the driver server's own record, 2026-12-02 "Yes, add dates"): expired, or expiring within 30 days */
  const todayC = () => { try{ return new Date().toLocaleDateString('en-CA', { timeZone:'America/Chicago' }); }catch(e){ return new Date().toISOString().slice(0,10); } };
  function dateWords(x){
    const out = [], t = Date.parse(todayC() + 'T12:00:00Z');
    [['License', x.license_expires], ['Insurance', x.insurance_expires]].forEach(([what, d]) => {
      if(!d || !/^\d{4}-\d{2}-\d{2}/.test(String(d))) return;
      const n = Math.round((Date.parse(String(d).slice(0,10) + 'T12:00:00Z') - t) / 864e5);
      if(n < 0) out.push({ bad:2, words:what + ' expired ' + day(d) + '.' });
      else if(n <= 30) out.push({ bad:1, words:what + ' expires ' + day(d) + ' (' + (n === 0 ? 'today' : n + ' day' + (n === 1 ? '' : 's')) + ').' });
    });
    return out;
  }
  function driverStep(x, left){
    if(x.status !== 'none' && x.status !== 'non_driver'){
      const dw = dateWords(x);
      if(dw.some(w => w.bad === 2)) return dw.map(w => w.words).join(' ') + ' Ask them for the new one.';
      if(dw.length) return dw.map(w => w.words).join(' ') + ' ' + driverStepPlain(x, left);
    }
    return driverStepPlain(x, left);
  }
  function driverStepPlain(x, left){
    const has = re => left.some(l => re.test(l));
    if(x.status === 'none') return 'Not set up: ask if they drive clients.';
    if(x.status === 'non_driver') return 'Confirm Non-Driver is right, then record it.';
    if(x.status === 'suspended') return 'Suspended.';
    const owe = [];
    if(has(/agreement is not signed/i)) owe.push('the driver agreement');
    if(has(/photo of the license/i)) owe.push('a license photo');
    if(has(/auto insurance is not on file/i)) owe.push('an insurance card');
    if(owe.length) return 'Waiting on them: ' + owe.join(', ') + '.';
    if(left.length) return 'Office: check license, insurance, coverage and driving record, then Approve.';
    return x.status_label || '';
  }
  function driverItems(){
    if(!S.drv) return { loading:true, items:[] };
    if(S.drv.err) return { err:S.drv.err, items:[] };
    const items = (S.drv.rows || []).filter(x => x && !x.done && !/canceled shift/i.test(x.name || '')).map(x => {
      const left = (x.left || []).map(String);
      return { key:String(x.axiscare_id || x.caregiver_id || x.key || x.name), name:shortName(x.name), sig:left.join(' | ') + ' | ' + (x.license_expires || '') + ' | ' + (x.insurance_expires || ''), urgent:Math.max(0, ...dateWords(x).map(w => w.bad)) * (x.status === 'none' || x.status === 'non_driver' ? 0 : 1),
        sub:driverStep(x, left), title:left.join('; '), link:x.axiscare_id && typeof W.openCaregiverProfile === 'function'
          ? { label:'Driving tab', js:'openCaregiverProfile(\'' + esc(x.axiscare_id) + '\',\'driving\')' } : null };
    }).sort((a, b) => (b.urgent || 0) - (a.urgent || 0) || a.name.localeCompare(b.name));   /* expired first, then expiring, then A to Z */
    return { items };
  }

  /* ---------------- badges: the Onboarding list, moved here ---------------- */
  function badgeItems(){
    if(typeof W.badgeToMail !== 'function' || !S.cgReady){
      /* the caregiver engine loads lazily (scxEnsure); the badge list and its saves live there, so load it once and redraw when its data is in */
      if(!S.cgAsked){ S.cgAsked = true;
        W.addEventListener('scx-hydrated', () => { S.cgReady = true; draw(); });
        try{ if(typeof W.badgeToMail !== 'function' && typeof W.scxEnsure === 'function') W.scxEnsure('offers'); }catch(e){}
        setTimeout(() => { if(!S.cgReady){ if(typeof W.badgeToMail === 'function' && cgs().length) S.cgReady = true; else S.cgFail = true; draw(); } }, 20000);
      }
      if(S.cgFail && typeof W.badgeToMail !== 'function') return { err:'The badge list did not load', items:[] };
      if(typeof W.badgeToMail !== 'function' || !cgs().length) return { loading:true, items:[] };
      S.cgReady = true;
    }
    return { items:W.badgeToMail(cgs()).map(g => ({ key:String(g.offer_id), name:short(g.first, g.last),
      sub:g.hire_date ? 'Added ' + day(g.hire_date) : '', badge:true })) };
  }

  /* ---------------- write-ups: the Attendance Standard, counted ---------------- */
  function centralParts(iso){
    try{ const f = new Intl.DateTimeFormat('en-CA', { timeZone:'America/Chicago', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23' }).formatToParts(new Date(iso));
      const g = t => (f.find(p => p.type === t) || {}).value; return { date:g('year') + '-' + g('month') + '-' + g('day'), hm:g('hour') + ':' + g('minute') }; }
    catch(e){ return null; }
  }
  function shortNotice(e){
    if(e.office_says === 'short' || e.timing_short === true) return true;   /* 2026-12-05: the AxisCare reason, or the server's timing */
    if(e.notice_hours != null && e.notice_hours !== '' && Number(e.notice_hours) < 4) return true;
    const st = String(e.shift_time || '').match(/^(\d{1,2}):(\d{2})/); if(!st || !e.reported_at) return false;
    const mins = (+st[1]) * 60 + (+st[2]); if(mins < 420 || mins > 540) return false;
    const r = centralParts(e.reported_at); if(!r) return false;
    const prev = new Date(String(e.shift_date).slice(0,10) + 'T12:00:00Z'); prev.setUTCDate(prev.getUTCDate() - 1);
    const pd = prev.toISOString().slice(0,10);
    return r.date > pd || (r.date === pd && r.hm >= '17:00');
  }
  function steps(events, start, shortStart){
    /* her rules (Attendance Standard, 12-02): late = 8+ minutes; 3rd late in 90 days and each after; 3rd call-off with notice
       and each after; 4 combined lates + call-offs with notice and each after while 4+; every short-notice call-off; every
       no call, no show. One step per occurrence. Only events on or after the start date count. */
    /* 2026-12-05: short-notice call-ins count from shortStart (attendance.short_notice_start) even when start is empty;
       everything else still waits for start. The earlier of the two wins for short notice. */
    const sStart = [start, shortStart].filter(d => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''))).sort()[0] || '';
    if(!start && !sStart) return [];
    const live = e => e && !e.excused && !e.not_counted && !e.doesnt_count;
    const kind = e => e.type === 'ncns' ? 'ncns' : e.type === 'tardy' ? ((e.minutes_late == null || Number(e.minutes_late) >= 8) ? 'late' : '') : e.type === 'callin' ? (shortNotice(e) ? 'short' : 'notice') : '';
    const by = {};
    events.filter(live).forEach(e => { const k = kind(e); if(!k) return; const d = String(e.shift_date || '');
      if(!(k === 'short' ? (sStart && d >= sStart) : (start && d >= start))) return;
      const who = String(e.axiscare_caregiver_id || '') || nkey(e.caregiver); (by[who] = by[who] || []).push({ e, k }); });
    const out = [];
    Object.values(by).forEach(list => {
      list.sort((a, b) => String(a.e.shift_date).localeCompare(String(b.e.shift_date)) || String(a.e.shift_time || '').localeCompare(String(b.e.shift_time || '')));
      list.forEach((x, i) => {
        const d = new Date(String(x.e.shift_date).slice(0,10) + 'T12:00:00Z').getTime(), from = d - 90 * 864e5;
        const win = list.slice(0, i + 1).filter(y => new Date(String(y.e.shift_date).slice(0,10) + 'T12:00:00Z').getTime() > from);
        const n = k => win.filter(y => y.k === k).length;
        let why = '';
        /* 2026-12-06 ("Yes, add the memo"): when the AxisCare memo says when they called, notice counts from then */
        const hrs = x.e.notice_hours != null && x.e.notice_hours !== '' ? Math.round(Number(x.e.notice_hours) * 10) / 10 + ' hours' : '';
        const fromMemo = x.e.notice_from === 'memo' && x.e.called_at;
        const calledAt = fromMemo ? new Date(x.e.called_at).toLocaleTimeString('en-US', { timeZone:'America/Chicago', hour:'numeric', minute:'2-digit' }) : '';
        if(x.k === 'ncns') why = 'No call, no show. Samantha or Zach reviews it that day (Separation form).';
        else if(x.k === 'short' && x.e.office_says === 'notice') why = fromMemo
          ? 'Check: AxisCare says 4+ hours notice, but the memo says they called at ' + calledAt + (hrs ? ', ' + hrs + ' before the shift' : '') + '. Under 4 hours (or after 5 PM for a 7-9 AM shift) = write-up. If the memo time is wrong and they gave 4+ hours notice, fix the reason or memo in AxisCare and check this off.'
          : 'Check: AxisCare says 4+ hours notice, but it was entered ' + (hrs || 'late') + ' before the shift. Find out when they called. Under 4 hours (or after 5 PM for a 7-9 AM shift) = write-up. If they did give 4+ hours notice, just check this off.';
        else if(x.k === 'short') why = 'Short-notice call-in' + (x.e.office_says === 'short' ? ' (AxisCare: less than 4 hours notice' + (fromMemo ? '; called at ' + calledAt : '') + ')' : hrs ? ' (' + (fromMemo ? 'called at ' + calledAt + ', ' : '') + hrs + ' notice)' : '') + '. Write-up every time.';
        else if(x.k === 'late' && n('late') >= 3) why = 'Late #' + n('late') + ' in 90 days' + (x.e.minutes_late != null ? ' (' + x.e.minutes_late + ' min)' : '') + '.';
        else if(x.k === 'notice' && n('notice') >= 3) why = 'Call-off with notice #' + n('notice') + ' in 90 days.';
        else if(n('late') + n('notice') >= 4) why = (n('late') + n('notice')) + ' lates and call-offs together in 90 days.';
        if(why) out.push({ e:x.e, why });
      });
    });
    return out;
  }
  function writeupItems(){
    /* the start date sits in app_data 'settings' (attendance.standard_start), which this page does not load: read it once */
    if(S.start === undefined){ S.start = null;
      (async () => { try{ const { data, error } = await sb.from('app_data').select('data').eq('key','settings').maybeSingle(); if(error) throw error;
        const att = (data && data.data && data.data.attendance) || {};
        S.shortStart = String(att.short_notice_start || '').slice(0,10);
        S.start = String(att.standard_start || '').slice(0,10); }catch(e){ S.startErr = (e && e.message) || 'no answer'; S.start = ''; } draw(); })(); }
    if(S.startErr) return { err:'Could not read the Attendance Standard start date (' + S.startErr + ')', items:[] };
    if(S.start === null) return { loading:true, items:[] };
    const start = S.start;
    const evs = (D() && Array.isArray(D().attendance_events) && D().attendance_events.length) ? D().attendance_events : ((typeof ATT_EVENTS !== 'undefined' && Array.isArray(ATT_EVENTS)) ? ATT_EVENTS : []);
    const shortStart = /^\d{4}-\d{2}-\d{2}$/.test(S.shortStart || '') ? S.shortStart : '';
    if(!/^\d{4}-\d{2}-\d{2}$/.test(start) && !shortStart) return { note:'Nothing counts yet: the Attendance Standard start date is not set. Once everyone has signed it and the date is set, people who reach a step show here.', items:[] };
    const cutoff = new Date(Date.now() - 60 * 864e5).toISOString().slice(0,10);
    const list = cgs();
    return { note:'Do the write-up in AxisCare (Forms > New Form), then check it here.' + (!/^\d{4}-\d{2}-\d{2}$/.test(start) ? ' For now only short-notice call-ins count (every one, since ' + day(shortStart) + ').' : ''), items:steps(evs, /^\d{4}-\d{2}-\d{2}$/.test(start) ? start : '', shortStart).filter(s => String(s.e.shift_date) >= cutoff).map(s => {
      const ax = s.e.axiscare_caregiver_id || ((list.find(g => nkey((g.first || '') + (g.last || '')) === nkey(s.e.caregiver)) || {}).axiscare_id);
      return { key:String(s.e.id || (s.e.caregiver + s.e.shift_date + s.e.type)), name:shortName(s.e.caregiver),
        sub:day(s.e.shift_date) + (s.e.shift_time ? ', ' + time12(s.e.shift_time) + ' shift' : '') + '. ' + s.why,
        memo:String(s.e.memo || '').trim(),
        ax:ax ? AX(ax) : '' };
    }).reverse() };
  }

  /* ---------------- the lists ---------------- */
  const BUILT = [
    { id:'drivers',  name:'Driver license and insurance', get:driverItems, empty:'Every active caregiver is complete on the Driving tab.' },
    { id:'badges',   name:'Badges to mail',               get:badgeItems,  empty:'Every badge is mailed.' },
    { id:'writeups', name:'Write-ups to do',              get:writeupItems, empty:'Nobody has reached a step.' },
  ];
  function allLists(){
    const st = store();
    const custom = Object.keys(st.lists).filter(id => !st.lists[id].archived_at)
      .sort((a, b) => String(st.lists[a].at || '').localeCompare(String(st.lists[b].at || '')))
      .map(id => ({ id, name:st.lists[id].name, custom:true, get:() => ({ items:[] }), empty:'Nothing on this list yet.' }));
    return BUILT.concat(custom);
  }
  function rowsFor(L){
    const st = store(), got = L.get() || { items:[] };
    const hand = Object.keys(st.items).filter(id => st.items[id] && st.items[id].list === L.id)
      .map(id => ({ key:'h:' + id, hid:id, name:st.items[id].text, sub:'Added by ' + (st.items[id].by || 'someone') + ', ' + day(st.items[id].at), hand:true }));
    const all = (got.items || []).concat(hand);
    const markOf = it => { const m = st.marks[L.id + '|' + it.key]; return m && (it.sig == null || m.sig == null || m.sig === it.sig) ? m : null; };
    const open = [], done = [];
    all.forEach(it => { const m = markOf(it); if(m) done.push(Object.assign({ mark:m }, it)); else open.push(it); });
    /* checked hand items stay in "Checked lately" for two weeks */
    const fresh = done.filter(it => Date.now() - new Date(it.mark.at).getTime() < KEEP_DONE_DAYS * 864e5)
      .sort((a, b) => String(b.mark.at).localeCompare(String(a.mark.at)));
    /* badges mailed lately (the badge record keeps its own stamp) */
    if(L.id === 'badges') cgs().filter(g => g && g.badge_mailed_at && Date.now() - new Date(g.badge_mailed_at).getTime() < KEEP_DONE_DAYS * 864e5)
      .forEach(g => fresh.push({ key:'b:' + g.offer_id, name:short(g.first, g.last), mark:{ at:g.badge_mailed_at, by:String(g.badge_mailed_by || '').split('@')[0] }, fixed:true }));
    return { open, done:fresh, err:got.err, note:got.note, loading:got.loading };
  }

  /* ---------------- drawing ---------------- */
  const CSS = '<style id="oflCss">'
    + '#oflWrap{margin:0 0 12px}#oflWrap .ofl-h{display:flex;align-items:center;gap:8px;font-size:12.5px;color:#6E6559;margin:0 0 6px}'
    + '#oflWrap .ofl-row{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:10px;align-items:start}'
    + '#oflWrap .ofl-c{background:#fff;border:1px solid #E7E1D6;border-radius:12px;padding:10px 12px;font-size:13.5px}'
    + '#oflWrap .ofl-t{display:flex;align-items:center;gap:6px;font-weight:800;color:var(--navy,#0D365F);margin-bottom:4px}'
    + '#oflWrap .ofl-t span{flex:1}#oflWrap .ofl-n{background:#EEF3F8;color:var(--navy,#0D365F);border-radius:10px;padding:0 7px;font-size:12px}'
    + '#oflWrap .ofl-i{display:flex;gap:7px;align-items:flex-start;padding:4px 0;border-top:1px solid #F3EFE7}'
    + '#oflWrap .ofl-i input{margin-top:3px;width:16px;height:16px;flex:none;cursor:pointer}#oflWrap .ofl-i .ofl-x{flex:1;min-width:0}'
    + '#oflWrap .ofl-s{display:block;color:#6E6559;font-size:12.5px}#oflWrap .ofl-m{display:block;color:#0D365F;font-size:12.5px;font-style:italic;margin-top:2px}#oflWrap .ofl-a{font-size:12.5px;color:var(--navy,#0D365F);text-decoration:underline;cursor:pointer;background:none;border:0;padding:0;margin-right:8px}'
    + '#oflWrap .ofl-q{color:#6E6559;font-size:12.5px;margin-top:4px}#oflWrap .ofl-done{color:#6E6559;font-size:12.5px;margin-top:6px}'
    + '#oflWrap .ofl-done s{color:#8A8174}#oflWrap .ofl-err{color:#B91C1C;font-size:12.5px}#oflWrap .ofl-add{display:flex;gap:6px;margin-top:6px}'
    + '#oflWrap .ofl-add input{flex:1;min-width:0;font-size:13px;padding:4px 6px;border:1px solid #D9D2C5;border-radius:6px}'
    + '</style>';
  function itemHTML(L, it){
    const id = esc(L.id), k = esc(it.key);
    const links = [];
    if(it.ax) links.push('<a class="ofl-a" href="' + esc(it.ax) + '" target="_blank" rel="noopener">Open in AxisCare</a>');
    if(it.link) links.push('<button type="button" class="ofl-a" onclick="' + esc(it.link.js) + '">' + esc(it.link.label) + '</button>');
    if(it.badge) links.push('<button type="button" class="ofl-a" onclick="OFL.notNeeded(\'' + k + '\',this)">Not needed</button>');
    if(it.hand) links.push('<button type="button" class="ofl-a" onclick="OFL.remove(\'' + esc(it.hid) + '\',this)">Remove</button>');
    return '<div class="ofl-i"><input type="checkbox" aria-label="Check off ' + esc(it.name) + '" onchange="OFL.check(\'' + id + '\',\'' + k + '\',this)">'
      + '<div class="ofl-x"' + (it.title ? ' title="' + esc(it.title) + '"' : '') + '><b>' + esc(it.name) + '</b>' + (it.sub ? '<span class="ofl-s">' + esc(it.sub) + '</span>' : '') + (it.memo ? '<span class="ofl-m">AxisCare memo: \u201c' + esc(it.memo.length > 300 ? it.memo.slice(0, 299) + '\u2026' : it.memo) + '\u201d</span>' : '')
      + (links.length ? '<div>' + links.join('') + '</div>' : '') + '</div></div>';
  }
  function cardHTML(L){
    const r = rowsFor(L), id = esc(L.id), all = S.open[L.id];
    const shown = all ? r.open : r.open.slice(0, SHOW);
    let h = '<div class="ofl-c" data-list="' + id + '"><div class="ofl-t"><span>' + esc(L.name) + '</span>'
      + (r.loading ? '<span class="ofl-n" style="flex:none">…</span>' : '<span class="ofl-n" style="flex:none">' + r.open.length + '</span>') + '</div>';
    if(r.err) h += '<div class="ofl-err">Could not read this list: ' + esc(r.err) + '. ' + (L.id === 'drivers' ? '<button type="button" class="ofl-a" onclick="OFL.refresh()">Try again</button>' : 'Reload the page to try again.') + '</div>';
    else if(r.loading) h += '<div class="ofl-q">' + (L.id === 'drivers' ? 'Reading every active caregiver from AxisCare…' : 'Loading…') + '</div>';
    if(r.note) h += '<div class="ofl-q" style="margin-bottom:4px">' + esc(r.note) + '</div>';
    h += shown.map(it => itemHTML(L, it)).join('');
    if(!r.open.length && !r.loading && !r.err) h += '<div class="ofl-q">' + esc(L.empty) + '</div>';
    const more = [];
    if(r.open.length > SHOW) more.push('<button type="button" class="ofl-a" onclick="OFL.toggle(\'' + id + '\')">' + (all ? 'Show fewer' : 'Show all ' + r.open.length) + '</button>');
    more.push('<button type="button" class="ofl-a" onclick="OFL.addOpen(\'' + id + '\')">+ Add</button>');
    if(L.id === 'drivers' && !r.loading) more.push('<button type="button" class="ofl-a" onclick="OFL.refresh()">Refresh</button>');
    if(L.custom && owner()) more.push('<button type="button" class="ofl-a" onclick="OFL.archive(\'' + id + '\')">Archive list</button>');
    h += '<div style="margin-top:6px">' + more.join('') + '</div>';
    if(S.adding === L.id) h += '<div class="ofl-add"><input id="oflAddIn" maxlength="200" placeholder="What needs doing, and for who" onkeydown="if(event.key===\'Enter\')OFL.add(\'' + id + '\',this)">'
      + '<button type="button" class="ckd-go" onclick="OFL.add(\'' + id + '\',document.getElementById(\'oflAddIn\'))">Add</button></div>';
    if(r.done.length) h += '<div class="ofl-done">Checked lately: ' + r.done.slice(0, 8).map(it => '<s>' + esc(it.name) + '</s> (' + esc(it.mark.by || 'someone') + ', ' + esc(when(it.mark.at)) + ')'
      + (it.fixed ? '' : ' <button type="button" class="ofl-a" onclick="OFL.undo(\'' + id + '\',\'' + esc(it.key) + '\')">Undo</button>')).join(', ') + '</div>';
    return h + '</div>';
  }
  function draw(){
    const el = document.getElementById('oflWrap'); if(!el) return;
    if(!document.getElementById('oflCss')){ const t = document.createElement('div'); t.innerHTML = CSS; document.head.appendChild(t.firstChild); }
    if(!D() || !D().ops_settings){ el.innerHTML = ''; return; }
    const keepFocus = document.activeElement && document.activeElement.id === 'oflAddIn' ? document.activeElement.value : null;
    el.innerHTML = '<div class="ofl-h"><b style="color:var(--navy,#0D365F)">Office lists</b><span>Everyone sees the same boxes. A check saves your name and the time.</span>'
      + (owner() ? '<button type="button" class="ofl-a" style="margin-left:auto" onclick="OFL.newList()">+ New list</button>' : '') + '</div>'
      + (S.msg ? '<div class="ofl-err" style="margin-bottom:6px">' + esc(S.msg) + '</div>' : '')
      + '<div class="ofl-row">' + allLists().map(cardHTML).join('') + '</div>';
    if(keepFocus != null){ const i = document.getElementById('oflAddIn'); if(i){ i.value = keepFocus; i.focus(); } }
  }
  function render(){ draw(); loadDrivers(false); }

  /* ---------------- saving (never silent: a failed save says so and the box goes back) ---------------- */
  async function save(apply, failWords){
    const out = await W.ccMergeSave('ops_settings', m => {
      const o = m.office_lists = (m.office_lists && typeof m.office_lists === 'object') ? m.office_lists : {};
      o.lists = o.lists || {}; o.items = o.items || {}; o.marks = o.marks || {};
      const ch = apply(o) || [];
      /* tidy: marks and checked hand items older than four months */
      const old = Date.now() - PRUNE_DAYS * 864e5;
      Object.keys(o.marks).forEach(k => { if(new Date(o.marks[k].at).getTime() < old){ const hid = k.split('|h:')[1]; delete o.marks[k]; if(hid) delete o.items[hid]; } });
      return ch;
    });
    if(out.error){ S.msg = failWords + ' Not saved: ' + (out.error.message || 'try again') + '.'; draw(); return false; }
    S.msg = ''; draw(); return true;
  }
  async function check(list, key, box){
    if(list === 'badges' && key.indexOf('h:') !== 0){
      box.checked = false;
      if(typeof W.ckdBadgeMailed !== 'function'){ S.msg = 'The badge list is not loaded on this page.'; draw(); return; }
      await W.ckdBadgeMailed(key, box); draw(); return;
    }
    const L = allLists().find(x => x.id === list), it = L && rowsFor(L).open.find(x => x.key === key); if(!it){ draw(); return; }
    box.disabled = true;
    await save(o => { o.marks[list + '|' + key] = { at:new Date().toISOString(), by:actor(), sig:it.sig == null ? null : it.sig }; return ['check']; }, 'Your check on ' + it.name + ' was');
  }
  async function undo(list, key){
    await save(o => { if(!o.marks[list + '|' + key]) return []; delete o.marks[list + '|' + key]; return ['undo']; }, 'The undo was');
  }
  async function add(list, input){
    const text = String((input && input.value) || '').trim(); if(!text) return;
    const id = 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const ok = await save(o => { o.items[id] = { list, text, at:new Date().toISOString(), by:actor() }; return ['add']; }, '"' + text + '" was');
    if(ok){ S.adding = ''; draw(); }
  }
  async function remove(hid){
    const it = store().items[hid]; if(!it) return;
    if(!(await W.ccConfirm('Remove "' + it.text + '" from the list? Use Remove for something added by mistake. If it got done, check it off instead.'))) return;
    await save(o => { if(!o.items[hid]) return []; delete o.items[hid]; Object.keys(o.marks).forEach(k => { if(k.endsWith('|h:' + hid)) delete o.marks[k]; }); return ['remove']; }, 'The remove was');
  }
  async function newList(){
    if(!owner()) return;
    const name = String((await W.ccPrompt('Name the new list. Everyone in the office will see it as a card on My Work.', '')) || '').trim(); if(!name) return;
    const id = 'l' + Date.now().toString(36);
    await save(o => { o.lists[id] = { name:name.slice(0, 80), at:new Date().toISOString(), by:actor() }; return ['list']; }, 'The new list was');
  }
  async function archive(id){
    if(!owner()) return;
    const L = store().lists[id]; if(!L) return;
    if(!(await W.ccConfirm('Archive the list "' + L.name + '"? It comes off My Work for everyone.'))) return;
    await save(o => { if(!o.lists[id]) return []; o.lists[id].archived_at = new Date().toISOString(); o.lists[id].archived_by = actor(); return ['archive']; }, 'The archive was');
  }
  async function notNeeded(offerId, btn){ if(typeof W.ckdBadgeNotNeeded === 'function') await W.ckdBadgeNotNeeded(offerId, btn); draw(); }

  W.OFL = { render, draw, refresh:() => loadDrivers(true), check, undo, add, remove, newList, archive, notNeeded,
    toggle:id => { S.open[id] = !S.open[id]; draw(); }, addOpen:id => { S.adding = S.adding === id ? '' : id; draw(); const i = document.getElementById('oflAddIn'); if(i) i.focus(); },
    _steps:steps, _shortNotice:shortNotice, _rowsFor:rowsFor, state:S };
})();
