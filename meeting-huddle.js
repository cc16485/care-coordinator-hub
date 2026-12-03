/* =====================================================================================================================
   MONDAY HUDDLE AND FRIDAY WRAP-UP, in Team Meetings (2026-12-02). Samantha approved the mockup ("Yes, build it"),
   Reports & Insights Phase 2 (https://claude.ai/artifact/HtFKCEUQ1umZZaAUbvsXob). Both meetings 12:30 PM Central so
   Krystal and Mary can both be there; Samantha joins by video ("Join video" opens the team room).

   MONDAY plans the week: last week's commitments first (Done / Partly / Not yet, with the number then and now), last
   week's numbers, staffing for the next 14 days, new families and recruiting, concerns, then this week's commitments.
   FRIDAY checks progress before the weekend: Monday's commitments so far, the weekend (Friday to Sunday), where Samantha
   may need to jump in, and the handoff.

   WHERE THE NUMBERS COME FROM. AxisCare visits through the huddle-week server function (read only; office sign-in). The
   rest from what this Hub already holds: leads, care assessments, check-ins, open cards, attendance events, and the
   applicant list. Anything that can't be read shows "not known yet", never 0.

   COMMITMENTS are items on the same Stand-Up list (standup_notes, category "Meeting action") with a `measure`, saved
   through the Stand-Up code's safe changes (SUB.suCreate / SUB.suMutate). A measure the Hub can check itself:
     first_shift   a caregiver (AxisCare id) worked a clocked visit since the commitment was made
     start_care    a client (AxisCare id) had a clocked visit since the commitment was made
     cover_client  no open visits left for that client in the next 14 days
     card_closed   a Hub card (ops item) is no longer open
     tick          nothing to read: its owner ticks Done
   Unfinished commitments stay open and come back to the next meeting with their history. Logging a meeting saves it in
   Team Meetings (team_meetings) with the numbers it showed and what was decided. NOTHING here texts or emails anyone.
   ===================================================================================================================== */
