/* =============================================================================
   cara-jobs.js · CARA'S JOBS in the Recruiting area (Samantha, 2026-12-02: "start building for the recruit,
   onboarding, scheduling assistant - i would like that to be inside the recruit/onboarding hub area").
   One Cara with jobs (her 11-17 direction): Recruiting, Onboarding, Scheduling. Each job has its own switch
   (Off, Practice, On), its own rules and its own owner seat (who Cara asks).
   Setting: ops_settings.cara_jobs = { recruiting:{ mode, seat }, onboarding:{...}, scheduling:{...} }.
   Unset = Practice. "On" is locked in this first slice: it opens only after a 30-day replay and her yes.
   This page SENDS NOTHING. The "In practice today" lists are read from live data in this browser only;
   the drafts are shown, never texted or emailed. Only owners change a switch or a seat.
   ============================================================================= */
(function () {
  'use strict';
  const E = (s) => (typeof esc === 'function' ? esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const settings = () => (typeof DATA !== 'undefined' && DATA.ops_settings) || {};
  const owner = () => { try { return typeof ccCan === 'function' && ccCan('manage_settings'); } catch (e) { return false; } };
  const DAY = 864e5;
  const MODES = ['off', 'practice', 'on'];
  const MODE_LOOK = { off: ['Off', 'var(--text-muted)', 'var(--slate-bg)'], practice: ['Practice', '#8A4E0C', '#FFF4E3'], on: ['On', '#fff', '#1E8449'] };

  /* ---- the three jobs: what Cara does, what she always asks about, what she never does ---- */
  const JOBS = [
    { key: 'recruiting', name: 'Recruiting', icon: 'i-search',
      what: 'Picks up where the automatic applicant texts stop, so nobody who applied is left waiting on us.',
      alone: ['Notice a new applicant nobody has opened in a day', 'Notice a qualified applicant whose reminders ran out with no interview booked', 'Notice a no-show with no new time', 'Write a short, friendly text for each (you read it first)'],
      asks: ['Before any text goes out while in Practice', 'Anyone who needs a second look (screening flags, family care)', 'Anyone who was turned down or asked us to stop'],
      never: ['Interview anyone (interviews are always a person)', 'Hire, decline, or move an applicant\'s status', 'Talk about pay beyond the posted job', 'Text between 8:00 PM and 7:00 AM Central'] },
    { key: 'onboarding', name: 'Onboarding', icon: 'i-clip',
      what: 'Watches every new hire from offer to Approved to Work and says the one next step for anyone who is stuck.',
      alone: ['Notice a reference with no answer after 3 days', 'Notice an offer with no start after 3 days', 'Put them on the office call list with the one next step'],
      asks: ['Before any text goes out while in Practice', 'Anything about a check result or a reference concern'],
      never: ['Approve anyone to work', 'Read or decide background check results', 'Touch I-9s, Viventium or pay', 'Text between 8:00 PM and 7:00 AM Central'] },
    { key: 'scheduling', name: 'Scheduling', icon: 'i-calendar',
      what: 'Finds who can cover an open shift and asks them a few at a time, the way the office already does.',
      alone: ['See each open shift and call-off', 'Line up who to ask first (worked with the client, worked lately)', 'Ask 5 at a time, then the next 5'],
      asks: ['Before anyone is put on a shift in AxisCare (always a person\'s click)', 'Overtime or anyone over their hours', 'Anything the family needs to OK'],
      never: ['Assign a shift in AxisCare on her own', 'Promise a family the same caregiver', 'Text a caregiver who said no to that shift', 'Text between 8:00 PM and 7:00 AM Central (call-ins excepted, as today)'] },
  ];

  function jobSetting(key) {
    const all = settings().cara_jobs || {};
    const j = all[key] || {};
    const mode = MODES.includes(j.mode) ? j.mode : 'practice';
    return { mode: mode === 'on' ? 'practice' : mode, seat: j.seat || '' };   /* On is locked in this slice */
  }

  /* ---- practice lists: read only, never sends ---- */
  const first = (n) => String(n || '').trim().split(/\s+/)[0] || 'there';
  const fullName = (a) => [a.first_name, a.last_name].filter(Boolean).join(' ').trim() || 'Applicant';
  const ms = (x) => { const t = Date.parse(x || ''); return isFinite(t) ? t : 0; };
  const daysAgo = (x, now) => Math.floor((now - ms(x)) / DAY);
  const when = (x) => { const t = ms(x); if (!t) return ''; try { return new Date(t).toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' Central'; } catch (e) { return ''; } };
  const t12 = (x) => { const m = String(x || '').match(/^(\d{1,2}):(\d\d)/); if (!m) return String(x || ''); const h = Number(m[1]); return ((h % 12) || 12) + ':' + m[2] + (h >= 12 ? ' PM' : ' AM'); };
  const day = (d) => { const m = String(d || '').match(/^(\d{4})-(\d\d)-(\d\d)/); return m ? ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(m[2]) - 1] + ' ' + Number(m[3]) : String(d || ''); };
  const isDemo = (a) => (typeof window.apIsDemo === 'function' ? window.apIsDemo(a) : false);
  const DECIDED = ['offer', 'hired', 'pool', 'left', 'declined'];

  /* Recruiting: who is waiting on us. Pure, so the test can feed it rows. */
  function recruitingItems(apps, bookings, now) {
    now = now || Date.now();
    const booked = new Set((bookings || []).filter((b) => b && b.status === 'booked').map((b) => String(b.applicant_id)));
    const out = [];
    (apps || []).forEach((a) => {
      if (!a || isDemo(a) || a.duplicate_of || a.msgs_held_at || DECIDED.includes(a.status)) return;
      const id = String(a.id), name = fullName(a);
      if (a.decision_msg_problem) {
        out.push({ who: name, id, why: 'The decision message did not go out (' + String(a.decision_msg_problem).slice(0, 60) + ')', step: 'Cara would ask you to look at it', draft: '' });
        return;
      }
      if (a.status === 'noshow') {
        if (booked.has(id) || a.noshow_excused_at || daysAgo(a.noshow_at || a.created_at, now) > 14) return;
        out.push({ who: name, id, why: 'Missed the interview ' + (a.noshow_at ? 'on ' + when(a.noshow_at) : '') + ', no new time yet', step: 'Cara would offer one new time',
          draft: 'Hi ' + first(a.first_name) + ', this is Caring Companions. We missed you at your interview. Would you like a new time this week?' });
        return;
      }
      if (a.status !== 'new' || booked.has(id)) return;
      const age = daysAgo(a.completed_at || a.created_at, now);
      if (age > 30) return;
      if (!a.seen_at && age >= 1) {
        out.push({ who: name, id, why: 'Applied ' + when(a.completed_at || a.created_at) + ', nobody has opened it', step: 'Cara would put it at the top of Applicants for you', draft: '' });
        return;
      }
      const ranOut = a.gave_up_at || a.nudge_4_at || a.nudge_3_at;
      if (ranOut && ['qualified', 'review'].includes(a.screen_grade)) {
        out.push({ who: name, id, why: 'Qualified, the automatic reminders ran out, no interview booked', step: 'Cara would send one personal text',
          draft: 'Hi ' + first(a.first_name) + ', this is Caring Companions. Are you still looking for caregiving work? Reply YES and we will set up a time to meet.' });
      }
    });
    return out;
  }

  /* Onboarding: references with no answer after 3 days, offers with no start after 3 days. */
  function onboardingItems(refs, apps, now) {
    now = now || Date.now();
    const out = [];
    (refs || []).forEach((r) => {
      if (!r || r.responded_at || r.closed_at || r.merged_at || !r.sent_at) return;
      const d = daysAgo(r.sent_at, now);
      if (d < 3 || d > 30) return;
      const tries = (Number(r.reminder_count) || 0) + (Number(r.office_attempts) || 0);
      out.push({ who: (r.candidate_name || 'New hire'), id: 'ref_' + r.id, why: 'Reference ' + (r.ref_name || '') + ' has not answered in ' + d + ' days' + (tries ? ' (' + tries + ' reminder' + (tries === 1 ? '' : 's') + ' so far)' : ''),
        step: 'Cara would put a call to ' + first(r.ref_name) + ' on the office list', draft: '' });
    });
    (apps || []).forEach((a) => {
      if (!a || isDemo(a) || a.status !== 'offer' || a.started_at || a.hired_at || !a.offer_sent_at) return;
      const d = daysAgo(a.offer_sent_at, now);
      if (d < 3 || d > 30) return;
      out.push({ who: fullName(a), id: String(a.id), why: 'Offer sent ' + d + ' days ago, no start yet', step: 'Cara would ask the office to check in on Step 1', draft: '' });
    });
    return out;
  }

  /* Scheduling: the open shifts the office already sees on Today. */
  function schedulingItems(cases) {
    return (cases || []).filter((c) => c && c.status === 'open' && String(c.kind) !== 'interest')
      .map((c) => ({ who: (c.client || c.client_name || 'Client'), id: String(c.id || ''), why: 'Open shift' + (c.shift_date ? ' ' + day(c.shift_date) : '') + (c.shift_time ? ' at ' + t12(c.shift_time) : ''),
        step: 'Cara would ask her first 5 caregivers, then the next 5', draft: '' }));
  }

  /* ---- loading (read only) ---- */
  let LOADED = null, LOADING = false, LOAD_ERR = '';
  async function load() {
    if (LOADING || typeof sb === 'undefined' || !sb) return;
    LOADING = true; LOAD_ERR = '';
    try {
      const since = new Date(Date.now() - 45 * DAY).toISOString();
      const [a, b, r] = await Promise.all([
        sb.from('job_applicants').select('id,created_at,completed_at,first_name,last_name,status,seen_at,screen_grade,nudge_3_at,nudge_4_at,gave_up_at,noshow_at,noshow_excused_at,decision_msg_problem,duplicate_of,msgs_held_at,offer_sent_at,started_at,hired_at,source').gte('created_at', since).limit(1000),
        sb.from('interview_bookings').select('applicant_id,status').eq('status', 'booked').limit(2000),
        sb.from('reference_requests').select('id,candidate_name,ref_name,sent_at,responded_at,closed_at,merged_at,reminder_count,office_attempts').gte('created_at', since).limit(1000),
      ]);
      const err = a.error || b.error || r.error;
      if (err) throw err;
      LOADED = { apps: a.data || [], bookings: b.data || [], refs: r.data || [], at: Date.now() };
    } catch (e) { LOAD_ERR = String((e && e.message) || e || 'could not load'); }
    finally { LOADING = false; render(); }
  }

  function itemsFor(key) {
    if (key === 'scheduling') return schedulingItems((typeof DATA !== 'undefined' && DATA.coverage_cases) || []);
    if (!LOADED) return null;
    if (key === 'recruiting') return recruitingItems(LOADED.apps, LOADED.bookings);
    return onboardingItems(LOADED.refs, LOADED.apps);
  }

  /* ---- drawing ---- */
  function seatOptions(cur) {
    const names = ((typeof DATA !== 'undefined' && DATA.coordinator_staff) || []).map((s) => String((s && s.name) || '').trim()).filter(Boolean);
    const uniq = Array.from(new Set(names.concat(cur ? [cur] : []))).sort();
    return '<option value="">Not set yet</option>' + uniq.map((n) => '<option' + (n === cur ? ' selected' : '') + ' value="' + E(n) + '">' + E(n) + '</option>').join('');
  }
  function list(arr) { return '<ul style="margin:4px 0 0 18px;padding:0;font-size:12.5px;line-height:1.5">' + arr.map((x) => '<li>' + E(x) + '</li>').join('') + '</ul>'; }

  function card(job) {
    const s = jobSetting(job.key), can = owner(), look = MODE_LOOK[s.mode];
    const items = s.mode === 'practice' ? itemsFor(job.key) : [];
    const btn = (m) => {
      const lk = MODE_LOOK[m], cur = s.mode === m, locked = m === 'on';
      return '<button type="button" class="cj-mode" data-job="' + job.key + '" data-mode="' + m + '"' + (locked || !can ? ' disabled' : '') +
        ' title="' + (locked ? 'On opens after Cara practices against the last 30 days and you say yes' : can ? 'Set ' + job.name + ' to ' + lk[0] : 'Only owners change this') + '"' +
        ' style="border:1px solid var(--border);border-radius:999px;padding:4px 12px;font-size:12px;font-weight:800;cursor:' + (locked || !can ? 'not-allowed' : 'pointer') + ';' +
        (cur ? 'color:' + lk[1] + ';background:' + lk[2] + ';' : 'color:var(--text-muted);background:#fff;') + (locked ? 'opacity:.55;' : '') + '">' + lk[0] + (locked ? ' 🔒' : '') + '</button>';
    };
    let practice;
    if (s.mode === 'off') practice = '<div class="field-note">Cara is not watching this job.</div>';
    else if (items == null) practice = '<div class="field-note">' + (LOAD_ERR ? 'Could not load: ' + E(LOAD_ERR) : 'Loading…') + '</div>';
    else if (!items.length) practice = '<div class="field-note">Nothing waiting. Cara would not do anything right now.</div>';
    else practice = '<div class="cj-items">' + items.slice(0, 12).map((it) =>
      '<div class="cj-item" style="border-top:1px solid var(--border);padding:7px 0;font-size:12.5px">' +
      '<div><b style="color:var(--navy)">' + E(it.who) + '</b> · ' + E(it.why) + '</div>' +
      '<div style="color:#8A4E0C;font-weight:700;margin-top:2px">' + E(it.step) + '</div>' +
      (it.draft ? '<div class="cj-draft" style="margin-top:4px;background:var(--slate-bg);border-radius:8px;padding:6px 9px;color:var(--navy)"><span style="font-size:11px;font-weight:800;color:var(--text-muted)">PRACTICE DRAFT, NOT SENT</span><br>' + E(it.draft) + '</div>' : '') +
      '</div>').join('') + (items.length > 12 ? '<div class="field-note">and ' + (items.length - 12) + ' more</div>' : '') + '</div>';

    return '<div class="card cj-card" data-job="' + job.key + '" style="padding:14px 16px;border-radius:14px;background:#fff;border:1px solid var(--border);display:flex;flex-direction:column;gap:8px">' +
      '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><svg class="navi" aria-hidden="true"><use href="icons.svg#' + job.icon + '"/></svg>' +
      '<b style="font-size:16px;color:var(--navy)">' + job.name + '</b>' +
      '<span class="cj-state" style="margin-left:auto;border-radius:999px;padding:2px 10px;font-size:11.5px;font-weight:800;color:' + look[1] + ';background:' + look[2] + '">' + look[0] + '</span></div>' +
      '<div style="font-size:13px;color:var(--text)">' + E(job.what) + '</div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap">' + MODES.map(btn).join('') + '</div>' +
      '<label style="font-size:12px;color:var(--text-muted)">Cara asks: <select class="cj-seat" data-job="' + job.key + '"' + (can ? '' : ' disabled') + ' style="font-size:12px;padding:3px 6px;border:1px solid var(--border);border-radius:8px;font-family:inherit">' + seatOptions(s.seat) + '</select></label>' +
      '<details><summary style="cursor:pointer;font-size:12.5px;font-weight:800;color:var(--navy)">Cara\'s rules for ' + job.name + '</summary>' +
      '<div style="font-size:12px;font-weight:800;color:#1E8449;margin-top:6px">On her own</div>' + list(job.alone) +
      '<div style="font-size:12px;font-weight:800;color:#8A4E0C;margin-top:6px">Always asks first</div>' + list(job.asks) +
      '<div style="font-size:12px;font-weight:800;color:#C0392B;margin-top:6px">Never</div>' + list(job.never) + '</details>' +
      '<div style="font-size:12.5px;font-weight:800;color:var(--navy);margin-top:2px">In practice today, Cara would…</div>' + practice +
      '</div>';
  }

  function render() {
    const box = document.getElementById('cjWrap'); if (!box) return;
    if (!LOADED && !LOADING && !LOAD_ERR) load();
    box.innerHTML =
      '<div style="display:flex;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:12px">' +
      '<div style="flex:1 1 360px"><h2 style="margin:0;color:var(--navy)">Cara</h2>' +
      '<div style="font-size:13px;color:var(--text-muted);margin-top:3px">One assistant with three jobs. Each job has its own switch. <b>Practice</b> means Cara only shows what she would do; nothing is texted or emailed. <b>On</b> opens one job at a time, after Cara practices against the last 30 days and you say yes.</div></div>' +
      '<button type="button" class="btn" id="cjReload" style="font-size:12px">↻ Refresh</button></div>' +
      '<div class="cj-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:12px">' + JOBS.map(card).join('') + '</div>' +
      '<div class="field-note" id="cjStatus" style="margin-top:8px"></div>';
    box.querySelectorAll('.cj-mode').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.job, b.dataset.mode)));
    box.querySelectorAll('.cj-seat').forEach((s) => s.addEventListener('change', () => setSeat(s.dataset.job, s.value)));
    const rl = document.getElementById('cjReload'); if (rl) rl.addEventListener('click', () => { LOADED = null; LOAD_ERR = ''; load(); });
  }

  /* ---- saving: one field at a time, owners only, never 'on' ---- */
  async function save(key, patch, summary) {
    const st = document.getElementById('cjStatus');
    if (!owner()) { if (st) st.textContent = 'Only owners change Cara\'s switches.'; return; }
    if (patch.mode === 'on') { if (st) st.textContent = 'On is not open yet.'; return; }
    if (typeof ccMergeSave !== 'function') { if (st) st.textContent = 'Could not save here.'; return; }
    let before = null;
    const out = await ccMergeSave('ops_settings', (m, base) => {
      const all = Object.assign({}, (base && base.cara_jobs) || {});
      before = Object.assign({}, all[key] || {});
      all[key] = Object.assign({}, before, patch, { at: new Date().toISOString() });
      m.cara_jobs = all; return ['cara_jobs'];
    });
    if (out.error) { if (st) st.textContent = 'Not saved: ' + (out.error.message || out.error); return; }
    try { if (typeof opEvent === 'function') opEvent('config_changed', { item_id: 'cara_jobs.' + key, area: 'cara', summary, data: { before, after: patch } }); } catch (e) {}
    render();
    const st2 = document.getElementById('cjStatus'); if (st2) st2.textContent = 'Saved. ' + summary;
  }
  function setMode(key, mode) { if (!MODES.includes(mode)) return; const j = JOBS.find((x) => x.key === key); if (!j) return; save(key, { mode }, 'Cara ' + j.name + ' set to ' + MODE_LOOK[mode][0] + '.'); }
  function setSeat(key, seat) { const j = JOBS.find((x) => x.key === key); if (!j) return; save(key, { seat }, 'Cara asks ' + (seat || 'nobody yet') + ' about ' + j.name + '.'); }

  window.CJOBS = { render, JOBS, jobSetting, recruitingItems, onboardingItems, schedulingItems };
})();
