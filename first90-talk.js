/* =====================================================================================================================
   FIRST 90, PHASE 2: conversations, commitments, check-in milestones, paused and withdrew (window.F90T)
   Samantha 2026-12-05 ("start phase 2"), her rules for this part:
     · suggested questions change with each caregiver: their clients, past conversations, hours wanted, open concerns
     · "Our Commitments": when a caregiver asks for something and we agree, it is a My Work card (owner, due date), never a
       second task list; done on My Work = resolved here
     · automated check-ins: a happy answer is recorded and counts, with no work made; a concern is followed up by the check-in
       program's own card; an unsuccessful contact never counts as a check-in
     · coordinators can change desired hours and record whether the caregiver is happy with the schedule
     · paused and withdrew are handled; PRN never gets hours expectations
     · First 90 manages the relationship, My Work manages actions, AxisCare manages scheduling
   WHERE IT IS SAVED, all existing places, no new database keys:
     · conversations, paused / withdrew: the caregiver's own Hub record of extras (app_data caregiver_overlay, the same item
       that holds skills), fields f90_talks and f90_status. The item is read fresh before each save.
     · commitments: My Work cards (app_data ops_items, kind 'request'), made the same way "Add something" makes them, with
       f90_ax and f90_talk so the journey can find them
     · desired hours: caregiver_availability (the record Hours watch and the Directory read), with hours_source 'office'
     · a reply the check-in program says needs a call is marked Called through the program itself (CHK.mark)
   Owner-only feedback is never read here.
   ===================================================================================================================== */