(function(){
  'use strict';
  const FN = 'https://zngsgedlsxinbygwmxwn.supabase.co/functions/v1/huddle-week';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const UNK = 'not known yet';

  /* ---------------------------------------------- dates (Central, YYYY-MM-DD) ---------------------------------------------- */
  const chiToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
  const add = (d, n) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const dow = d => new Date(d + 'T12:00:00Z').getUTCDay();            // 0 Sunday .. 6 Saturday
  const mondayOf = d => add(d, -((dow(d) + 6) % 7));
  /** The windows a meeting reads, for a given day. The pay week is Monday to Sunday. */
  function windows(kind, day){
    const mon = mondayOf(day || chiToday());
    if(kind === 'friday') return { week: [mon, day || chiToday()], weekend: [add(mon, 4), add(mon, 6)], next14: [day || chiToday(), add(day || chiToday(), 13)], label: 'week so far' };
    return { week: [add(mon, -7), add(mon, -1)], prior: [add(mon, -14), add(mon, -8)], thisWeek: [mon, add(mon, 6)], next14: [day || chiToday(), add(day || chiToday(), 13)], label: 'last week' };
  }
  const dayWord = d => d ? new Date(d.slice(0, 10) + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }) : '';
  const clock = s => { const m = /(\d{1,2}):(\d{2})/.exec(String(s || '').slice(11)); if(!m) return ''; let h = +m[1]; const ap = h < 12 ? 'AM' : 'PM'; h = h % 12 || 12; return h + ':' + m[2] + ' ' + ap; };
  /* a date as YYYY-MM-DD: ISO strings as they are; dates written in words ("Wednesday, October 28, 2026 3:30 PM", how the
     Hub stores assessment times) are read as Central dates. Anything unreadable is no date. */
  const ymd = d => { const s = String(d || '').trim(); if(!s) return ''; if(/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const t = Date.parse(s.replace(/^[A-Za-z]+,\s*/, '').replace(/\s+at\s+/i, ' ')); return isNaN(t) ? '' : new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); };
  const inWin = (d, w) => { const x = ymd(d); return !!x && x >= w[0] && x <= w[1]; };

  /* ---------------------------------------------- the server call ---------------------------------------------- */
  async function week(from, to, ask){
    try{
      const s = (await sb.auth.getSession()).data.session;
      if(!s) return { ok: false, error: 'Sign in first.' };
      const r = await fetch(FN, { method: 'POST', headers: { Authorization: 'Bearer ' + s.access_token, 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.assign({ from, to }, ask || {})) });
      const j = await r.json().catch(() => ({}));
      if(!r.ok || !j.ok) return { ok: false, error: j.error || ('AxisCare numbers are not set up yet (' + r.status + ')') };
      return j;
    }catch(e){ return { ok: false, error: 'Could not reach the server just now.' }; }
  }

  /* ---------------------------------------------- commitments ---------------------------------------------- */
  const MEASURES = {
    first_shift: 'A new caregiver works their first visit',
    start_care: 'A new family has their first visit',
    cover_client: 'A client has no open visits in the next 14 days',
    card_closed: 'A Hub card gets closed',
    tick: 'Something else (the owner ticks Done)',
  };
  const isCommit = i => i && !i.archived_at && i.category === 'Meeting action' && i.measure;
  /* the people at these meetings: My Team minus the CDS evening desk (her CDS work stays separate, 2026-12-02) */
  const team = () => { const all = (window.SUB && SUB.people()) || [];
    try{ const ev = new Set((roleEveryone() || []).filter(s => s && s.shift === 'evening').map(s => String(s.email || '').toLowerCase())); return all.filter(p => !ev.has(p.email)); }catch(e){ return all; } };
  /** What the Hub can tell about one commitment. now = {caregivers, clients} checks from huddle-week since it was made,
      next = this 14 days' open list, ops = DATA.ops_items. Returns {state: done|partly|open|tick, now: words} */
  function judge(c, now, next, ops){
    if(c.status === 'done') return { state: 'done', now: 'marked done' };
    const m = c.measure || {}, id = String(m.target_id || '');
    if(m.kind === 'first_shift' || m.kind === 'start_care'){
      const t = now && now[m.kind === 'first_shift' ? 'caregivers' : 'clients'];
      if(!t || !t[id]) return { state: 'open', now: UNK };
      return t[id].clocked > 0 ? { state: 'done', now: 'worked a visit' } : t[id].visits > 0 ? { state: 'partly', now: 'on the schedule, not clocked yet' } : { state: 'open', now: 'no visit yet' };
    }
    if(m.kind === 'cover_client'){
      if(!next) return { state: 'open', now: UNK };
      const left = next.filter(v => String(v.client_id) === id).length;
      return left ? { state: m.baseline && left < m.baseline ? 'partly' : 'open', now: left + ' open' + (m.baseline != null ? ', was ' + m.baseline : '') } : { state: 'done', now: 'all covered' + (m.baseline != null ? ', was ' + m.baseline : '') };
    }
    if(m.kind === 'card_closed'){
      const o = (ops || []).find(x => String(x.id) === id);
      return !o ? { state: 'open', now: UNK } : o.status === 'open' ? { state: 'open', now: 'still open' } : { state: 'done', now: 'card closed' };
    }
    return { state: 'tick', now: 'no record to check' };
  }

  /* ---------------------------------------------- numbers from the Hub ---------------------------------------------- */
  function hubNumbers(w){
    const D = (typeof DATA !== 'undefined' && DATA) || {};
    const leads = (typeof leadsCounted === 'function' ? leadsCounted() : (D.leads || [])).filter(l => l && !l.archived);
    const active = leads.filter(l => l.status !== 'Converted' && l.status !== 'Lost');
    const ahead = [chiToday(), add(chiToday(), 13)];
    const ev = (D.attendance_events || []).filter(e => inWin(e.shift_date, w.week));
    const ops = (D.ops_items || []).filter(i => i && i.status === 'open' && (typeof opsCanSee !== 'function' || opsCanSee(i)));
    let ciDue = null;
    /* the Hub stopped recording client check-ins (latest 2026-09-18; they are kept in AxisCare now): unknown, not 0 */
    const ciKept = (D.client_checkins || []).some(c => String(c.checkin_date || c.at || '').slice(0, 10) >= add(chiToday(), -60));
    try{ if(ciKept && typeof ciLatestByClient === 'function') ciDue = ciLatestByClient().filter(c => c.next_checkin_due && c.next_checkin_due <= add(chiToday(), 7)).length; }catch(e){}
    return {
      leads_active: active.length,
      leads_new: leads.filter(l => inWin(l.created_at, w.week)).length,
      assessments: leads.filter(l => inWin(l.assessment_at, ahead)).length + (D.care_assessments || []).filter(a => a && !a.lead_id && inWin(a.visit_date, ahead)).length,
      starts_ahead: leads.filter(l => inWin(l.desired_start, ahead) && l.status !== 'Lost').length,
      callins: ev.filter(e => e.type === 'callin').length, tardies: ev.filter(e => e.type === 'tardy').length, ncns: ev.filter(e => e.type === 'ncns').length,
      concerns: ops.filter(i => i.kind === 'client_issue').length,
      checkins_due: ciDue,
      ops,
    };
  }
  async function recruiting(w){
    try{
      const { data, error } = await sb.from('job_applicants').select('status,created_at,offer_sent_at,hired_at,axiscare_id,first_name,last_name')
        .gte('created_at', add(w.week[0], -60) + 'T00:00:00');
      if(error) throw error;
      const rows = data || [];
      return { ok: true, pipeline_new: rows.filter(r => r.status === 'new' || r.status === 'partial').length, pipeline_offer: rows.filter(r => r.status === 'offer').length,
        applied: rows.filter(r => inWin(r.created_at, w.week)).length, offers: rows.filter(r => inWin(r.offer_sent_at, w.week)).length,
        hired: rows.filter(r => inWin(r.hired_at, w.week)).length,
        recent_hires: rows.filter(r => r.hired_at && r.axiscare_id && String(r.hired_at).slice(0, 10) >= add(chiToday(), -45)).map(r => ({ ax: String(r.axiscare_id), name: r.first_name || '' })),
        no_ax: rows.filter(r => r.hired_at && !r.axiscare_id && String(r.hired_at).slice(0, 10) >= add(chiToday(), -45)).map(r => ({ first: String(r.first_name || '').trim(), last: String(r.last_name || '').trim() })).filter(r => r.first) };
    }catch(e){ return { ok: false }; }
  }

  /* ---------------------------------------------- the meeting view ---------------------------------------------- */
  const S = { kind: null, w: null, data: null, busy: false };
  const pill = (cls, t) => '<span class="mh-pill mh-' + cls + '">' + esc(t) + '</span>';
  const tile = (label, n, sub) => '<div class="mh-tile"><div class="mh-l">' + esc(label) + '</div><div class="mh-n">' + (n == null ? '<span class="mh-unk">' + UNK + '</span>' : esc(n)) + '</div>' + (sub ? '<div class="mh-s">' + esc(sub) + '</div>' : '') + '</div>';
  const sec = (t, min) => '<div class="mh-sec">' + esc(t) + (min ? ' <span class="mh-min">(' + min + ' min)</span>' : '') + '</div>';
  const row = (p, title, sub, right, act) => '<div class="mh-row">' + p + '<div class="mh-g"><b>' + esc(title) + '</b>' + (sub ? '<div class="mh-w">' + esc(sub) + '</div>' : '') + '</div>'
    + (right ? '<span class="mh-w">' + esc(right) + '</span>' : '') + (act || '') + '</div>';
  function style(){
    if(document.getElementById('mhStyle')) return;
    const st = document.createElement('style'); st.id = 'mhStyle';
    st.textContent = '#mhView{position:fixed;inset:0;z-index:9000;background:var(--bg,#F6F9FD);overflow:auto;padding:18px}'
      + '#mhView .mh-in{max-width:980px;margin:0 auto;background:#fff;border:1px solid var(--border,#E2E8F0);border-radius:12px;padding:18px 22px}'
      + '.mh-hd{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center;border-bottom:1px solid var(--border,#E2E8F0);padding-bottom:10px;margin-bottom:6px}'
      + '.mh-hd h2{margin:0;font-size:22px;color:var(--navy,#0E3860)}.mh-sec{font-size:13px;font-weight:800;color:var(--navy,#0E3860);margin:18px 0 8px;letter-spacing:.02em}.mh-min{font-weight:400;color:var(--text-muted,#6B7280)}'
      + '.mh-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}.mh-tile{background:var(--bg,#F6F9FD);border-radius:8px;padding:10px 12px}'
      + '.mh-l{font-size:12.5px;color:var(--text-muted,#6B7280)}.mh-n{font-size:26px;font-weight:700;color:var(--navy,#0E3860)}.mh-s{font-size:12.5px;color:var(--text-muted,#6B7280)}.mh-unk{font-size:14px;font-weight:400;color:var(--text-muted,#6B7280)}'
      + '.mh-row{display:flex;gap:10px;align-items:center;border:1px solid var(--border,#E2E8F0);border-radius:8px;padding:8px 10px;margin-bottom:6px;font-size:14px;flex-wrap:wrap}.mh-g{flex:1;min-width:200px}.mh-w{font-size:12.5px;color:var(--text-muted,#6B7280)}'
      + '.mh-pill{font-size:12px;padding:2px 9px;border-radius:999px;white-space:nowrap;font-weight:700}.mh-done{background:#DCFCE7;color:#166534}.mh-partly{background:#FEF3C7;color:#92400E}.mh-open{background:#FEE2E2;color:#991B1B}.mh-tick,.mh-nt{background:#EEF2F7;color:#334155}'
      + '.mh-add{display:grid;grid-template-columns:2fr 1fr 1fr;gap:8px;margin-top:6px}.mh-add2{display:grid;grid-template-columns:1.2fr 1.8fr;gap:8px;margin-top:6px}@media(max-width:700px){.mh-add,.mh-add2{grid-template-columns:1fr}}';
    document.head.appendChild(st);
  }
  function shell(inner){
    style();
    let el = document.getElementById('mhView');
    if(!el){ el = document.createElement('div'); el.id = 'mhView'; document.body.appendChild(el); }
    el.innerHTML = '<div class="mh-in">' + inner + '</div>';
    return el;
  }
  function close(){ const el = document.getElementById('mhView'); if(el) el.remove(); S.kind = null; }

  async function open(kind){
    S.kind = kind === 'friday' ? 'friday' : 'monday'; S.w = windows(S.kind); S.data = null;
    shell(head() + '<div class="field-note" style="padding:20px 0;">Gathering this week\'s numbers from AxisCare and the Hub…</div>');
    await load(); render();
  }
  function head(){
    const t = S.kind === 'friday' ? 'Friday wrap-up' : 'Monday huddle';
    const w = S.w ? S.w.week : null;
    return '<div class="mh-hd"><div><h2>' + t + '</h2><div class="mh-w">' + esc(dayWord(chiToday())) + ' · 12:30 PM · ' + (S.w ? S.w.label + ' ' + esc(dayWord(w[0])) + ' to ' + esc(dayWord(w[1])) : '') + '</div></div>'
      + '<div style="display:flex;gap:8px;flex-wrap:wrap;"><button class="secondary" onclick="tmVideo()">Join video</button><button class="secondary" onclick="MH.refresh()">Refresh</button><button class="secondary" onclick="MH.close()">Close</button></div></div>';
  }
  async function load(){
    const w = S.w;
    try{ if(window.SUB && SUB.suLoad) await Promise.all([SUB.suLoad(true), SUB.tmLoad(true)]); }catch(e){}
    const items = ((window.SUB && SUB.SU && SUB.SU.items) || []).filter(isCommit);
    const open = items.filter(c => c.status !== 'done');
    const since = open.map(c => String(c.created_at || '').slice(0, 10)).filter(Boolean).sort()[0] || w.week[0];
    const cgIds = open.filter(c => c.measure.kind === 'first_shift').map(c => String(c.measure.target_id));
    const clIds = open.filter(c => c.measure.kind === 'start_care').map(c => String(c.measure.target_id));
    const rec = await recruiting(w);
    const hireIds = rec.ok ? rec.recent_hires.map(h => h.ax) : [];
    const checkFrom = since < add(chiToday(), -16) ? add(chiToday(), -16) : since;   // the server reads at most 16 days
    const [main, prior, next, ahead, checks, weekend] = await Promise.all([
      week(w.week[0], w.week[1]),
      w.prior ? week(w.prior[0], w.prior[1]) : Promise.resolve(null),
      week(w.next14[0], w.next14[1]),
      w.thisWeek ? week(w.thisWeek[0], w.thisWeek[1]) : Promise.resolve(null),
      (cgIds.length || clIds.length || hireIds.length) ? week(checkFrom, chiToday(), { caregiver_ids: cgIds.concat(hireIds), client_ids: clIds }) : Promise.resolve(null),
      w.weekend ? week(w.weekend[0], w.weekend[1]) : Promise.resolve(null),
    ]);
    let kind = null;
    try{ const { data, error } = await sb.from('kind_words').select('quote,who,about,status,said_on,created_at').gte('created_at', w.week[0] + 'T00:00:00').order('created_at', { ascending: false }).limit(30);
      if(error) throw error; kind = data || []; }catch(e){ kind = null; }
    S.data = { items, main, prior, next, ahead, checks, weekend, rec, kind, hub: hubNumbers(w) };
  }
  const W = r => r && r.ok ? r.week : null;

  /* ---------------- WINS TO CELEBRATE (her word 2026-12-03: "meetings should also feed me 'wins' and things to praise the team
     for"). Found, never typed: families who started care, open shifts the team covered (and the caregiver who said yes), new
     families reached within 5 minutes, commitments kept, kind words families said (the Kind Words jar). Praise names the
     person; nothing is ranked and nothing becomes a work card (her rule: praise goes to Kind Words). Pure: the test calls it. */
  function wins(w, items, kind){
    const D = (typeof DATA !== 'undefined' && DATA) || {}, out = [];
    const nm = e => { const p = (window.SUB && SUB.people && SUB.people()) || []; const f = p.find(x => x.email === String(e || '').toLowerCase()); return f ? f.name.split(' ')[0] : (String(e || '').split('@')[0] || ''); };
    const leads = (typeof leadsCounted === 'function' ? leadsCounted() : (D.leads || [])).filter(l => l && !l.archived);
    leads.filter(l => inWin(l.converted_at, w.week)).forEach(l => out.push({ kind: 'start', who: String(l.assigned_coordinator || '').split(' ')[0], text: 'Started care: ' + leadName(l) }));
    const cov = (D.coverage_cases || []).filter(c => c && c.status === 'resolved' && c.covered_by && inWin(c.resolved_at, w.week));
    if(cov.length){ const cg = {}; cov.forEach(c => { const n = String(c.covered_by).split(' ')[0]; cg[n] = (cg[n] || 0) + 1; });
      out.push({ kind: 'cover', who: '', text: cov.length + ' open shift' + (cov.length > 1 ? 's' : '') + ' covered · thank ' + Object.entries(cg).map(([n, k]) => n + (k > 1 ? ' (' + k + ')' : '')).join(', ') }); }
    const fast = {}; leads.filter(l => inWin(l.created_at, w.week) && l.first_human_attempt_at && (Date.parse(l.first_human_attempt_at) - Date.parse(l.created_at)) / 6e4 <= 5)
      .forEach(l => { const o = String(l.assigned_coordinator || '').split(' ')[0] || 'The team'; fast[o] = (fast[o] || 0) + 1; });
    Object.entries(fast).forEach(([o, k]) => out.push({ kind: 'fast', who: o, text: o + ' called ' + k + ' new famil' + (k > 1 ? 'ies' : 'y') + ' within 5 minutes' }));
    (items || []).filter(c => c.status === 'done' && inWin(c.updated_at, w.week)).forEach(c => out.push({ kind: 'kept', who: nm(c.assigned_to_email), text: 'Kept: ' + c.summary }));
    (kind || []).slice(0, 4).forEach(k => out.push({ kind: 'kind', who: String(k.about || ''), text: '"' + String(k.quote || '').slice(0, 160) + '"' + (k.who ? ' (' + k.who + ')' : '') + (k.about ? ' about ' + k.about : '') }));
    return out;
  }
  function winsHtml(list){
    if(!list || !list.length) return '<div class="mh-w" style="padding:4px 0 8px;">No wins found in the records yet. Ask the team: what went well?</div>';
    const tag = { start: 'Started', cover: 'Covered', fast: 'Fast', kept: 'Kept', kind: 'Kind words' };
    return list.map(x => row(pill('done', tag[x.kind] || 'Win'), x.text, x.who && x.kind !== 'kind' && x.kind !== 'fast' ? 'thank ' + x.who : '')).join('')
      + '<div class="mh-w" style="margin:4px 0 6px;">Say thank you in the meeting. A kind word for a caregiver goes in the Kind Words jar on My Desk.</div>';
  }

  function commitRows(list){
    const d = S.data, now = W(d.checks) ? W(d.checks).checks : null, next = W(d.next) ? W(d.next).open_list : null;
    if(!list.length) return '<div class="mh-w" style="padding:4px 0 8px;">No commitments open.</div>';
    return list.map(c => {
      const j = judge(c, now, next, d.hub.ops), who = c.assigned_to || (window.SUB ? SUB.nameOf(c.assigned_to_email) : '') || 'No owner';
      const p = j.state === 'done' ? pill('done', 'Done') : j.state === 'partly' ? pill('partly', 'Partly') : j.state === 'tick' ? pill('tick', 'Tick it') : pill('open', 'Not yet');
      const act = c.status === 'done' ? '' : '<button class="secondary" style="padding:4px 10px;font-size:12.5px;" onclick="MH.done(\'' + esc(c.id) + '\')">Mark done</button>';
      return row(p, c.summary || '', who + (c.due ? ' · due ' + dayWord(c.due) : '') + ' · ' + (MEASURES[c.measure.kind] || ''), j.now, act);
    }).join('');
  }
  /* ---------------- NEW FAMILIES AND NEW STARTS (her word 2026-12-03: "I want leads and new starts to be a big thing") ----------------
     Every active lead that needs a move, most urgent first: a follow-up that is late, then hot, then newest. Families who said yes and
     haven't started, and who started or was lost last week. Each row opens the lead. */
  const days = d => { const x = ymd(d); return x ? Math.round((Date.parse(chiToday() + 'T12:00:00Z') - Date.parse(x + 'T12:00:00Z')) / 864e5) : null; };
  /* lead_temp is a record {v: 'hot'|'warm'|'cold', by, at, why} since 2026-11-27, a plain word on older leads */
  const leadTemp = l => { const t = l && l.lead_temp; return String(t && typeof t === 'object' ? (t.v || '') : (t || '')).toLowerCase(); };
  const tries = l => Math.max(Array.isArray(l.contact_events) ? l.contact_events.length : 0, Number(l.contact_attempts) || 0);
  const leadName = l => l.client_name || [l.client_first_name, l.client_last_name].filter(Boolean).join(' ') || [l.first_name, l.last_name].filter(Boolean).join(' ') || 'A family';
  function growth(w){
    const D = (typeof DATA !== 'undefined' && DATA) || {};
    const leads = (typeof leadsCounted === 'function' ? leadsCounted() : (D.leads || [])).filter(l => l && !l.archived);
    const active = leads.filter(l => l.status !== 'Converted' && l.status !== 'Lost');
    const late = l => { const f = ymd(l.follow_up_due); return !!f && f < chiToday(); };
    const temp = l => leadTemp(l);
    const rank = l => (late(l) ? 0 : 3) + (temp(l) === 'hot' ? 0 : temp(l) === 'warm' ? 1 : 2);
    const list = active.slice().sort((a, b) => rank(a) - rank(b) || String(b.created_at || '').localeCompare(String(a.created_at || '')));
    const yes = active.filter(l => l.said_yes_at);
    /* HOW FAST AND HOW OFTEN (her word 2026-12-03: "a big issue is us not being aggressive enough with initial contact and
       following up on leads"). Team numbers only, never a ranking. First try = first_human_attempt_at vs created_at; a lead the
       office made from a call the family placed has its call before the lead, so it counts as within 5 minutes. */
    const fresh = leads.filter(l => inWin(l.created_at, [add(chiToday(), -30), chiToday()]));
    const tried = fresh.filter(l => l.first_human_attempt_at);
    const mins = l => (Date.parse(l.first_human_attempt_at) - Date.parse(l.created_at)) / 6e4;
    const speed = { n: fresh.length, within5: tried.filter(l => mins(l) <= 5).length, over60: tried.filter(l => mins(l) > 60).length, never: fresh.filter(l => !l.first_human_attempt_at && l.status !== 'Lost').length,
      reached24: fresh.filter(l => l.first_human_contact_at && (Date.parse(l.first_human_contact_at) - Date.parse(l.created_at)) <= 864e5).length,
      noNext: active.filter(l => !ymd(l.follow_up_due)).length, notReached: active.filter(l => !l.first_human_contact_at && !l.last_contacted_at).length,
      quiet3: active.filter(l => { const d = days(l.last_contacted_at); return d == null || d >= 3; }).length };
    return { active, list, speed, late: active.filter(late).length, hot: active.filter(l => temp(l) === 'hot').length, yes,
      new_week: leads.filter(l => inWin(l.created_at, w.week)), started: leads.filter(l => inWin(l.converted_at, w.week)), lost: leads.filter(l => inWin(l.lost_at, w.week)) };
  }
  function growthHtml(g){
    const btn = (t, js) => '<button class="secondary" style="padding:4px 10px;font-size:12.5px;" onclick="' + js + '">' + esc(t) + '</button>';
    let h = '<div class="mh-tiles">' + tile('Active leads', g.active.length, g.hot + ' hot') + tile('New last week', g.new_week.length, '')
      + tile('Said yes, not started', g.yes.length, 'start these first') + tile('Started last week', g.started.length, g.lost.length + ' lost') + tile('Follow-ups late', g.late, g.late ? 'call today' : 'none late') + '</div>';
    const sp = g.speed, pct = (a, b) => b ? Math.round(a / b * 100) + '%' : null;
    h += '<div class="mh-w" style="margin:12px 0 4px;font-weight:700;">How fast and how often we reach them (last 30 days, the whole team)</div><div class="mh-tiles">'
      + tile('First try within 5 minutes', pct(sp.within5, sp.n), sp.within5 + ' of ' + sp.n + ' new families · goal 100%')
      + tile('Waited over an hour', sp.over60, sp.never ? sp.never + ' never tried yet' : '')
      + tile('Talked with them within a day', pct(sp.reached24, sp.n), sp.reached24 + ' of ' + sp.n)
      + tile('Open, no word in 3+ days', sp.quiet3, sp.notReached + ' never reached · ' + sp.noNext + ' with no next step') + '</div>';
    if(g.yes.length) h += '<div class="mh-w" style="margin:10px 0 4px;font-weight:700;">Said yes: get them started</div>' + g.yes.slice(0, 6).map(l =>
      row(pill('partly', 'Yes'), leadName(l), [l.assigned_coordinator || 'no owner', l.desired_start ? 'wants to start ' + (dayWord(ymd(l.desired_start)) || l.desired_start) : 'start date not set', days(l.said_yes_at) != null ? 'said yes ' + days(l.said_yes_at) + ' days ago' : ''].filter(Boolean).join(' · '), '',
        btn('Open lead', "MH.lead('" + esc(l.id) + "')"))).join('');
    h += '<div class="mh-w" style="margin:10px 0 4px;font-weight:700;">Next moves, most urgent first</div>' + (g.list.filter(l => !l.said_yes_at).slice(0, 8).map(l => {
      const f = ymd(l.follow_up_due), lt = f && f < chiToday(), t = leadTemp(l);
      const p = lt ? pill('open', 'Late') : t === 'hot' ? pill('partly', 'Hot') : !l.last_contacted_at && !l.first_human_contact_at ? pill('open', 'Not reached') : pill('nt', t ? t[0].toUpperCase() + t.slice(1) : 'New');
      const lc = days(l.last_contacted_at);
      return row(p, leadName(l), [l.status || 'New', l.assigned_coordinator || 'no owner', lc != null ? 'last talked ' + (lc === 0 ? 'today' : lc + ' days ago') : 'not reached yet', tries(l) + ' tries', f ? 'follow-up ' + dayWord(f) + (lt ? ' (late)' : '') : 'no next step set'].join(' · '), '',
        btn('Open lead', "MH.lead('" + esc(l.id) + "')"));
    }).join('') || '<div class="mh-w">No active leads.</div>');
    if(g.lost.length) h += '<div class="mh-w" style="margin:6px 0;">Lost last week: ' + g.lost.map(l => esc(leadName(l)) + (l.lost_reason ? ' (' + esc(l.lost_reason) + ')' : '')).join(', ') + '</div>';
    return h;
  }
  /* ---------------- WHAT WE NEED TO HIRE FOR (her word 2026-12-03: "what we need to be hiring for, find the gaps, be proactive") ----------------
     From AxisCare: the open visits in the next 14 days by time of day and weekend, clients who keep coming up open (they need a
     regular caregiver), and the hours above 40 this week (overtime is a hiring gap too). Then the applicant pipeline against it. */
  const hrsOf = v => { const a = Date.parse(String(v.start).replace(' ', 'T')), b = Date.parse(String(v.end).replace(' ', 'T')); return isFinite(a) && isFinite(b) && b > a ? (b - a) / 36e5 : 0; };
  function bucket(v){ const hh = +String(v.start).slice(11, 13), wk = [0, 6].includes(dow(v.date));
    return (wk ? 'Weekend ' : 'Weekday ') + (hh >= 21 || hh < 5 ? 'overnights' : hh < 12 ? 'mornings' : hh < 17 ? 'afternoons' : 'evenings'); }
  function gaps(n, a){
    if(!n) return null;
    const by = {}; let open = 0;
    n.open_list.forEach(v => { const h = hrsOf(v); open += h; const b = bucket(v); by[b] = (by[b] || 0) + h; });
    const per = {}; n.open_list.forEach(v => { if(v.client_id) per[v.client_id] = per[v.client_id] || { name: v.client, n: 0, hrs: 0 }; if(v.client_id){ per[v.client_id].n++; per[v.client_id].hrs += hrsOf(v); } });
    const regular = Object.values(per).filter(c => c.n >= 2).sort((x, y) => y.hrs - x.hrs);
    const ot = a ? a.over_40.reduce((s, c) => s + (c.hours - 40), 0) : null;
    const weekly = Math.round(open / 2 + (ot || 0));
    return { open: Math.round(open), by: Object.entries(by).sort((x, y) => y[1] - x[1]), regular, ot: ot == null ? null : Math.round(ot), weekly };
  }
  function gapsHtml(gp, r){
    if(!gp) return row(pill('nt', '?'), 'Hiring gaps', UNK);
    const top = gp.by.slice(0, 2).map(([b]) => b.toLowerCase());
    let h = '<div class="mh-tiles">' + tile('Open hours, next 14 days', gp.open, gp.by.length ? 'most: ' + top.join(', ') : 'none open')
      + tile('Hours over 40 this week', gp.ot, 'overtime is a hiring gap too') + tile('Hire for about', gp.weekly + ' h a week', 'open hours a week plus overtime')
      + tile('In the pipeline', r.ok ? r.pipeline_new + ' new · ' + r.pipeline_offer + ' offers' : null, 'applicants, last 60 days') + '</div>';
    if(gp.by.length) h += '<div class="mh-w" style="margin:10px 0 4px;font-weight:700;">Where the open hours are</div>' + gp.by.map(([b, hr]) =>
      row(pill(hr >= 8 ? 'open' : 'partly', Math.round(hr) + ' h'), b, '')).join('');
    if(gp.regular.length) h += '<div class="mh-w" style="margin:10px 0 4px;font-weight:700;">Clients who need a regular caregiver</div>' + gp.regular.slice(0, 6).map(c =>
      row(pill('open', c.n + ' open'), c.name || 'Client', Math.round(c.hrs) + ' hours open in the next 14 days')).join('');
    const say = gp.weekly <= 0 ? 'No gap right now: keep the pipeline warm.'
      : 'Hire for about ' + gp.weekly + ' hours a week' + (top.length ? ', mostly ' + top.join(' and ') : '') + (r.ok && r.pipeline_new + r.pipeline_offer < 3 ? '. The pipeline is thin: post for those shifts this week.' : '.');
    return h + '<div style="margin:8px 0 2px;font-size:14px;"><b>' + esc(say) + '</b></div>';
  }

  function render(){
    if(!S.kind) return;
    const d = S.data, w = S.w; if(!d){ return; }
    const m = W(d.main), p = W(d.prior), n = W(d.next), a = W(d.ahead), we = W(d.weekend), h = d.hub, r = d.rec;
    const why = !m && d.main && d.main.error ? '<div class="mh-w" style="margin:6px 0;">AxisCare numbers: ' + esc(d.main.error) + '</div>' : '';
    const diff = (x, y, unit) => (x == null || y == null) ? '' : (x >= y ? 'up ' : 'down ') + Math.abs(Math.round((x - y) * 10) / 10) + unit + ' from the week before';
    const openCommits = d.items.filter(c => c.status !== 'done' || String(c.updated_at || '').slice(0, 10) >= w.week[0]);
    let html = head() + why;

    if(S.kind === 'monday'){
      html += sec('Wins to celebrate', 3) + winsHtml(wins(w, d.items, d.kind));
      html += sec("1 · Last week's commitments", 5) + commitRows(openCommits);
      html += sec('2 · Last week at a glance') + '<div class="mh-tiles">'
        + tile('Hours of care', m ? Math.round(m.hours) : null, [p && m ? diff(Math.round(m.hours), Math.round(p.hours), ' hours') : '', m && m.live_in_hours ? Math.round(m.live_in_hours) + ' of them live-in' : ''].filter(Boolean).join(' · '))
        + tile('Active clients', m ? m.active_clients : null, p && m ? diff(m.active_clients, p.active_clients, '') : '')
        + tile('Visits covered', m && m.covered_pct != null ? m.covered_pct + '%' : null, m ? m.open + ' open' : '')
        + tile('Call-offs · late', h.callins + ' · ' + h.tardies, 'no call no shows: ' + h.ncns) + '</div>';
      html += sec('3 · Staffing, next 14 days', 7)
        + (n ? row(pill(n.open ? 'open' : 'done', n.open + ' open'), 'Unfilled visits, ' + dayWord(w.next14[0]) + ' to ' + dayWord(w.next14[1]),
            n.open_list.slice(0, 6).map(v => (v.client || 'Client') + ' ' + dayWord(v.date) + ' ' + clock(v.start)).join(' · ') + (n.open_list.length > 6 ? ' · and ' + (n.open_list.length - 6) + ' more' : ''), '',
            '<button class="secondary" style="padding:4px 10px;font-size:12.5px;" onclick="MH.go(\'coverage\')">Open coverage</button>') : row(pill('nt', '?'), 'Unfilled visits', UNK))
        + (a ? row(pill(a.over_40.length ? 'partly' : 'done', String(a.over_40.length)), 'Caregivers headed past 40 hours this week',
            a.over_40.map(c => c.name + ' ' + Math.round(c.hours) + ' h').join(' · ') || 'nobody') : row(pill('nt', '?'), 'Caregivers headed past 40 hours', UNK));
      html += sec('4 · New families and new starts', 12) + growthHtml(growth(w))
        + (h.assessments ? row(pill('nt', String(h.assessments)), h.assessments + ' assessments booked in the Hub for the next 14 days', '') : row(pill('nt', 'AxisCare'), 'Assessments', 'Home Visits are booked in AxisCare; none are booked in the Hub'));
      html += sec('5 · What we need to hire for', 8) + gapsHtml(gaps(n, a), r)
        + (r.ok ? row(pill('nt', String(r.applied)), 'Applications last week · ' + r.offers + ' offers · ' + r.hired + ' hired', readyWords(), '',
            '<button class="secondary" style="padding:4px 10px;font-size:12.5px;" onclick="MH.go(\'applicants\')">Open applicants</button>') : row(pill('nt', '?'), 'Recruiting', UNK));
      html += sec('6 · Concerns', 5) + row(pill(h.concerns ? 'partly' : 'done', String(h.concerns)), 'Open client concerns · ' + (h.checkins_due == null ? 'check-ins: kept in AxisCare now' : h.checkins_due + ' check-ins due this week'),
        'each opens its own Hub card', '', '<button class="secondary" style="padding:4px 10px;font-size:12.5px;" onclick="MH.go(\'mywork\')">Open My Work</button>');
      if(+chiToday().slice(8, 10) <= 7 && window.TMO) html += '<div class="mh-sec">First huddle of the month</div>' + row(pill('nt', 'Monthly'), 'Look at the team scorecard together', 'the same numbers every month, no names', '',
        '<button class="secondary" style="padding:4px 10px;font-size:12.5px;" onclick="TMO.scorecard()">Open the scorecard</button>');
      html += sec("7 · This week's commitments", 5) + addForm();
    } else {
      html += sec('Wins this week', 3) + winsHtml(wins(w, d.items, d.kind));
      html += sec("1 · Monday's commitments so far", 5) + commitRows(openCommits);
      html += sec('2 · Weekend ready, ' + dayWord(w.weekend[0]) + ' to ' + dayWord(w.weekend[1]), 5) + '<div class="mh-tiles">'
        + tile('Weekend visits', we ? we.visits : null, we ? we.covered + ' covered' : '')
        + tile('Still open', we ? we.open : null, we && we.open ? 'see the list below' : '')
        + tile('Hours this week so far', m ? Math.round(m.hours) : null, m ? m.active_clients + ' clients' : '') + '</div>';
      html += sec('3 · Where Samantha may need to jump in', 5) + jumpRows(we);
      html += '<div class="mh-w" style="margin:2px 0 8px;">This list is also on Samantha\'s Start My Day page all weekend.</div>';
      { const g = growth(w);
        html += sec('4 · New starts coming up', 5) + (g.yes.length ? g.yes.slice(0, 6).map(l => row(pill('partly', 'Yes'), leadName(l),
            [l.assigned_coordinator || 'no owner', l.desired_start ? 'wants to start ' + (dayWord(ymd(l.desired_start)) || l.desired_start) : 'start date not set'].join(' · '), '',
            '<button class="secondary" style="padding:4px 10px;font-size:12.5px;" onclick="MH.lead(\'' + esc(l.id) + '\')">Open lead</button>')).join('')
          : row(pill('nt', '0'), 'No family has said yes and is waiting to start', g.late ? g.late + ' lead follow-ups are late: call them before the weekend' : ''))
          + (g.late && g.yes.length ? row(pill('open', String(g.late)), 'Lead follow-ups late', 'call them before the weekend', '', '<button class="secondary" style="padding:4px 10px;font-size:12.5px;" onclick="MH.go(\'leadsstarts\')">Open leads</button>') : ''); }
      html += sec('5 · Handoff', 5) + addForm('Unfinished work: what, who owns it next, by when');
    }
    html += '<div class="mh-sec">Who was here</div><div style="display:flex;gap:12px;flex-wrap:wrap;">'
      + team().map(pp => '<label style="display:flex;gap:5px;align-items:center;font-size:13.5px;"><input type="checkbox" class="mhAtt" value="' + esc(pp.email) + '" style="width:auto;margin:0;">' + esc(pp.name) + '</label>').join('')
      + '</div><textarea id="mhNotes" rows="3" placeholder="Notes and decisions" style="width:100%;margin-top:10px;"></textarea>'
      + '<div style="display:flex;gap:8px;margin-top:12px;"><button class="primary" onclick="MH.log()">Log this ' + (S.kind === 'friday' ? 'wrap-up' : 'huddle') + '</button><button class="secondary" onclick="MH.close()">Close without logging</button></div>';
    shell(html);
  }
  function readyWords(){
    const d = S.data, r = d.rec, t = W(d.checks);
    if(!r.ok) return 'first shifts ' + UNK;
    const parts = [], noAx = r.no_ax || [];
    if(r.recent_hires.length){
      if(!t) parts.push(r.recent_hires.length + ' hired in the last 45 days (first shifts ' + UNK + ')');
      else { const waiting = r.recent_hires.filter(x => !(t.checks.caregivers[x.ax] && t.checks.caregivers[x.ax].visits > 0));
        parts.push(waiting.length ? waiting.length + ' hired, no visit in the last 16 days: ' + waiting.map(x => x.name).filter(Boolean).join(', ') : 'everyone hired in the last 45 days with an AxisCare number has a visit'); }
    }
    /* a hire whose applicant record has no AxisCare number may still be working: match their name against everyone with a
       visit last week, this week or the next 14 days (2026-12-03: Kyra and Tina were listed though they work every week) */
    const worked = new Set([d.main, d.ahead, d.next, d.prior].map(W).filter(Boolean).flatMap(x => x.by_caregiver).map(c => String(c.name || '').toLowerCase().replace(/\s+/g, ' ').trim()));
    const waitingNoAx = noAx.filter(x => !worked.has((x.first + ' ' + x.last).toLowerCase().replace(/\s+/g, ' ').trim()));
    if(waitingNoAx.length) parts.push(waitingNoAx.length + ' hired, no visits found under their name: ' + waitingNoAx.map(x => x.first + (x.last ? ' ' + x.last[0] + '.' : '')).join(', '));
    return parts.join(' · ') || 'no one hired in the last 45 days';
  }
  function jumpRows(we){
    const d = S.data, out = [];
    if(!we) return row(pill('nt', '?'), 'Weekend visits', UNK);
    we.open_list.forEach(v => out.push(row(pill('open', 'Open'), (v.client || 'Client') + ', ' + dayWord(v.date) + ' ' + clock(v.start) + (v.end ? ' to ' + clock(v.end) : ''), 'no caregiver yet')));
    const ev = (DATA.attendance_events || []).filter(e => (e.type === 'callin' || e.type === 'ncns') && String(e.shift_date || '') >= add(chiToday(), -30));
    const shaky = {}; ev.forEach(e => { const k = String(e.axiscare_caregiver_id || e.caregiver || ''); if(k) shaky[k] = (shaky[k] || 0) + 1; });
    we.by_caregiver.filter(c => (shaky[c.id] || 0) >= 2).forEach(c => out.push(row(pill('partly', 'Watch'), c.name + ' works this weekend', shaky[c.id] + ' call-offs in the last 30 days')));
    d.hub.ops.filter(i => i.kind === 'client_issue').slice(0, 4).forEach(i => out.push(row(pill('partly', 'Concern'), i.about || i.title || 'Client concern', 'open card')));
    return out.length ? out.join('') : row(pill('done', 'Clear'), 'Nothing needs Samantha this weekend', 'every weekend visit has a caregiver');
  }
  function addForm(ph){
    const ppl = team();
    const n = W(S.data.next);
    const clients = n ? [...new Map(n.open_list.map(v => [v.client_id, v.client])).entries()] : [];
    const hires = S.data.rec.ok ? S.data.rec.recent_hires : [];
    return '<div class="mh-add"><input id="mhWhat" placeholder="' + esc(ph || 'What will get done (for example: cover the Sunday evening visits)') + '">'
      + '<select id="mhWho"><option value="">Who owns it</option>' + ppl.map(pp => '<option value="' + esc(pp.email) + '">' + esc(pp.name) + '</option>').join('') + '</select>'
      + '<input id="mhDue" type="date" value="' + esc(add(chiToday(), S.kind === 'friday' ? 3 : 4)) + '"></div>'
      + '<div class="mh-add2"><select id="mhKind" onchange="MH.kindChange()">' + Object.keys(MEASURES).map(k => '<option value="' + k + '"' + (k === 'tick' ? ' selected' : '') + '>' + esc(MEASURES[k]) + '</option>').join('') + '</select>'
      + '<select id="mhTarget" data-clients="' + esc(JSON.stringify(clients)) + '" data-hires="' + esc(JSON.stringify(hires)) + '"><option value="">(nothing to pick)</option></select></div>'
      + '<div style="margin-top:8px;"><button class="secondary" onclick="MH.addCommit()">Add commitment</button> <span class="mh-w" id="mhAddMsg"></span></div>';
  }
  function kindChange(){
    const k = (document.getElementById('mhKind') || {}).value, sel = document.getElementById('mhTarget'); if(!sel) return;
    let opts = [];
    try{
      if(k === 'cover_client') opts = JSON.parse(sel.dataset.clients || '[]').map(([id, nm]) => [id, nm + ' (has open visits)']);
      else if(k === 'first_shift') opts = JSON.parse(sel.dataset.hires || '[]').map(x => [x.ax, x.name + ' (new caregiver)']);
      else if(k === 'start_care') opts = (DATA.leads || []).filter(l => l.axiscare_client_id && l.status !== 'Lost' && !l.archived).map(l => [String(l.axiscare_client_id), (l.client_name || [l.client_first_name, l.client_last_name].filter(Boolean).join(' ') || 'Client')]);
      else if(k === 'card_closed') opts = (S.data.hub.ops || []).slice(0, 80).map(i => [String(i.id), String(i.about || i.title || 'Card').slice(0, 70)]);
    }catch(e){}
    sel.innerHTML = opts.length ? '<option value="">Pick one</option>' + opts.map(([v, t]) => '<option value="' + esc(v) + '">' + esc(t) + '</option>').join('') : '<option value="">(nothing to pick)</option>';
  }
  async function addCommit(){
    const g = id => document.getElementById(id), msg = g('mhAddMsg');
    const what = String(g('mhWhat').value || '').trim().slice(0, 300), who = g('mhWho').value, due = g('mhDue').value, kind = g('mhKind').value, target = g('mhTarget').value;
    if(!what){ msg.textContent = 'Say what will get done first.'; return; }
    if(!who){ msg.textContent = 'Pick who owns it.'; return; }
    if(kind !== 'tick' && !target){ msg.textContent = 'Pick which one the Hub should check, or choose "Something else".'; return; }
    const n = W(S.data.next);
    const measure = { kind, target_id: kind === 'tick' ? '' : target, baseline: kind === 'cover_client' && n ? n.open_list.filter(v => String(v.client_id) === target).length : null, meeting: S.kind };
    try{
      await SUB.suCreate({ summary: what, category: 'Meeting action', assigned_to_email: who, due, measure }, 'Commitment made at the ' + (S.kind === 'friday' ? 'Friday wrap-up' : 'Monday huddle'));
      S.added = (S.added || []).concat([what]);
      S.data.items = ((SUB.SU && SUB.SU.items) || []).filter(isCommit);
      render();
    }catch(e){ msg.textContent = 'Not saved. Try again in a moment.'; }
  }
  async function done(id){
    const ok = await SUB.suMutate(id, it => { if(it.status === 'done') return null; it.status = 'done'; return 'Marked done at the ' + (S.kind === 'friday' ? 'Friday wrap-up' : 'Monday huddle'); });
    if(ok){ S.data.items = ((SUB.SU && SUB.SU.items) || []).filter(isCommit); render(); }
  }
  async function log(){
    const d = S.data, w = S.w, m = W(d.main), we = W(d.weekend), who = SUB.me(), list = SUB.people();
    const att = [...document.querySelectorAll('.mhAtt:checked')].map(x => x.value);
    const notes = String((document.getElementById('mhNotes') || {}).value || '').trim().slice(0, 4000);
    const open = d.items.filter(c => c.status !== 'done'), made = d.items.filter(c => String(c.created_at || '').slice(0, 10) === chiToday());
    const now = W(d.checks) ? W(d.checks).checks : null, next = W(d.next) ? W(d.next).open_list : null;
    const lines = d.items.filter(c => c.status !== 'done' || String(c.updated_at || '').slice(0, 10) >= w.week[0])
      .map(c => '• ' + c.summary + ': ' + judge(c, now, next, d.hub.ops).now + ' (' + (c.assigned_to || SUB.nameOf(c.assigned_to_email, list)) + ')');
    const rec = { id: 'tm_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), meeting_name: S.kind === 'friday' ? 'Friday wrap-up' : 'Monday huddle',
      meeting_date: chiToday(), attendee_emails: att, attendees_other: '', attendees: att.map(e => SUB.nameOf(e, list)).join(', '),
      notes: [notes, lines.length ? 'Commitments:\n' + lines.join('\n') : ''].filter(Boolean).join('\n\n') || 'Met; no changes.',
      action_ids: made.map(c => c.id), carried_ids: open.filter(c => !made.includes(c)).map(c => c.id), source: 'huddle',
      numbers: { window: w.week, hours: m ? m.hours : null, active_clients: m ? m.active_clients : null, covered_pct: m ? m.covered_pct : null,
        weekend_open: we ? we.open : null, callins: d.hub.callins, tardies: d.hub.tardies },
      created_at: new Date().toISOString(), created_by: who.name,
      history: [{ at: new Date().toISOString(), by: who.name, by_email: who.email, what: 'Logged from the ' + (S.kind === 'friday' ? 'Friday wrap-up' : 'Monday huddle') }] };
    try{ await persist('team_meetings', rec); }catch(e){ try{ ccToast('Not saved. Try again in a moment.'); }catch(x){} return; }
    close(); try{ ccToast('✓ ' + rec.meeting_name + ' logged'); }catch(e){}
    try{ if(typeof tmOpen === 'function') tmOpen(); }catch(e){}
  }
  function go(tab){ close(); try{ switchTab(tab); }catch(e){} }
  function lead(id){ close(); try{ if(typeof openLeadProfile === 'function') openLeadProfile(id); else if(typeof openLeadModal === 'function') openLeadModal(id); else switchTab('leadsstarts'); }catch(e){ try{ switchTab('leadsstarts'); }catch(x){} } }

  window.MH = { open, close, refresh: async () => { if(!S.kind) return; S.data = null; shell(head() + '<div class="field-note" style="padding:20px 0;">Refreshing…</div>'); await load(); render(); },
    addCommit, done, log, go, lead, kindChange,
    T: { windows, judge, mondayOf, add, MEASURES, isCommit, clock, ymd, gaps, bucket, growth, wins } };
})();
