/* =====================================================================================================================
   TEAM SCORECARD AND ONE-ON-ONES, in Team Meetings (2026-12-03). Samantha approved the mockup ("Yes, build it"),
   Reports & Insights Phase 3.

   TEAM SCORECARD: the same numbers every month, for the whole team, no dollars and no names; shown at the first Monday
   huddle of the month. Two full months and this month so far. AxisCare numbers through huddle-week (read only, one call
   per Mon to Sun week); the rest from what this Hub holds. Goals: "first try within 5 minutes" 100% (her lead standard);
   every other goal stays blank until she sets it after three months of our own numbers. Unreadable = "not known yet".

   ONE-ON-ONES: one private page per coordinator per month. An owner (ccCan('manage_settings')) can open anyone's page; a
   coordinator sees only her own. Never ranked, never side by side. Private at the server where it matters: graded calls
   (call_grades) and the notes (one_on_one_notes, Desktop step 1655) each let a coordinator read only her own rows.
   NOTHING here texts or emails anyone.
   ===================================================================================================================== */
(function(){
  'use strict';
  const FN = 'https://zngsgedlsxinbygwmxwn.supabase.co/functions/v1/huddle-week';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const UNK = 'not known yet';
  const chiToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
  const add = (d, n) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const dow = d => new Date(d + 'T12:00:00Z').getUTCDay();
  const ym = d => String(d || '').slice(0, 7);
  const ymd = d => { const s = String(d || '').trim(); if(!s) return ''; if(/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const t = Date.parse(s.replace(/^[A-Za-z]+,\s*/, '').replace(/\s+at\s+/i, ' ')); return isNaN(t) ? '' : new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); };
  const monthName = m => new Date(m + '-15T12:00:00Z').toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
  const lastMonths = (n, today) => { const out = []; let d = (today || chiToday()).slice(0, 7) + '-15'; for(let i = 0; i < n; i++){ out.unshift(d.slice(0, 7)); d = add(d.slice(0, 7) + '-01', -1).slice(0, 7) + '-15'; } return out; };
  /** the Mon to Sun weeks that END (Sunday) in month m, each in exactly one month, started on or before today; the
      week still going is cut at today. So the week of Nov 30 to Dec 6 is December's. */
  function weeksOf(m, today){
    const t = today || chiToday(); let sun = m + '-01'; while(dow(sun) !== 0) sun = add(sun, 1);
    const out = []; for(; ym(sun) === m && add(sun, -6) <= t; sun = add(sun, 7)) out.push([add(sun, -6), sun < t ? sun : t]);
    return out;
  }
  const first = s => String(s || '').trim().split(/\s+/)[0].toLowerCase();
  const leadsAll = () => (typeof leadsCounted === 'function' ? leadsCounted() : ((typeof DATA !== 'undefined' && DATA.leads) || [])).filter(l => l && !l.archived);
  const within5 = l => l.first_human_attempt_at && (Date.parse(l.first_human_attempt_at) - Date.parse(l.created_at)) / 6e4 <= 5;
  const isOwner = () => { try{ return typeof ccCan === 'function' && ccCan('manage_settings'); }catch(e){ return false; } };
  const me = () => { try{ const a = ccActor(); return { email: String(a.email || '').toLowerCase(), name: a.name || a.email || '' }; }catch(e){ return { email: '', name: '' }; } };
  const team = () => { try{ return (roleEveryone() || []).filter(s => s && s.email && s.shift !== 'evening' && s.shift !== 'manager').map(s => ({ email: String(s.email).toLowerCase(), name: s.name || s.email })); }catch(e){ return []; } };

  async function hw(from, to){
    try{
      const s = (await sb.auth.getSession()).data.session; if(!s) return null;
      const r = await fetch(FN, { method: 'POST', headers: { Authorization: 'Bearer ' + s.access_token, 'Content-Type': 'application/json' }, body: JSON.stringify({ from, to }) });
      const j = await r.json().catch(() => ({})); return r.ok && j.ok ? j.week : null;
    }catch(e){ return null; }
  }

  /* ---------------------------------------------- the scorecard numbers (pure: the test calls it) ---------------------------------------------- */
  function monthRow(m, weeks, ctx){
    const ok = weeks.filter(Boolean), all = weeks.length && ok.length === weeks.length;
    const hours = ok.reduce((s, w) => s + w.hours, 0), live = ok.reduce((s, w) => s + (w.live_in_hours || 0), 0);
    const visits = ok.reduce((s, w) => s + w.visits, 0), cov = ok.reduce((s, w) => s + w.covered, 0);
    const excess = ok.reduce((s, w) => s + w.over_40.reduce((a, c) => a + Math.max(0, c.hours - 40), 0), 0);
    const L = ctx.leads, newL = L.filter(l => ym(ymd(l.created_at)) === m);
    const callins = ctx.events.filter(e => e.type === 'callin' && ym(e.shift_date) === m).length;
    const names = new Set(ctx.namesAfter ? ctx.namesAfter(m) : []);
    const hires = ctx.hires.filter(h => ym(h.hired_at) === m);
    return {
      month: m,
      hours: all ? Math.round(hours / ok.length) : null,
      covered: all && visits ? Math.round(cov / visits * 1000) / 10 : null,
      ot_share: all && hours - live > 0 ? Math.round(excess / (hours - live) * 1000) / 10 : null,
      first5: newL.length ? Math.round(newL.filter(within5).length / newL.length * 100) : null, first5_n: newL.length,
      started: L.filter(l => ym(ymd(l.converted_at)) === m).length,
      checkins: ctx.checkinsKept ? ctx.checkins.filter(c => ym(c.checkin_date || c.at) === m).length : null,
      hires_worked: hires.length ? hires.filter(h => names.has((String(h.first_name || '') + ' ' + String(h.last_name || '')).toLowerCase().replace(/\s+/g, ' ').trim())).length : 0, hires: hires.length,
      callins_wk: weeks.length ? Math.round(callins / weeks.length * 10) / 10 : null,
    };
  }

  /* ---------------------------------------------- shared view ---------------------------------------------- */
  function style(){
    if(document.getElementById('tmoStyle')) return;
    const st = document.createElement('style'); st.id = 'tmoStyle';
    st.textContent = '#tmoView{position:fixed;inset:0;z-index:9000;background:var(--bg,#F6F9FD);overflow:auto;padding:18px}#tmoView .in{max-width:980px;margin:0 auto;background:#fff;border:1px solid var(--border,#E2E8F0);border-radius:12px;padding:18px 22px}'
      + '#tmoView .hd{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center;border-bottom:1px solid var(--border,#E2E8F0);padding-bottom:10px;margin-bottom:10px}#tmoView h2{margin:0;font-size:22px;color:var(--navy,#0E3860)}'
      + '#tmoView .w{font-size:12.5px;color:var(--text-muted,#6B7280)}#tmoView .sec{font-size:13px;font-weight:800;color:var(--navy,#0E3860);margin:16px 0 8px}'
      + '#tmoView table{width:100%;border-collapse:collapse;font-size:14px}#tmoView td,#tmoView th{padding:7px 6px;border-bottom:1px solid var(--border,#E2E8F0);text-align:right}#tmoView td:first-child,#tmoView th:first-child{text-align:left}#tmoView th{font-size:12.5px;color:var(--text-muted,#6B7280)}'
      + '#tmoView .tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}#tmoView .tile{background:var(--bg,#F6F9FD);border-radius:8px;padding:10px 12px}#tmoView .l{font-size:12.5px;color:var(--text-muted,#6B7280)}#tmoView .n{font-size:24px;font-weight:700;color:var(--navy,#0E3860)}'
      + '#tmoView .row{display:flex;gap:10px;align-items:center;border:1px solid var(--border,#E2E8F0);border-radius:8px;padding:8px 10px;margin-bottom:6px;font-size:14px;flex-wrap:wrap}#tmoView .g{flex:1;min-width:200px}'
      + '#tmoView .pill{font-size:12px;padding:2px 9px;border-radius:999px;white-space:nowrap;font-weight:700}#tmoView .ok{background:#DCFCE7;color:#166534}#tmoView .warn{background:#FEF3C7;color:#92400E}#tmoView .nt{background:#EEF2F7;color:#334155}'
      + '#tmoView .scroll{overflow-x:auto}';
    document.head.appendChild(st);
  }
  function shell(title, sub, inner){
    style();
    let el = document.getElementById('tmoView'); if(!el){ el = document.createElement('div'); el.id = 'tmoView'; document.body.appendChild(el); }
    el.innerHTML = '<div class="in"><div class="hd"><div><h2>' + esc(title) + '</h2><div class="w">' + esc(sub) + '</div></div><button class="secondary" onclick="TMO.close()">Close</button></div>' + inner + '</div>';
    return el;
  }
  function close(){ const el = document.getElementById('tmoView'); if(el) el.remove(); }

  async function hiresRecent(fromMonth){
    try{ const { data, error } = await sb.from('job_applicants').select('hired_at,first_name,last_name').gte('hired_at', fromMonth + '-01T00:00:00'); if(error) throw error; return data || []; }catch(e){ return null; }
  }

  /* ---------------------------------------------- the scorecard ---------------------------------------------- */
  async function scorecard(){
    shell('Team scorecard', 'The whole team, the same numbers every month. No dollars, no names.', '<div class="w" style="padding:16px 0;">Gathering three months from AxisCare and the Hub…</div>');
    const months = lastMonths(3), t = chiToday();
    /* only FINISHED weeks (their Sunday is before today): a week still going would look like a drop (12-03 live check) */
    const weeks = months.map(m => weeksOf(m, t).filter(w => dow(w[1]) === 0 && w[1] < t));
    const flat = weeks.flat(), got = await Promise.all(flat.map(([a, b]) => hw(a, b)));
    let k = 0; const byMonth = weeks.map(ws => ws.map(() => got[k++]));
    const hires = await hiresRecent(months[0]);
    const D = (typeof DATA !== 'undefined' && DATA) || {};
    const ci = D.client_checkins || [];
    const ctx = { leads: leadsAll(), events: D.attendance_events || [], checkins: ci, hires: hires || [],
      checkinsKept: ci.some(c => String(c.checkin_date || c.at || '').slice(0, 10) >= add(t, -60)),
      namesAfter: m => flat.map((w, i) => w[0] >= m + '-01' && got[i] ? got[i].by_caregiver.map(c => String(c.name).toLowerCase().replace(/\s+/g, ' ').trim()) : []).flat() };
    const rows = months.map((m, i) => monthRow(m, byMonth[i], ctx));
    const cell = (v, unit) => v == null ? '<span class="w">' + UNK + '</span>' : esc(v) + (unit || '');
    const line = (label, f, goal) => '<tr><td>' + esc(label) + '</td>' + rows.map(r => '<td>' + f(r) + '</td>').join('') + '<td>' + (goal ? esc(goal) : '<span class="w">set after 3 months</span>') + '</td></tr>';
    const head = '<tr><th>Number</th>' + rows.map((r, i) => '<th>' + esc(monthName(r.month)) + (i === rows.length - 1 ? ' so far' : '') + '</th>').join('') + '<th>Goal</th></tr>';
    const html = '<div class="scroll"><table>' + head
      + line('Care hours a week', r => cell(r.hours))
      + line('Visits covered', r => cell(r.covered, '%'))
      + line('Overtime share of hourly care', r => cell(r.ot_share, '%'))
      + line('First try within 5 minutes', r => r.first5 == null ? cell(null) : esc(r.first5) + '% <span class="w">(' + r.first5_n + ')</span>', '100%')
      + line('New families started', r => cell(r.started))
      + line('Client check-ins done', r => r.checkins == null ? '<span class="w">' + UNK + ' (kept in AxisCare now)</span>' : cell(r.checkins))
      + line('Hires who worked a visit', r => hires == null ? cell(null) : r.hires ? esc(r.hires_worked) + ' of ' + esc(r.hires) : '0')
      + line('Call-offs a week', r => cell(r.callins_wk))
      + '<tr><td>Required records complete</td><td colspan="' + rows.length + '" style="text-align:center"><span class="w">' + UNK + ' (AxisCare certifications are blank)</span></td><td>100%</td></tr>'
      + '</table></div><div class="w" style="margin-top:8px;">AxisCare numbers use finished Monday to Sunday weeks only; a month with none yet, or with a week AxisCare could not read, shows "not known yet". Goals are set by Samantha.</div>';
    shell('Team scorecard', 'The whole team, the same numbers every month. No dollars, no names.', html);
    return rows;
  }

  /* ---------------------------------------------- one-on-ones ---------------------------------------------- */
  const S = { who: null, month: null };
  async function oneOnOne(email, month){
    const owner = isOwner(), mine = me();
    const list = owner ? team() : [];
    S.who = owner ? (String(email || S.who || (list[0] && list[0].email) || '')).toLowerCase() : mine.email;
    if(!owner) S.who = mine.email;   // a coordinator only ever sees her own page
    S.month = month || S.month || chiToday().slice(0, 7);
    const person = (owner ? list.find(p => p.email === S.who) : null) || { email: S.who, name: owner ? S.who : mine.name };
    const pick = owner ? '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;"><select onchange="TMO.one(this.value)">' + list.map(p => '<option value="' + esc(p.email) + '"' + (p.email === S.who ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select>'
      + '<select onchange="TMO.one(null,this.value)">' + lastMonths(3).reverse().map(m => '<option value="' + m + '"' + (m === S.month ? ' selected' : '') + '>' + esc(new Date(m + '-15T12:00:00Z').toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })) + '</option>').join('') + '</select></div>' : '';
    const sub = (owner ? 'Owners and ' + person.name.split(' ')[0] + ' only' : 'Only you and the owners see this page') + ' · never ranked';
    shell('One-on-one · ' + person.name + ' · ' + new Date(S.month + '-15T12:00:00Z').toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' }), sub, pick + '<div class="w" style="padding:12px 0;">Gathering…</div>');
    const d = await personData(person, S.month);
    shell('One-on-one · ' + person.name + ' · ' + new Date(S.month + '-15T12:00:00Z').toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' }), sub, pick + personHtml(person, d));
  }
  async function personData(p, m){
    const fn = first(p.name), D = (typeof DATA !== 'undefined' && DATA) || {};
    const L = leadsAll(), mineL = L.filter(l => first(l.assigned_coordinator) === fn);
    const active = mineL.filter(l => l.status !== 'Converted' && l.status !== 'Lost');
    const newL = mineL.filter(l => ym(ymd(l.created_at)) === m);
    const days = d => { const x = ymd(d); return x ? Math.round((Date.parse(chiToday() + 'T12:00:00Z') - Date.parse(x + 'T12:00:00Z')) / 864e5) : null; };
    const quiet = active.filter(l => { const q = days(l.last_contacted_at); return q == null || q >= 3; });
    const now = Date.now();
    const cards = (D.ops_items || []).filter(i => i && i.status === 'open' && String(i.owner || '').toLowerCase() === p.email && i.due && Date.parse(i.due) < now && (typeof opsCanSee !== 'function' || opsCanSee(i)));
    const ci = D.client_checkins || [], kept = ci.some(c => String(c.checkin_date || c.at || '').slice(0, 10) >= add(chiToday(), -60));
    const checkins = kept ? ci.filter(c => ym(c.checkin_date || c.at) === m && first(c.coordinator || c.by) === fn).length : null;
    const commits = ((window.SUB && SUB.SU && SUB.SU.items) || []).filter(i => i && i.category === 'Meeting action' && i.measure && String(i.assigned_to_email || '').toLowerCase() === p.email && ym(i.created_at) === m);
    let grades = null, notes = null, notesErr = '';
    try{ const { data, error } = await sb.from('call_grades').select('msg_at,strength,tip,yes,partly,missed,status').eq('staff', p.email).eq('status', 'graded')
        .gte('msg_at', m + '-01T00:00:00').order('msg_at', { ascending: false }).limit(40); if(error) throw error; grades = data || []; }catch(e){ grades = null; }
    try{ const { data, error } = await sb.from('one_on_one_notes').select('body,by_name,by_email,created_at').eq('staff', p.email).eq('month', m).order('created_at'); if(error) throw error; notes = data || []; }
    catch(e){ notes = null; notesErr = /does not exist|relation|schema cache/i.test(String(e && e.message || e)) ? 'Notes open once the Desktop step for them has run.' : 'Notes could not be read just now.'; }
    return { active, newL, fast: newL.filter(within5).length, started: mineL.filter(l => ym(ymd(l.converted_at)) === m), quiet, cards, checkins,
      commits, kept: commits.filter(c => c.status === 'done').length, grades, notes, notesErr };
  }
  function personHtml(p, d){
    const name = l => l.client_name || [l.client_first_name, l.client_last_name].filter(Boolean).join(' ') || [l.first_name, l.last_name].filter(Boolean).join(' ') || 'A family';
    const tile = (l, n, s) => '<div class="tile"><div class="l">' + esc(l) + '</div><div class="n">' + (n == null ? '<span class="w">' + UNK + '</span>' : esc(n)) + '</div>' + (s ? '<div class="w">' + esc(s) + '</div>' : '') + '</div>';
    let h = '<div class="tiles">' + tile('Families she owns', d.active.length, d.newL.length + ' new this month')
      + tile('First try within 5 minutes', d.newL.length ? d.fast + ' of ' + d.newL.length : null, 'her new families this month')
      + tile('Started care', d.started.length, d.started.map(name).join(', ')) + tile('Quiet 3+ days', d.quiet.length, d.quiet.length ? 'names below' : 'none') + '</div>';
    if(d.quiet.length) h += '<div class="sec">Families to call</div>' + d.quiet.slice(0, 10).map(l => '<div class="row"><span class="pill warn">Call</span><div class="g"><b>' + esc(name(l)) + '</b><div class="w">' + esc(l.status || 'New') + '</div></div></div>').join('');
    h += '<div class="sec">From her graded calls this month</div>';
    if(d.grades == null) h += '<div class="w">' + UNK + '</div>';
    else if(!d.grades.length) h += '<div class="w">No graded calls this month yet.</div>';
    else { const g = d.grades[0], tip = g.tip && typeof g.tip === 'object' ? (g.tip.words || g.tip.why || '') : String(g.tip || '');
      h += (g.strength ? '<div class="row"><span class="pill ok">Strength</span><div class="g">' + esc(g.strength) + '</div></div>' : '')
        + (tip ? '<div class="row"><span class="pill warn">Try next</span><div class="g">' + esc(tip) + '</div></div>' : '')
        + '<div class="w">' + d.grades.length + ' graded calls this month; the strength and tip are from the newest.</div>'; }
    h += '<div class="sec">Follow-through</div><div class="row"><span class="pill nt">This month</span><div class="g">' + esc(d.cards.length + ' overdue My Work cards · ' + (d.checkins == null ? '' : d.checkins + ' check-ins done · ') + (d.commits.length ? d.kept + ' of ' + d.commits.length + ' meeting commitments kept' : 'no meeting commitments yet')) + '</div></div>';
    h += '<div class="sec">Notes from this one-on-one</div>';
    if(d.notes == null) h += '<div class="w">' + esc(d.notesErr) + '</div>';
    else h += (d.notes.map(n => '<div class="row"><div class="g">' + esc(n.body) + '<div class="w">' + esc((n.by_name || n.by_email) + ' · ' + new Date(n.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })) + '</div></div></div>').join('') || '<div class="w">No notes yet.</div>')
      + '<textarea id="tmoNote" rows="3" style="width:100%;margin-top:6px;" placeholder="Add a note (owners and ' + esc(p.name.split(' ')[0]) + ' see it)"></textarea><div style="margin-top:6px;"><button class="secondary" onclick="TMO.note()">Add note</button> <span class="w" id="tmoMsg"></span></div>';
    return h;
  }
  async function note(){
    const box = document.getElementById('tmoNote'), msg = document.getElementById('tmoMsg'); const body = String(box && box.value || '').trim();
    if(!body){ msg.textContent = 'Write the note first.'; return; }
    try{ const { error } = await sb.rpc('one_on_one_note_add', { p_staff: S.who, p_month: S.month, p_body: body, p_by_name: me().name }); if(error) throw error; await oneOnOne(S.who, S.month); }
    catch(e){ msg.textContent = 'Not saved: ' + String(e && e.message || e).slice(0, 120); }
  }

  window.TMO = { scorecard, one: (email, month) => oneOnOne(email, month), note, close, T: { monthRow, weeksOf, lastMonths, ymd } };
})();