(function (root) {
  'use strict';
  const DAY = 864e5;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const chiYmd = (ms) => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
  const ymdMs = (ymd) => Date.parse(String(ymd).slice(0, 10) + 'T12:00:00');
  const addDays = (ymd, n) => chiYmd(ymdMs(ymd) + n * DAY);
  const daysBetween = (a, b) => Math.round((ymdMs(b) - ymdMs(a)) / DAY);
  const nice = (ymd) => ymd ? new Date(ymdMs(ymd)).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
  const firstName = (s) => String(s || '').trim().split(/\s+/)[0] || '';

  /* ── the check-in milestones ── */
  const KINDS = { waiting: 'Waiting check-in', first_shift: 'After the first shift', week_1: 'Week 1', day_30: 'Day 30', day_60: 'Day 60', day_90: 'Day 90',
    lost_client: 'Between clients', prn: 'PRN check-in', welcome_back: 'Welcome back', other: 'Other conversation' };
  const MILESTONES = [['first_shift', 1], ['week_1', 7], ['day_30', 30], ['day_60', 60], ['day_90', 90]];
  /* a milestone is done by a real conversation (reached) or an answered check-in form of the same kind; the first-shift
     text answered counts for first_shift. A call nobody answered or a form nobody answered never counts. */
  function milestones(p, today) {
    if (!p.first) return [];
    const talks = p.talks || [];
    const out = [];
    MILESTONES.forEach(([k, d], i) => {
      const due = addDays(p.first.date, d);
      const next = MILESTONES[i + 1] ? addDays(p.first.date, MILESTONES[i + 1][1]) : addDays(due, 14);
      const talk = talks.find((t) => t.kind === k && t.reached);
      const form = (p.links || []).find((l) => l.kind === k && l.answered_at);
      const text = k === 'first_shift' && p.cp ? p.cp.checkins.find((c) => c.kind === 'first_shift' && c.reply) : null;
      const tries = talks.filter((t) => t.kind === k && !t.reached).length + (p.links || []).filter((l) => l.kind === k && l.state === 'no_response').length;
      const how = talk ? { by: 'talk', at: talk.at, what: talk } : form ? { by: 'form', at: form.answered_at, what: form } : text ? { by: 'text', at: text.reply.at, what: text } : null;
      const state = how ? 'done' : due > today ? 'upcoming' : today < next ? 'due' : 'missed';
      out.push({ kind: k, label: KINDS[k], due, state, how, tries });
    });
    return out;
  }
  /* while waiting for a first client: a real conversation every 7 days */
  function waitingDue(p, today) {
    if (p.stage !== 'wait' || p.waited < 7) return false;
    const last = (p.talks || []).filter((t) => t.reached).map((t) => String(t.at).slice(0, 10)).sort().pop();
    return !last || daysBetween(last, today) >= 7;
  }
  /* what kind of conversation fits right now */
  function suggestKind(p, today) {
    if (p.status && p.status.state === 'paused') return 'welcome_back';
    if (p.stage === 'wait') return 'waiting';
    if (p.why && p.why.some((w) => w[0] === 'lost')) return 'lost_client';
    const due = milestones(p, today).find((m) => m.state === 'due');
    if (due) return due.kind;
    if (p.prn) return 'prn';
    return 'other';
  }

  /* ── conversation starters built from what we know about them ── */
  function questions(p, kind, today, commits) {
    const out = [], c1 = p.clients[0] || 'your client', cs = p.clients.length ? p.clients.slice(0, 2).join(' and ') : 'your clients';
    const add = (q, why, src) => { if (out.length < 6) out.push({ q, why, src }); };
    /* specific to them first */
    for (const k of (commits || []).filter((x) => x.status !== 'done').slice(0, 2))
      add('Last time you asked for "' + String(k.title).replace(/[.!?]+$/, '') + '". Has that been taken care of?', 'Open commitment, ' + (k.owner_name || 'no owner') + ', due ' + nice(k.due), 'My Work');
    const seen = {}, firstOf = {};
    for (const v of p.done || []) if (!seen[v.client]) { seen[v.client] = 1; firstOf[v.client] = v.date; }
    const newer = Object.keys(firstOf).filter((cl) => p.first && cl !== p.first.client && daysBetween(firstOf[cl], today) <= 14);
    for (const cl of newer.slice(0, 1)) add('How are the first visits with ' + cl + ' going? Does it feel like a good fit?', 'New client since ' + nice(firstOf[cl]), 'AxisCare');
    if (!p.prn && p.want && p.first && p.sched7 < p.want) add('You\'re at ' + p.sched7 + ' of the ' + p.want + ' hours you wanted this week. Is that close enough, or are you still looking for more?', 'Wants ' + p.want + ' h, ' + p.sched7 + ' h on the schedule', 'Hub + AxisCare');
    const lastTalk = (p.talks || []).filter((t) => t.reached && t.note).sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
    const said = (t, n) => { const x = String(t || '').trim(); return x.length > n ? x.slice(0, n).replace(/\s+\S*$/, '') + '…' : x.replace(/[.!?]+$/, ''); };
    if (lastTalk) add('Last time (' + nice(String(lastTalk.at).slice(0, 10)) + ') you said: "' + said(lastTalk.note, 90) + '". How is that now?', 'Your last conversation', 'Coordinator');
    const formNote = (p.links || []).filter((l) => l.answered_at && (l.note || l.state === 'needs' || l.state === 'called')).sort((a, b) => String(b.answered_at).localeCompare(String(a.answered_at)))[0];
    if (formNote) add(formNote.note ? 'On the ' + formNote.label + ' form you wrote "' + said(formNote.note, 80) + '". Can you tell me more?' : 'On the ' + formNote.label + ' form you said things could be better. What\'s going on?', formNote.label + ' form answered ' + nice(String(formNote.answered_at).slice(0, 10)), 'Check-in program');
    /* then the ones for this moment */
    const base = {
      waiting: [['Are you still looking for hours with us?', 'Waiting ' + p.waited + ' days for a first client'], ['Has your availability changed? Any areas or kinds of care you\'d add?', p.av && p.av.updated_at ? 'Availability saved ' + nice(String(p.av.updated_at).slice(0, 10)) : 'Availability never saved']],
      first_shift: [['How did your first visit with ' + c1 + ' go?', 'First shift ' + nice(p.first && p.first.date)], ['Did you feel ready for it? Anything that surprised you?', 'After the first shift']],
      week_1: [['How is the routine with ' + cs + ' settling in?', 'One week in'], ['Do you have everything you need at the home?', 'One week in']],
      day_30: [['How are things going with ' + cs + '?', 'Day 30'], ['Are your hours working for you right now?', 'Day 30']],
      day_60: [['Is this what you expected when you started with us?', 'Day 60'], ['Is anything getting in the way?', 'Day 60']],
      day_90: [['You made it to 90 days! What has been the best part?', 'Day 90'], ['What should we do better for the next new caregiver?', 'Day 90']],
      lost_client: [['I\'m sorry about ' + c1 + '. How are you doing?', 'No shifts in the next 14 days'], ['What would you like in your next client?', 'Between clients']],
      prn: [['How did the fill-in shifts go?', 'PRN'], ['Want more fill-in shifts, or is this about right?', 'PRN, no hours goal']],
      welcome_back: [['Welcome back! How are you feeling?', 'Back from a pause'], ['Has your availability changed since you stepped away?', 'Back from a pause']],
      other: [['How are things going?', ''], ['Anything you need from us?', '']],
    }[kind] || [];
    for (const [q, why] of base) add(q, why, kind === 'waiting' || kind === 'welcome_back' ? 'Hub' : 'First 90');
    if (out.length < 6) add('Anything you need from us?', '', '');
    return out;
  }

  /* ── commitments: My Work cards made from a First 90 conversation ── */
  function commitsFor(ax, items) {
    return (items || []).filter((it) => it && String(it.f90_ax || '') === String(ax))
      .map((it) => ({ id: it.id, title: it.title, owner_name: it.owner_name || it.owner || '', due: String(it.due || '').slice(0, 10), status: it.status === 'done' || it.status === 'resolved' ? 'done' : 'open',
        closed: String(it.closed_at || it.done_at || '').slice(0, 10), created: String(it.created_at || '').slice(0, 10) }))
      .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || a.due.localeCompare(b.due));
  }
  function commitState(k, today) {
    if (k.status === 'done') return !k.due || !k.closed || k.closed <= k.due ? ['ok', 'Done ' + nice(k.closed)] : ['ok', 'Done ' + nice(k.closed) + ', ' + daysBetween(k.due, k.closed) + ' days late'];
    if (k.due && k.due < today) return ['late', daysBetween(k.due, today) + (daysBetween(k.due, today) === 1 ? ' day late' : ' days late')];
    return ['open', 'Open'];
  }

  /* ── status: paused / withdrew (kept with the caregiver's extras) ── */
  function statusNow(st, today) {
    if (!st || !st.state || st.state === 'active') return null;
    if (st.state === 'paused' && st.until && st.until < today) return null;   // back on their own once the date passes
    return st;
  }
  const PAUSE_WHY = ['Health or surgery', 'Family need', 'School or other job', 'Travel', 'Other'];
  const WITHDREW_WHY = ['Took another job', 'Not enough hours', 'Changed their mind', 'Could not reach them', 'Moved away', 'Other'];

  /* ── the form ── */
  const F = { open: null, msg: '', saving: false };
  function staffOpts(sel) { return typeof opsStaffOptions === 'function' ? opsStaffOptions(sel || '') : '<option value="">Unassigned</option>'; }
  function me() { try { return (typeof ME !== 'undefined' && ME) ? String(ME.email || '').toLowerCase() : ''; } catch (e) { return ''; } }
  function formHtml(p, today, commits) {
    const f = F.open; if (!f || f.ax !== p.ax) return '';
    if (f.mode === 'status') return statusFormHtml(p, today);
    const kind = f.kind || suggestKind(p, today), qs = questions(p, kind, today, commits);
    const chip = (name, val, label) => '<label class="f90-chip"><input type="radio" name="' + name + '" value="' + val + '"' + (f[name] === val ? ' checked' : '') + ' onchange="F90T.set(\'' + name + '\',this.value)"> ' + esc(label) + '</label>';
    const rows = (f.commits || []).map((k, i) => '<div class="f90-crow"><input placeholder="What they asked for" value="' + esc(k.what || '') + '" oninput="F90T.commit(' + i + ',\'what\',this.value)">'
      + '<select onchange="F90T.commit(' + i + ',\'owner\',this.value)">' + staffOpts(k.owner) + '</select>'
      + '<input type="date" value="' + esc(k.due || '') + '" onchange="F90T.commit(' + i + ',\'due\',this.value)">'
      + '<button class="fb" onclick="F90T.dropCommit(' + i + ')" aria-label="Remove">✕</button></div>').join('');
    return '<div class="f90-box f90-form" id="f90Form"><div style="display:flex;align-items:center;gap:10px"><b style="color:var(--navy)">Check-in with ' + esc(firstName(p.name)) + '</b><span style="flex:1"></span>'
      + '<select onchange="F90T.set(\'kind\',this.value)">' + Object.keys(KINDS).map((k) => '<option value="' + k + '"' + (k === kind ? ' selected' : '') + '>' + esc(KINDS[k]) + '</option>').join('') + '</select></div>'
      + '<div class="f90-lab">Ideas to talk about. Use your own words.</div>'
      + qs.map((x) => '<div class="f90-q"><div>"' + esc(x.q) + '"</div>' + (x.why ? '<small>Why: ' + esc(x.why) + (x.src ? ' <span class="f90-src">' + esc(x.src) + '</span>' : '') + '</small>' : '') + '</div>').join('')
      + '<div class="f90-lab">Did you reach them?</div><div class="f90-chips">' + chip('reached', 'yes', 'Talked with them') + chip('reached', 'no', 'No answer') + chip('reached', 'msg', 'Left a message') + '</div>'
      + (f.reached === 'yes' ? '<div class="f90-lab">How is it going?</div><div class="f90-chips">' + chip('mood', 'great', 'Going great') + chip('mood', 'concerns', 'A few concerns') + chip('mood', 'help', 'Needs help') + '</div>'
        + (p.prn ? '' : '<div class="f90-lab">Happy with their schedule?</div><div class="f90-chips">' + chip('sched', 'yes', 'Yes') + chip('sched', 'more', 'Wants more hours') + chip('sched', 'fewer', 'Wants fewer') + chip('sched', 'days', 'Wants different days') + '</div>'
          + '<div class="f90-lab">Hours they want each week</div><input type="number" min="1" max="80" step="1" style="width:90px" value="' + esc(f.hours != null ? f.hours : (p.want || '')) + '" oninput="F90T.set(\'hours\',this.value)">')
        + (p.stage === 'wait' ? '<label class="f90-chip" style="margin-top:8px"><input type="checkbox"' + (f.availOk ? ' checked' : '') + ' onchange="F90T.set(\'availOk\',this.checked)"> Availability is still the same</label>' : '')
        : f.reached ? '<div class="field-note" style="margin-top:6px">Saved as an attempt. It does not count as a check-in, and the check-in stays due.</div>' : '')
      + '<div class="f90-lab">What they said</div><textarea rows="3" style="width:100%;box-sizing:border-box" oninput="F90T.set(\'note\',this.value)">' + esc(f.note || '') + '</textarea>'
      + (f.reached === 'yes' ? '<div class="f90-lab">Our commitments: anything we agreed to do for them goes on My Work</div>' + rows + '<button class="fb" onclick="F90T.addCommit()">+ Add a commitment</button>' : '')
      + (F.msg ? '<div class="f90-err" role="alert">' + esc(F.msg) + '</div>' : '')
      + '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="fb" onclick="F90T.close()">Cancel</button><button class="f90-save" onclick="F90T.save()"' + (F.saving ? ' disabled' : '') + '>' + (F.saving ? 'Saving…' : 'Save check-in') + '</button></div></div>';
  }
  function statusFormHtml(p, today) {
    const f = F.open, chip = (val, label) => '<label class="f90-chip"><input type="radio" name="st" value="' + val + '"' + (f.state === val ? ' checked' : '') + ' onchange="F90T.set(\'state\',this.value)"> ' + esc(label) + '</label>';
    const whys = f.state === 'paused' ? PAUSE_WHY : f.state === 'withdrew' ? WITHDREW_WHY : [];
    return '<div class="f90-box f90-form" id="f90Form"><b style="color:var(--navy)">Where ' + esc(firstName(p.name)) + ' stands</b>'
      + '<div class="f90-chips" style="margin-top:8px">' + chip('active', p.stage === 'wait' ? 'Keep waiting for a client' : 'Active') + chip('paused', 'Paused for now') + chip('withdrew', p.first ? 'Left us' : 'Withdrew before working') + '</div>'
      + (f.state === 'paused' ? '<div class="f90-lab">Back on</div><input type="date" min="' + esc(addDays(today, 1)) + '" value="' + esc(f.until || '') + '" onchange="F90T.set(\'until\',this.value)">' : '')
      + (whys.length ? '<div class="f90-lab">Why</div><select onchange="F90T.set(\'reason\',this.value)"><option value="">Pick one</option>' + whys.map((w) => '<option' + (f.reason === w ? ' selected' : '') + '>' + esc(w) + '</option>').join('') + '</select>' : '')
      + (f.state === 'withdrew' && p.first ? '<div class="field-note" style="margin-top:6px">Someone who worked and is leaving should also get the AxisCare Separation form, which runs offboarding.</div>' : '')
      + '<div class="f90-lab">Note</div><textarea rows="2" style="width:100%;box-sizing:border-box" oninput="F90T.set(\'note\',this.value)">' + esc(f.note || '') + '</textarea>'
      + (F.msg ? '<div class="f90-err" role="alert">' + esc(F.msg) + '</div>' : '')
      + '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="fb" onclick="F90T.close()">Cancel</button><button class="f90-save" onclick="F90T.saveStatus()"' + (F.saving ? ' disabled' : '') + '>' + (F.saving ? 'Saving…' : 'Save') + '</button></div></div>';
  }
  /* what is wrong with the form, or '' */
  function check(f, today) {
    if (!['yes', 'no', 'msg'].includes(f.reached)) return 'Pick whether you reached them.';
    if (f.reached !== 'yes') return '';
    if (!f.mood) return 'Pick how it is going.';
    if (f.hours != null && f.hours !== '' && !(Number(f.hours) >= 1 && Number(f.hours) <= 80)) return 'Hours they want must be between 1 and 80.';
    for (const k of f.commits || []) {
      if (!String(k.what || '').trim() && !k.owner && !k.due) continue;
      if (String(k.what || '').trim().length < 4) return 'Say what we agreed to do for each commitment.';
      if (!k.owner) return 'Pick who owns each commitment.';
      if (!/^\d{4}-\d\d-\d\d$/.test(String(k.due || '')) || k.due < today) return 'Give each commitment a due date, today or later.';
    }
    return '';
  }
  function checkStatus(f, today) {
    if (!['active', 'paused', 'withdrew'].includes(f.state)) return 'Pick where they stand.';
    if (f.state === 'paused' && !(/^\d{4}-\d\d-\d\d$/.test(String(f.until || '')) && f.until > today)) return 'Pick the date they are back, after today.';
    if ((f.state === 'paused' || f.state === 'withdrew') && !f.reason) return 'Pick why.';
    return '';
  }

  /* ── saving ── */
  const H = { redraw: () => {}, person: () => null };
  async function freshOverlay(ax) {
    const { data, error } = await sb.from('app_data').select('data').eq('key', 'caregiver_overlay').maybeSingle();
    if (error) throw new Error('could not read the caregiver record (' + error.message + '), so nothing was saved');
    const list = (data && Array.isArray(data.data)) ? data.data : [];
    const cur = list.find((o) => o && String(o.axiscare_id || '') === String(ax));
    return cur ? JSON.parse(JSON.stringify(cur)) : { id: 'cgov_' + ax, axiscare_id: String(ax) };
  }
  async function saveOverlay(ax, mutate) {
    const ov = await freshOverlay(ax);
    mutate(ov);
    ov.updated_at = new Date().toISOString(); ov.updated_by = (typeof ME !== 'undefined' && ME && (ME.name || ME.email)) || '';
    const before = String(root.document && document.getElementById('syncPill') ? document.getElementById('syncPill').textContent : '');
    await persist('caregiver_overlay', ov);
    const pill = root.document && document.getElementById('syncPill');
    if (pill && /Not saved/.test(pill.textContent) && !/Not saved/.test(before)) throw new Error('the caregiver record was not saved');
    const L = DATA.caregiver_overlay = DATA.caregiver_overlay || [], i = L.findIndex((o) => String(o.axiscare_id || '') === String(ax));
    if (i >= 0) L[i] = ov; else L.push(ov);
    return ov;
  }
  async function save() {
    const f = F.open, p = H.person(f.ax), today = chiYmd(Date.now());
    if (!p || F.saving) return;
    const bad = check(f, today); if (bad) { F.msg = bad; H.redraw(); return; }
    F.saving = true; F.msg = ''; H.redraw();
    try {
      const now = new Date().toISOString(), kind = f.kind || suggestKind(p, today), reached = f.reached === 'yes';
      const talkId = 'f90t_' + Date.now().toString(36);
      /* 1. commitments become My Work cards */
      const made = [];
      if (reached) for (const k of (f.commits || []).filter((x) => String(x.what || '').trim())) {
        const s = (typeof OPS_PEOPLE !== 'undefined' ? OPS_PEOPLE : []).find((x) => String(x.primary_email || '').toLowerCase() === String(k.owner).toLowerCase());
        const it = { id: 'ops_' + Date.now().toString(36) + made.length, kind: 'request', title: String(k.what).trim().slice(0, 140),
          detail: 'Promised to ' + p.name + ' during the ' + KINDS[kind] + ' conversation on ' + nice(today) + '. When it is done, check it off here; First 90 shows it as kept.',
          about: p.name, urgency: 'normal', status: 'open', created_at: now, due: opsDueFromChoice('pick', k.due, 'request', 'normal', now),
          owner: String(k.owner).toLowerCase(), owner_name: s ? (s.full_name || s.primary_email) : (typeof opsOwnerName === 'function' ? opsOwnerName(k.owner) || '' : ''),
          created_by: (typeof ME !== 'undefined' && ME && (ME.name || ME.email)) || '', opened_by: 'person', f90_ax: String(p.ax), f90_talk: talkId };
        DATA.ops_items = DATA.ops_items || []; DATA.ops_items.push(it);
        if (typeof opEvent === 'function') opEvent('item_created', { item: it, summary: p.name + ': commitment from First 90, for ' + (it.owner_name || it.owner) });
        await persist('ops_items', it);
        made.push(it.id);
      }
      /* 2. the conversation, kept with the caregiver */
      const hours = reached && !p.prn && f.hours !== '' && f.hours != null && Number(f.hours) !== Number(p.want) ? Math.round(Number(f.hours)) : null;
      const talk = { id: talkId, at: now, by: me(), by_name: (typeof ME !== 'undefined' && ME && ME.name) || me(), kind, reached, attempt: reached ? '' : f.reached,
        mood: reached ? f.mood : '', sched: reached ? (f.sched || '') : '', hours, avail_ok: reached && !!f.availOk, note: String(f.note || '').trim().slice(0, 1000), commits: made };
      await saveOverlay(p.ax, (ov) => { ov.f90_talks = (Array.isArray(ov.f90_talks) ? ov.f90_talks : []).concat([talk]).slice(-60); });
      /* 3. hours they want, into the record the rest of the Hub reads */
      if (hours != null) {
        const av = (DATA.caregiver_availability || []).find((a) => String(a.axiscare_id || '') === String(p.ax));
        if (av) { av.target_hours = hours; av.hours_source = 'office'; av.hours_by = me(); av.hours_at = now; await persist('caregiver_availability', av); }
      }
      /* 4. a reply the check-in program flagged for a call: this was the call */
      if (reached && root.CHK && p.cp) for (const c of p.cp.checkins) if (CHK.stateOf(c) === 'concern') await CHK.mark(c.id, 'called');
      if (typeof opEvent === 'function') opEvent('caregiver_checkin', { item_id: 'cgov_' + p.ax, area: 'first90', summary: p.name + ': ' + KINDS[kind] + (reached ? ' conversation saved' : ' attempt, no answer') + (made.length ? ', ' + made.length + ' commitment' + (made.length > 1 ? 's' : '') + ' on My Work' : '') });
      F.open = null; F.saving = false;
      if (typeof ccToast === 'function') ccToast(reached ? 'Check-in saved' + (made.length ? '. Commitments are on My Work.' : '.') : 'Attempt saved. The check-in is still due.');
      if (typeof myWorkRefresh === 'function') try { myWorkRefresh(); } catch (e) {}
    } catch (e) { F.saving = false; F.msg = 'Not saved: ' + ((e && e.message) || e); }
    H.redraw();
  }
  async function saveStatus() {
    const f = F.open, p = H.person(f.ax), today = chiYmd(Date.now());
    if (!p || F.saving) return;
    const bad = checkStatus(f, today); if (bad) { F.msg = bad; H.redraw(); return; }
    F.saving = true; F.msg = ''; H.redraw();
    try {
      const st = { state: f.state, until: f.state === 'paused' ? f.until : '', reason: f.state === 'active' ? '' : f.reason, note: String(f.note || '').trim().slice(0, 500), at: new Date().toISOString(), by: me() };
      await saveOverlay(p.ax, (ov) => { ov.f90_status_history = (Array.isArray(ov.f90_status_history) ? ov.f90_status_history : []).concat(ov.f90_status ? [ov.f90_status] : []).slice(-20); ov.f90_status = st; });
      if (typeof opEvent === 'function') opEvent('caregiver_checkin', { item_id: 'cgov_' + p.ax, area: 'first90', summary: p.name + ': ' + (f.state === 'paused' ? 'paused until ' + nice(f.until) : f.state === 'withdrew' ? 'withdrew (' + f.reason + ')' : 'active in First 90') });
      F.open = null; F.saving = false;
      if (typeof ccToast === 'function') ccToast('Saved.');
    } catch (e) { F.saving = false; F.msg = 'Not saved: ' + ((e && e.message) || e); }
    H.redraw();
  }

  function talk(ax, kind) { F.open = { ax, mode: 'talk', kind: kind || '', reached: '', mood: '', sched: '', hours: null, note: '', availOk: false, commits: [] }; F.msg = ''; H.redraw(true); }
  function status(ax) { const p = H.person(ax); const st = p && p.status; F.open = { ax, mode: 'status', state: st ? st.state : 'active', until: st ? st.until : '', reason: st ? st.reason : '', note: '' }; F.msg = ''; H.redraw(true); }
  function set(k, v) { if (!F.open) return; F.open[k] = v; F.msg = ''; if (['reached', 'kind', 'state'].includes(k)) H.redraw(); }
  function addCommit() { if (!F.open) return; F.open.commits = (F.open.commits || []).concat([{ what: '', owner: me(), due: addDays(chiYmd(Date.now()), 7) }]); H.redraw(); }
  function commit(i, k, v) { if (F.open && F.open.commits[i]) F.open.commits[i][k] = v; F.msg = ''; }
  function dropCommit(i) { if (F.open) { F.open.commits.splice(i, 1); H.redraw(); } }
  function close() { F.open = null; F.msg = ''; H.redraw(); }
  function hook(redraw, person) { H.redraw = redraw; H.person = person; }

  const api = { saveOverlay, KINDS, milestones, waitingDue, suggestKind, questions, commitsFor, commitState, statusNow, check, checkStatus, formHtml,
    talk, status, set, addCommit, commit, dropCommit, close, save, saveStatus, hook, F };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.F90T = api;
})(typeof window !== 'undefined' ? window : globalThis);
