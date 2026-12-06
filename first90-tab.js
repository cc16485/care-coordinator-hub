/* =====================================================================================================================
   FIRST 90 (Recruit & Onboard > First 90; window.F90). PHASE 1: READ ONLY.
   Samantha 2026-12-05: "a First 90 tab in the onboarding, and have cute cards with their photo and maybe show that they are
   waiting for their first client and what their availability is". After four mockup rounds she kept: two-across cards,
   large photos, soft colours, journey groups, a Needs attention filter, and an opened view with the caregiver's journey.
   Her words: "a caregiver success and retention program, not another task board". First 90 shows the relationship,
   My Work holds actions, AxisCare holds scheduling.

   This phase SAVES NOTHING and SENDS NOTHING. Every fact is read from what the Hub already has:
     · who: the Hub roster (DATA.caregivers), active, approved to work (approved_to_work_at, else hire_date) in the last
       168 days. Someone who never worked stays on the tab until they leave the roster (her rule: no drop-off at 90 days).
     · photo: caregiver_profiles (the same profile families get)
     · hours wanted + availability: caregiver_availability (what they told us)
     · skills: caregiver_overlay
     · shifts, clients, first completed shift: AxisCare visits through coverage-shifts live_schedule (read only, 42 days
       per read, the same read the live calendar uses), back to the earliest approval and 14 days ahead
     · PRN: pay_tracks (track prn_team). PRN caregivers never get flagged for hours.
     · check-ins: the existing check-in program (window.CHK, server function `checkins`), which never reads the owners'
       private tables. First 90 does not read them either, so nothing private can show here.
   Two clocks: days waiting (approval to first completed shift) and days working (since the first completed shift).
   Behind ops_settings.first90_live (owners switch it). Until then only owners see the tab, as a preview.
   ===================================================================================================================== */
(function (root) {
  'use strict';
  const DAY = 864e5, WINDOW_DAYS = 42, MAX_BACK = 168;
const T = () => root.F90T || null;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const get = (n) => { try { return (0, eval)(n); } catch (e) { return undefined; } };
  const ST = { loading: false, err: '', at: 0, people: null, readFrom: '', partial: false, stage: 'all', att: false, open: '' };

  /* ── dates, all on the Chicago calendar ── */
  const chiYmd = (ms) => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
  const ymdMs = (ymd) => Date.parse(String(ymd).slice(0, 10) + 'T12:00:00');
  const addDays = (ymd, n) => chiYmd(ymdMs(ymd) + n * DAY);
  const daysBetween = (a, b) => Math.round((ymdMs(b) - ymdMs(a)) / DAY);
  const nice = (ymd) => ymd ? new Date(ymdMs(ymd)).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
  const niceDay = (ymd) => ymd ? new Date(ymdMs(ymd)).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : '';
  const time12 = (hm) => { const m = String(hm || '').match(/^(\d\d):(\d\d)/); if (!m) return ''; let h = +m[1]; const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return h + ':' + m[2] + ' ' + ap; };
  const hoursOf = (v) => { const a = String(v.time || '').match(/^(\d\d):(\d\d)/), b = String(v.end || '').match(/^(\d\d):(\d\d)/); if (!a || !b) return 0;
    let m = (+b[1] * 60 + +b[2]) - (+a[1] * 60 + +a[2]); if (m <= 0) m += 1440; return m / 60; };
  const r1 = (n) => Math.round(n * 10) / 10;
  /* hours actually worked: clock-in to clock-out, else the scheduled length */
  const workedOf = (v) => { const a = String(v.clock_in || '').match(/^(\d\d):(\d\d)/), b = String(v.clock_out || '').match(/^(\d\d):(\d\d)/);
    if (!a || !b) return hoursOf(v); let m = (+b[1] * 60 + +b[2]) - (+a[1] * 60 + +a[2]); if (m <= 0) m += 1440; return m / 60; };
  /* KIND WORDS about this caregiver: the same match as Performance and the profile's Kind words card (hr.js kindMine):
     a link to them, a "told them" record, their full name, or First L. */
  const nkey = (x) => String(x || '').toLowerCase().replace(/[^a-z]/g, '');
  function kindFor(c, ax, K) {
    if (!K || !Array.isArray(K.words)) return [];
    const tells = K.tells || {};
    return K.words.filter((k) => {
      if (k.link && k.link.type === 'caregiver' && String(k.link.id) === ax) return true;
      if ((tells[k.id] || []).some((t) => String(t.caregiver_ax) === ax)) return true;
      const a = String(k.about || '').trim(); if (!a) return false;
      if (nkey(a) === nkey((c.first || '') + (c.last || ''))) return true;
      const m = a.match(/^([A-Za-z'-]+)\s+([A-Za-z])\.?$/);
      return !!(m && nkey(m[1]) === nkey(c.first) && String(c.last || '').trim().toLowerCase().startsWith(m[2].toLowerCase()));
    }).map((k) => ({ quote: String(k.quote || '').trim(), who: k.who || '', on: String(k.said_on || k.created_at || '').slice(0, 10) })).filter((k) => k.quote)
      .sort((a, b) => b.on.localeCompare(a.on));
  }
  const SCHED_WORDS = { yes: 'Happy with their schedule', more: 'Would like more hours', fewer: 'Would like fewer hours', days: 'Would like different days' };

  /* ── who is in First 90 ── */
  const startOf = (c) => String(c.approved_to_work_at || c.hire_date || '').slice(0, 10);
  function cohort(roster, today) {
    const from = addDays(today, -MAX_BACK);
    return (roster || []).filter((c) => c && c.active !== false && c.axiscare_status_active !== false && !c.ended_at && !c.left_at && c.not_hired !== true
      && String(c.axiscare_id || '').trim() && !/^\s*cancel+ed\b/i.test(String(c.first || '') + ' ' + String(c.last || '')) && /^\d{4}-\d\d-\d\d$/.test(startOf(c)) && startOf(c) >= from && startOf(c) <= today);
  }

  /* ── pure: one person's First 90 picture ── */
  function person(c, ctx) {
    const today = ctx.today, ax = String(c.axiscare_id), start = startOf(c);
    const mine = (ctx.visits || []).filter((v) => String(v.caregiver_id) === ax);
    const done = mine.filter((v) => v.clock_in && (v.date < today || (v.date === today && v.clock_out))).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    const ahead = mine.filter((v) => v.date > today || (v.date === today && !v.clock_out)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    const ahead14 = ahead.filter((v) => v.date <= addDays(today, 13));
    const first = done[0] || null;
    const day = first ? daysBetween(first.date, today) : null;
    const waited = Math.max(0, daysBetween(start, first ? first.date : today));   /* approval is sometimes saved after they already worked */
    const prn = !!(ctx.prn || []).find((t) => String(t.axiscare_caregiver_id || '') === ax && t.track === 'prn_team');
    const av = (ctx.avail || []).find((a) => String(a.axiscare_id || '') === ax) || null;
    const ov0 = (ctx.overlay || []).find((o) => String(o.axiscare_id || '') === ax) || {};
    const talks = (Array.isArray(ov0.f90_talks) ? ov0.f90_talks : []).slice().sort((a, b) => String(a.at).localeCompare(String(b.at)));
    const saidHours = talks.filter((t) => t.reached && t.hours).pop();
    const want = av && Number(av.target_hours) > 0 ? Number(av.target_hours) : saidHours ? Number(saidHours.hours) : null;
    const sched7 = r1(ahead.filter((v) => v.date <= addDays(today, 6)).reduce((s, v) => s + hoursOf(v), 0));
    const clients = [];
    for (const v of done.filter((x) => x.date >= addDays(today, -30)).concat(ahead14)) if (v.client && v.client !== '?' && !clients.includes(v.client)) clients.push(v.client);
    const stage = first ? (day >= 90 ? 'graduated' : day <= 30 ? 'rhythm' : 'settle') : (ahead.length ? 'start' : 'wait');
    const ov = (ctx.overlay || []).find((o) => String(o.axiscare_id || '') === ax) || {};
    const pr = (ctx.profiles || {})[ax] || null;
    /* check-ins from the existing program: texts (by AxisCare id) and form links (ref cg:<id>) */
    const chk = ctx.chk || {};
    const cp = ((chk.people) || []).find((p) => String(p.axiscare_id || '') === ax) || null;
    const links = ((chk.links) || []).filter((l) => l.audience === 'caregiver' && String(l.ref || '') === 'cg:' + ax);
    const chkNeeds = (cp ? cp.checkins.filter((x) => ctx.needsYou ? ctx.needsYou(x) : false).length : 0) + links.filter((l) => ctx.linkNeeds ? ctx.linkNeeds(l) : false).length;
    const confirmed = [av && av.updated_at, av && av.hours_at].concat(talks.filter((t) => t.reached && (t.avail_ok || t.hours)).map((t) => t.at)).filter(Boolean).map((x) => String(x).slice(0, 10)).sort().pop();
    const availAge = confirmed ? daysBetween(confirmed, today) : null;
    const status = T() ? T().statusNow(ov0.f90_status, today) : null;
    const commits = T() ? T().commitsFor(ax, ctx.items) : [];
    const why = [];
    if (chkNeeds) why.push(['checkin', 'A check-in answer needs a call']);
    if (stage === 'wait' && waited >= 14 && (availAge == null || availAge >= 14)) why.push(['avail', availAge == null ? 'Availability never confirmed' : 'Availability last confirmed ' + availAge + ' days ago']);
    if ((stage === 'rhythm' || stage === 'settle') && !prn && !ahead14.length) why.push(['lost', 'No shifts in the next 14 days']);
    if ((stage === 'rhythm' || stage === 'settle') && !prn && want && day >= 7 && ahead14.length && sched7 < want * 0.75) why.push(['hours', 'Scheduled ' + sched7 + ' of the ' + want + ' hours they want']);
    if (stage === 'wait' && waited >= 30) why.push(['still', 'Waiting ' + waited + ' days for a first client']);
    for (const k of commits) { const cs = T() ? T().commitState(k, today) : ['open']; if (cs[0] === 'late') why.push(['commit', 'Commitment ' + cs[1] + ': ' + k.title]); }
    if (status) why.length = 0;   /* paused or withdrew: no flags while they are away */
    const kind = kindFor(c, ax, ctx.kind);
    /* MADE IT TO 90: their first 90 days counted from the visits, or the record kept when they graduated */
    let grad = null;
    const lastSched = talks.filter((t) => t.reached && t.sched).pop();
    if (first && day >= 90) {
      const end = addDays(first.date, 89), first90 = done.filter((v) => v.date <= end);
      grad = { day90: addDays(first.date, 90), first_shift: first.date, waited, visits: first90.length, hours: Math.round(first90.reduce((n, v) => n + workedOf(v), 0)), stamped: !!ov0.f90_graduated };
    } else if (ov0.f90_graduated) grad = Object.assign({ stamped: true }, ov0.f90_graduated);
    if (grad) { grad.sched = lastSched ? SCHED_WORDS[lastSched.sched] + ' (' + nice(String(lastSched.at).slice(0, 10)) + ')' : '';
      grad.kept = commits.filter((k) => k.status === 'done').length; grad.open = commits.filter((k) => k.status !== 'done').length; }
    return { c, ax, name: ((c.first || '') + ' ' + (c.last || '')).trim(), short: (pr && pr.preferred_name ? pr.preferred_name : (c.first || '')) + (c.last ? ' ' + String(c.last).charAt(0) + '.' : ''),
      phone: c.phone || '', start, approvedHow: c.approved_to_work_at ? 'Approved to work' : 'Hired', first, day, waited, stage, prn, av, want, sched7, availAge, clients,
      next: ahead[0] || null, ahead14, done, skills: Array.isArray(ov.skills) ? ov.skills : [], photo: pr ? pr.photo : '', cp, links, why, talks, status, commits, kind, grad };
  }

  /* ── the primary action: what they need right now (phase 1 only opens places; nothing is saved) ── */
  function action(p, today) {
    today = today || chiYmd(Date.now());
    if (p.status) return null;
    const k = p.why.length ? p.why[0][0] : '', talk = (kind, label) => ({ label, icon: '💬', talk: kind });
    if (k === 'checkin') return { label: 'Open their check-in', icon: '💬', go: "switchTab('cgcheckins')" };
    if (k === 'commit') return { label: 'See our commitments', icon: '✓', open: true };
    if (k === 'avail') return talk('waiting', 'Confirm availability');
    if (k === 'still') return talk('waiting', 'Still interested?');
    if (k === 'lost') return { label: 'Find a new client in AxisCare', icon: '↗', href: axLink(p.ax) };
    if (k === 'hours') return talk(T() ? T().suggestKind(p, today) : 'other', 'Talk about hours');
    const due = T() ? T().milestones(p, today).find((m) => m.state === 'due') : null;
    if (due) return talk(due.kind, due.label === 'After the first shift' ? 'First-shift check-in' : due.label + ' check-in');
    if (T() && T().waitingDue(p, today)) return talk('waiting', 'Weekly check-in');
    if (p.stage === 'wait') return { label: 'Find a first client in AxisCare', icon: '↗', href: axLink(p.ax) };
    return null;
  }
  const axLink = (ax) => 'https://16485.axiscare.com/?caregivers-profile.php&id=' + encodeURIComponent(ax);
  function actionHtml(p) {
    const a = action(p);
    if (p.status) return '<div class="f90-ok">' + esc(p.status.state === 'paused' ? 'Paused until ' + nice(p.status.until) + ' · ' + p.status.reason : 'Withdrew · ' + p.status.reason) + '</div>';
    if (!a) return '<div class="f90-ok">All good' + (p.next && p.stage !== 'start' ? ' · next shift ' + esc(niceDay(p.next.date)) : '') + '</div>';
    if (a.talk) return '<button class="f90-go" onclick="F90.talk(\'' + esc(p.ax) + '\',\'' + esc(a.talk) + '\')">' + a.icon + ' ' + esc(a.label) + '</button>';
    if (a.open) return '<button class="f90-go" onclick="F90.open(\'' + esc(p.ax) + '\')">' + a.icon + ' ' + esc(a.label) + '</button>';
    if (a.href) return '<a class="f90-go" href="' + esc(a.href) + '" target="_blank" rel="noopener">' + esc(a.label) + ' ' + a.icon + '</a>';
    if (a.call) { const at = p.phone && typeof ocAttrs === 'function' ? ocAttrs(p.phone) : ''; return at ? '<a class="f90-go"' + at + '>' + a.icon + ' ' + esc(a.label) + '</a>' : '<div class="f90-ok">' + esc(a.label) + ' · no phone on file</div>'; }
    return '<button class="f90-go" onclick="' + a.go + '">' + a.icon + ' ' + esc(a.label) + '</button>';
  }

  /* ── look ── */
  const TINTS = [['#FAEEDA', '#633806'], ['#E1F5EE', '#085041'], ['#E6F1FB', '#0C447C'], ['#EEEDFE', '#3C3489'], ['#FBEAF0', '#72243E'], ['#FAECE7', '#712B13']];
  const tint = (s) => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return TINTS[h % TINTS.length]; };
  const initials = (p) => ((p.c.first || '?').charAt(0) + (p.c.last || '').charAt(0)).toUpperCase();
  const face = (p, size) => { const [bg, fg] = tint(p.name);
    return p.photo ? '<img class="f90-ph" style="width:' + size + 'px;height:' + size + 'px" src="' + esc(p.photo) + '" alt="' + esc(p.name) + '">'
      : '<div class="f90-ph" style="width:' + size + 'px;height:' + size + 'px;background:' + bg + ';color:' + fg + ';font-size:' + Math.round(size / 3.2) + 'px">' + esc(initials(p)) + '</div>'; };
  const STAGES = [['all', 'All in First 90'], ['wait', 'Waiting for first client'], ['start', 'Getting started'], ['rhythm', 'Finding their rhythm', 'days 1 to 30'], ['settle', 'Settling in', 'days 31 to 90'], ['grad', 'Made it to 90', '🎓']];
  function pill(p) {
    if (p.status && p.status.state === 'paused') return ['f90-gray', 'Paused until ' + nice(p.status.until)];
    if (p.status && p.status.state === 'withdrew') return ['f90-gray', p.first ? 'Left us' : 'Withdrew'];
    if (p.stage === 'wait') return ['f90-amber', 'Waiting for first client · ' + p.waited + (p.waited === 1 ? ' day' : ' days')];
    if (p.stage === 'start') return ['f90-blue', 'First shift ' + niceDay(p.next.date) + (p.next.time ? ', ' + time12(p.next.time) : '')];
    return ['f90-green', (p.prn ? 'PRN · ' : 'Working · ') + 'day ' + p.day];
  }
  function style() {
    if (document.getElementById('f90Style')) return;
    const s = document.createElement('style'); s.id = 'f90Style';
    s.textContent = '.f90-stages{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px;margin:0 0 10px}'
      + '.f90-st{background:#fff;border:1px solid var(--border);border-radius:14px;padding:12px 14px;text-align:left;font:inherit;color:inherit;cursor:pointer}'
      + '.f90-st:hover{border-color:#1F7A8C}.f90-st.on{border-color:#1F7A8C;box-shadow:inset 0 0 0 1px #1F7A8C;background:#F6FAFB}'
      + '.f90-st b{display:block;font-size:24px;color:var(--navy);line-height:1.2}.f90-st span{font-size:12.5px;color:var(--text-muted)}'
      + '.f90-bar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 14px;font-size:13px;color:var(--text-muted)}'
      + '.f90-att{font:inherit;font-size:13px;border:1px solid var(--border);background:#fff;border-radius:999px;padding:5px 14px;cursor:pointer}'
      + '.f90-att.on{background:#FCEBEB;color:#A32D2D;border-color:#F09595}'
      + '.f90-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}'
      + '.f90-card{background:#fff;border:1px solid var(--border);border-radius:18px;padding:18px;text-align:center}.f90-card.att{border-color:#F09595}'
      + '.f90-ph{border-radius:50%;object-fit:cover;display:flex;align-items:center;justify-content:center;font-weight:700;margin:0 auto 8px;cursor:pointer}'
      + '.f90-nm{font-size:17px;font-weight:700;color:var(--navy);cursor:pointer;margin:0}.f90-nm:hover{text-decoration:underline}'
      + '.f90-sub{font-size:12.5px;color:var(--text-muted);margin:2px 0 0}'
      + '.f90-pill{display:inline-block;font-size:12.5px;font-weight:600;border-radius:999px;padding:3px 11px;margin:8px 0 10px}'
      + '.f90-amber{background:#FAEEDA;color:#854F0B}.f90-blue{background:#E6F1FB;color:#185FA5}.f90-green{background:#E1F5EE;color:#0F6E56}.f90-gray{background:#F1EFE8;color:#5F5E5A}'
      + '.f90-hr{display:flex;justify-content:space-between;font-size:12.5px;color:var(--text-muted);text-align:left}.f90-hr b{color:var(--navy);font-size:14px}'
      + '.f90-trk{height:6px;border-radius:3px;background:#EEF0F3;margin:5px 0 12px;overflow:hidden}.f90-trk i{display:block;height:6px;border-radius:3px;background:#1F7A8C}'
      + '.f90-wk{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px;margin:4px 0}.f90-wk span{border-radius:6px;font-size:11px;padding:3px 0;line-height:1.3}'
      + '.f90-y{background:#E1F5EE;color:#0F6E56}.f90-n{background:#F4F3EF;color:#A3A29C}'
      + '.f90-dots{display:flex;align-items:center;margin:6px 8px 2px}.f90-d{width:12px;height:12px;border-radius:50%;background:#fff;border:2px solid #D3D1C7;flex:none}.f90-d.f{background:#1F7A8C;border-color:#1F7A8C}'
      + '.f90-ln{flex:1;height:2px;background:#E4E1D8}.f90-ln.f{background:#1F7A8C}.f90-dl{display:flex;justify-content:space-between;font-size:11px;color:var(--text-muted);margin:0 0 10px}'
      + '.f90-why{font-size:12.5px;color:#A32D2D;margin:4px 0 0}.f90-line{font-size:12.5px;color:var(--text-muted);margin:4px 0 0}'
      + '.f90-go{display:block;width:100%;box-sizing:border-box;margin-top:12px;background:#1F7A8C;color:#fff;border:none;border-radius:10px;padding:9px;font:inherit;font-size:13.5px;font-weight:600;cursor:pointer;text-decoration:none}'
      + '.f90-go:hover{background:#155A68}.f90-ok{margin-top:12px;font-size:12.5px;color:var(--text-muted)}'
      + '.f90-pv{display:flex;gap:10px;align-items:center;background:#EEF4FB;border:1px solid #C9DAF0;border-radius:10px;padding:8px 12px;margin:0 0 12px;font-size:13px}'
      + '.f90-box{background:#fff;border:1px solid var(--border);border-radius:18px;padding:18px 20px;margin-bottom:14px}'
      + '.f90-four{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-top:14px}.f90-m{background:#F6F5F0;border-radius:10px;padding:10px 12px}.f90-m span{font-size:12px;color:var(--text-muted)}.f90-m b{display:block;font-size:20px;color:var(--navy)}'
      + '.f90-tl{margin:8px 0 0 6px;padding-left:20px;border-left:2px solid #E4E1D8}.f90-ev{position:relative;margin:0 0 13px;font-size:13.5px}'
      + '.f90-ev:before{content:"";position:absolute;left:-27px;top:4px;width:12px;height:12px;border-radius:50%;background:#1F7A8C}'
      + '.f90-ev.up:before{background:#fff;border:2px solid #B4B2A9;width:8px;height:8px}.f90-ev.hi:before{background:#F0A63A}.f90-ev.cn:before{background:#EF9F27}'
      + '.f90-ev small{display:block;font-size:12px;color:var(--text-muted)}.f90-src{font-size:11px;background:#F1EFE8;color:#5F5E5A;border-radius:6px;padding:1px 7px;margin-left:6px}'
      + '.f90-grad{border:2px solid #F0A63A;padding:17px;background:#FFFCF6}.f90-gk{font-size:12px;font-weight:700;color:#9C6410;letter-spacing:.02em;margin-bottom:6px}'
      + '.f90-gstats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:12px 0}.f90-gs{background:#EAF4F6;border-radius:10px;padding:8px}.f90-gs b{display:block;font-size:20px;color:#14606F}.f90-gs span{font-size:11.5px;color:#14606F}'
      + '.f90-gl{font-size:12.5px;color:var(--text-muted);margin:4px 0;text-align:left}.f90-gq{text-align:left;border-top:1px solid #F3EFE7;margin-top:10px;padding-top:8px}.f90-gq span{font-size:12px;color:var(--text-muted)}'
      + '.f90-gq q{display:block;font-family:Georgia,serif;font-size:14px;color:var(--navy);margin:6px 0 0}.f90-gq small{display:block;font-size:11.5px;color:var(--text-muted)}'
      + '.f90-go2{background:#fff;color:#1F7A8C;border:1px solid #1F7A8C}.f90-go2:hover{background:#EAF4F6}.f90-handoff{background:#F6F5F0;font-size:13.5px;border-style:dashed}'
      + '.f90-gal{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:12px;margin-top:12px;text-align:center}.f90-gal>div{cursor:pointer}.f90-gal .f90-ph{margin-bottom:4px}.f90-gal b{display:block;font-size:12.5px;color:var(--navy)}.f90-gal span{font-size:11.5px;color:var(--text-muted)}'
      + '.f90-lab2{font-size:13px;font-weight:700;color:var(--navy);margin:0 0 8px}'
      + '.f90-btns{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.f90-btns .fb{text-decoration:none}'
      + '.f90-form{border-color:#1F7A8C}.f90-lab{font-size:12.5px;color:var(--text-muted);margin:12px 0 4px}'
      + '.f90-q{border-left:3px solid #1F7A8C;padding:3px 0 3px 10px;margin:8px 0;font-size:14px}.f90-q small{display:block;font-size:12px;color:var(--text-muted)}'
      + '.f90-form select{width:auto;max-width:100%;display:inline-block}.f90-form label{margin:0}.f90-chip input{width:auto !important;height:auto;margin:0 !important;flex:none}.f90-chip{white-space:nowrap;width:auto !important;font-weight:400 !important}.f90-crow input,.f90-crow select{width:100%;box-sizing:border-box}'
      + '.f90-chips{display:flex;gap:6px;flex-wrap:wrap}.f90-chip{display:inline-flex;gap:5px;align-items:center;font-size:13px;border:1px solid var(--border);border-radius:999px;padding:5px 12px;cursor:pointer;background:#fff}'
      + '.f90-chip:has(input:checked){background:#EAF4F6;border-color:#1F7A8C;color:#14606F}'
      + '.f90-crow{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1.2fr) 150px auto;gap:6px;margin:6px 0}'
      + '.f90-err{color:#A32D2D;font-size:13px;margin-top:10px}.f90-save{background:#1F7A8C;color:#fff;border:none;border-radius:8px;padding:8px 16px;font:inherit;font-weight:600;cursor:pointer}.f90-save:disabled{opacity:.6}'
      + '.f90-ci{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1.3fr) minmax(0,1.3fr);gap:10px;font-size:13.5px;padding:8px 0;border-top:1px solid #F3EFE7}.f90-ci.hd{font-size:12px;color:var(--text-muted);border-top:none}'
      + '.f90-checkins .f90-ci,.f90-ci:not(.hd){align-items:center}.f90-cs{font-size:12.5px;font-weight:600}.f90-cs.ok{color:#0F6E56}.f90-cs.due{color:#185FA5}.f90-cs.late{color:#A32D2D}.f90-cs.open{color:var(--text-muted)}'
      + '.f90-nc{font-size:11px;background:#F1EFE8;color:#888780;border-radius:6px;padding:1px 7px}.f90-ev.gr:before{background:#fff;border:2px dashed #B4B2A9;width:8px;height:8px}'
      + '.f90-left{margin-top:14px;font-size:13px}.f90-left summary{cursor:pointer;color:var(--text-muted)}'
      + '@media (max-width:760px){.f90-stages{grid-template-columns:repeat(3,minmax(0,1fr))}.f90-grid{grid-template-columns:1fr}.f90-four{grid-template-columns:repeat(2,minmax(0,1fr))}}';
    document.head.appendChild(s);
  }

  const DAYS = [['mon', 'M'], ['tue', 'T'], ['wed', 'W'], ['thu', 'T'], ['fri', 'F'], ['sat', 'S'], ['sun', 'S']];
  const WIN = { morning: 'AM', afternoon: 'PM', evening: 'Eve', overnight: 'Night' };
  function week(av) {
    const w = (av && av.windows) || {};
    return '<div class="f90-wk">' + DAYS.map(([k, l]) => { const on = Array.isArray(w[k]) && w[k].length;
      return '<span class="' + (on ? 'f90-y' : 'f90-n') + '" title="' + esc(on ? w[k].join(', ') : 'not available') + '">' + l + '<br>' + (on ? esc(WIN[w[k][0]] || w[k][0]) + (w[k].length > 1 ? '+' : '') : 'Off') + '</span>'; }).join('') + '</div>';
  }
  function dots(p) {
    const at = [p.first ? 1 : 0, p.day >= 30 ? 1 : 0, p.day >= 60 ? 1 : 0, p.day >= 90 ? 1 : 0];
    return '<div class="f90-dots">' + at.map((f, i) => (i ? '<span class="f90-ln' + (f ? ' f' : '') + '"></span>' : '') + '<span class="f90-d' + (f ? ' f' : '') + '"></span>').join('') + '</div>'
      + '<div class="f90-dl"><span>First shift</span><span>30</span><span>60</span><span>90</span></div>';
  }
  function hours(p) {
    if (p.prn) return '<div class="f90-hr"><span>PRN <b>no hours goal</b></span><span>Last shift <b>' + esc(p.done.length ? nice(p.done[p.done.length - 1].date) : 'none yet') + '</b></span></div><div class="f90-trk"></div>';
    const pct = p.want ? Math.min(100, Math.round(p.sched7 / p.want * 100)) : 0;
    return '<div class="f90-hr"><span>Wants <b>' + (p.want ? esc(p.want) + ' h' : 'not said') + '</b></span><span>Next 7 days <b>' + esc(p.sched7) + ' h</b></span></div>'
      + '<div class="f90-trk"><i style="width:' + pct + '%"></i></div>';
  }
  /* MADE IT TO 90 (phase 3): the milestone card */
  function gradCard(p, big) {
    const g = p.grad, today = chiYmd(Date.now());
    const due90 = T() ? T().milestones(p, today).find((m) => m.kind === 'day_90' && m.state === 'due') : null;
    const stat = (v, l) => '<div class="f90-gs"><b>' + esc(v) + '</b><span>' + esc(l) + '</span></div>';
    return '<div class="f90-card f90-grad"' + (big ? ' style="max-width:520px;margin:12px auto 14px"' : '') + '>'
      + '<div class="f90-gk">🎓 Made it to 90</div>'
      + '<div onclick="F90.open(\'' + esc(p.ax) + '\')">' + face(p, big ? 104 : 88) + '</div>'
      + '<p class="f90-nm" onclick="openCaregiverProfile(\'' + esc(p.ax) + '\')">' + esc(big ? p.name : p.short) + '</p>'
      + '<p class="f90-sub">First shift ' + esc(nice(g.first_shift)) + ' · day 90 on ' + esc(nice(g.day90)) + ' · waited ' + esc(g.waited) + (g.waited === 1 ? ' day' : ' days') + ' to start</p>'
      + '<div class="f90-gstats">' + stat(g.visits, 'visits completed') + stat(g.hours, 'hours of care') + stat(p.clients.length, p.clients.length === 1 ? 'current client' : 'current clients') + '</div>'
      + (p.clients.length ? '<div class="f90-gl">👥 ' + esc(p.clients.join(' · ')) + '</div>' : '')
      + '<div class="f90-gl">🙂 ' + esc(p.prn ? 'PRN, fill-in shifts' : g.sched || 'Schedule: not asked yet. Ask at the day 90 check-in.') + '</div>'
      + (g.kept || g.open ? '<div class="f90-gl">✓ Our commitments: ' + g.kept + ' kept' + (g.open ? ', ' + g.open + ' still open (stays on My Work)' : '') + '</div>' : '')
      + (p.kind.length ? '<div class="f90-gq"><span>What families said</span>' + p.kind.slice(0, big ? 4 : 2).map((k) => '<q>' + esc(k.quote.length > 160 ? k.quote.slice(0, 157) + '…' : k.quote) + '</q>' + (k.who ? '<small>' + esc(k.who) + '</small>' : '')).join('') + '</div>' : '')
      + (big ? '' : due90 ? '<button class="f90-go" onclick="F90.talk(\'' + esc(p.ax) + '\',\'day_90\')">💬 Day 90 check-in</button>' : '<button class="f90-go f90-go2" onclick="F90.open(\'' + esc(p.ax) + '\')">See their journey</button>')
      + '</div>';
  }
  function gallery(list) {
    if (!list.length) return '<div class="card"><div class="empty">Nobody has reached day 90 yet in this window.</div></div>';
    return '<div class="f90-box"><div style="font-weight:700;color:var(--navy)">🎓 Made it to 90 · ' + list.length + '</div>'
      + '<div class="f90-gal">' + list.map((p) => '<div onclick="' + (p.light ? 'openCaregiverProfile(\'' + esc(p.ax) + '\')' : 'F90.open(\'' + esc(p.ax) + '\')') + '">' + face(p, 60) + '<b>' + esc(p.short) + '</b><span>' + esc(nice(p.grad.day90)) + '</span></div>').join('') + '</div></div>';
  }
  function card(p) {
    const [cls, txt] = pill(p), op = 'F90.open(\'' + esc(p.ax) + '\')';
    const info = p.stage === 'wait' ? week(p.av) + (p.skills.length ? '<div class="f90-line">' + esc(p.skills.slice(0, 4).join(' · ')) + '</div>' : '')
      : dots(p) + (p.clients.length ? '<div class="f90-line">' + (p.clients.length === 1 ? 'Client: ' : 'Clients: ') + esc(p.clients.slice(0, 3).join(', ')) + '</div>' : '');
    return '<div class="f90-card' + (p.why.length ? ' att' : '') + '">'
      + '<div onclick="' + op + '">' + face(p, 84) + '</div>'
      + '<p class="f90-nm" onclick="' + op + '">' + esc(p.short) + '</p>'
      + '<p class="f90-sub">' + esc(p.approvedHow) + ' ' + esc(nice(p.start)) + (p.prn ? ' · PRN' : '') + '</p>'
      + '<span class="f90-pill ' + cls + '">' + esc(txt) + '</span>'
      + hours(p) + info
      + p.why.map((w) => '<div class="f90-why">⚠ ' + esc(w[1]) + '</div>').join('')
      + actionHtml(p) + '</div>';
  }

  /* ── the opened view: their journey, from data the Hub already has ── */
  function journey(p, today) {
    const ev = [];
    const add = (ymd, html, src, cls) => { if (ymd) ev.push({ ymd: String(ymd).slice(0, 10), html, src, cls: cls || '' }); };
    add(p.start, esc(p.approvedHow), 'Hub');
    if (p.av && p.av.updated_at) add(p.av.updated_at, 'Availability saved' + (p.want ? ', wants ' + esc(p.want) + ' h a week' : ''), 'Hub');
    const seen = {};
    for (const v of p.done) { if (seen[v.client]) continue; seen[v.client] = 1;
      add(v.date, (v === p.first ? 'First completed shift' : 'First visit') + ' with ' + esc(v.client) + (v === p.first ? ' · waited ' + p.waited + ' days' : ''), 'AxisCare'); }
    for (const x of (p.cp ? p.cp.checkins : [])) {
      add(x.sent_at, esc(x.label) + ' text sent', 'Check-in program');
      if (x.reply) add(x.reply.at, 'They answered: "' + esc(String(x.reply.body).slice(0, 140)) + '"', 'Check-in program', x.mark && x.mark.state === 'call' ? 'cn' : '');
    }
    for (const l of p.links) {
      if (l.answered_at) add(l.answered_at, esc(l.label) + ' form: ' + esc(({ great: 'Going great', good: 'Mostly good', improve: 'Something needs to change', call: 'Asked for a call', stressed: 'A little stressed', hard: 'Having a hard time' })[l.mood] || 'answered') + (l.note ? ', "' + esc(String(l.note).slice(0, 120)) + '"' : ''), 'Check-in program', l.state === 'needs' ? 'cn' : 'hi');
      else add(l.sent_at, esc(l.label) + ' form sent' + (l.state === 'no_response' ? ', no answer' : ''), 'Check-in program');
    }
    const MOOD = { great: 'going great', concerns: 'a few concerns', help: 'needs help' }, SCHED = { yes: 'happy with the schedule', more: 'wants more hours', fewer: 'wants fewer hours', days: 'wants different days' };
    const K = T() ? T().KINDS : {};
    for (const t of p.talks || []) {
      if (t.reached) add(t.at, esc(K[t.kind] || 'Conversation') + ' with ' + esc(t.by_name || t.by || 'the office') + ': ' + esc([MOOD[t.mood], SCHED[t.sched], t.hours ? 'wants ' + t.hours + ' h' : ''].filter(Boolean).join(', '))
        + (t.note ? '<br><span style="color:var(--text-muted)">"' + esc(String(t.note).slice(0, 220)) + '"</span>' : '') + (t.commits && t.commits.length ? '<br>' + t.commits.length + ' commitment' + (t.commits.length > 1 ? 's' : '') + ' on My Work' : ''), 'Coordinator', t.mood === 'help' ? 'cn' : '');
      else add(t.at, esc(K[t.kind] || 'Check-in') + ': ' + (t.attempt === 'msg' ? 'left a message' : 'no answer') + ' <span class="f90-nc">Not counted</span>', 'Coordinator', 'gr');
    }
    for (const k of p.commits || []) if (k.status === 'done' && k.closed) add(k.closed, 'Commitment kept: ' + esc(k.title), 'My Work', 'hi');
    for (const k of p.kind || []) add(k.on, '<span style="font-style:italic">"' + esc(k.quote.slice(0, 220)) + '"</span>' + (k.who ? '<br><span style="color:var(--text-muted)">' + esc(k.who) + '</span>' : ''), 'Kind Words', 'hi');
    if (p.grad && p.stage === 'graduated') add(p.grad.day90, '🎓 Made it to 90', 'First 90', 'hi');
    if (p.status) add(p.status.at, p.status.state === 'paused' ? 'Paused until ' + esc(nice(p.status.until)) + ': ' + esc(p.status.reason) : 'Withdrew: ' + esc(p.status.reason), 'Coordinator', 'gr');
    ev.sort((a, b) => b.ymd.localeCompare(a.ymd));
    const up = [];
    if (p.stage === 'start' && p.next) up.push([p.next.date, 'First shift with ' + esc(p.next.client) + (p.next.time ? ', ' + time12(p.next.time) : '')]);
    else if (p.next) up.push([p.next.date, 'Next shift with ' + esc(p.next.client)]);
    if (p.first) for (const d of [30, 60, 90]) { const y = addDays(p.first.date, d); if (y >= today) up.push([y, d === 90 ? 'Day 90: made it!' : 'Day ' + d]); }
    for (const k of p.commits || []) if (k.status !== 'done' && k.due >= today) up.push([k.due, 'Commitment due: ' + esc(k.title)]);
    up.sort((a, b) => a[0].localeCompare(b[0]));
    return '<div class="f90-tl">' + up.reverse().map((u) => '<div class="f90-ev up">' + u[1] + '<small>' + esc(nice(u[0])) + '</small></div>').join('')
      + ev.map((e) => '<div class="f90-ev ' + e.cls + '">' + e.html + '<span class="f90-src">' + esc(e.src) + '</span><small>' + esc(nice(e.ymd)) + '</small></div>').join('')
      + (ev.length ? '' : '<div class="f90-ev up">Nothing yet</div>') + '</div>';
  }
  function detail(p, today) {
    const [cls, txt] = pill(p);
    const gradTop = p.grad && p.stage === 'graduated' ? gradCard(p, true)
      + '<div class="f90-box f90-handoff">Graduated from First 90 on ' + esc(nice(p.grad.day90)) + '. Their journey stays here and on their record.'
      + (p.grad.open ? ' ' + p.grad.open + ' open commitment' + (p.grad.open > 1 ? 's stay' : ' stays') + ' on My Work until done.' : '')
      + ' From here they are on the regular check-ins: the check-in program sends their form every 3 months.</div>' : '';
    return '<button class="fb" onclick="F90.open(\'\')">← All of First 90</button>' + gradTop
      + '<div class="f90-box" style="margin-top:12px"><div style="display:flex;gap:16px;align-items:center">' + face(p, 88).replace('margin:0 auto 8px', 'margin:0')
      + '<div style="flex:1;text-align:left"><p class="f90-nm" style="font-size:20px" onclick="openCaregiverProfile(\'' + esc(p.ax) + '\')">' + esc(p.name) + '</p>'
      + '<p class="f90-sub">' + (p.clients.length ? esc(p.clients.join(', ')) + ' · ' : '') + '<a href="#" onclick="openCaregiverProfile(\'' + esc(p.ax) + '\');return false;">Full profile →</a></p>'
      + '<span class="f90-pill ' + cls + '" style="margin-bottom:0">' + esc(txt) + '</span></div></div>'
      + '<div class="f90-four"><div class="f90-m"><span>' + (p.first ? 'Waited for work' : 'Waiting for work') + '</span><b>' + p.waited + ' days</b></div>'
      + '<div class="f90-m"><span>Since first shift</span><b>' + (p.first ? p.day + ' days' : 'not yet') + '</b></div>'
      + '<div class="f90-m"><span>Wants</span><b>' + (p.prn ? 'PRN' : p.want ? p.want + ' h' : 'not said') + '</b></div>'
      + '<div class="f90-m"><span>Next 7 days</span><b>' + p.sched7 + ' h</b></div></div>'
      + p.why.map((w) => '<div class="f90-why" style="margin-top:8px">⚠ ' + esc(w[1]) + '</div>').join('')
      + '<div style="margin-top:12px;font-size:12.5px;color:var(--text-muted)">Availability</div>' + week(p.av)
      + (p.skills.length ? '<div class="f90-line">' + esc(p.skills.join(' · ')) + '</div>' : '')
      + '<div style="max-width:320px">' + actionHtml(p) + '</div>'
      + '<div class="f90-btns"><button class="fb" onclick="F90.talk(\'' + esc(p.ax) + '\')">💬 Log a check-in</button>'
      + (p.phone && typeof ocAttrs === 'function' ? '<a class="fb"' + ocAttrs(p.phone) + '>📞 Call</a>' : '')
      + '<button class="fb" onclick="F90T.status(\'' + esc(p.ax) + '\')">' + (p.status ? 'Change: paused or withdrew' : 'Paused or withdrew') + '</button>'
      + '<a class="fb" href="' + esc(axLink(p.ax)) + '" target="_blank" rel="noopener">AxisCare ↗</a></div></div>'
      + (T() ? T().formHtml(p, today, p.commits) : '')
      + checkinsBox(p, today) + commitsBox(p, today)
      + '<div class="f90-box"><div style="font-weight:700;color:var(--navy)">First 90 journey</div>' + journey(p, today) + '</div>';
  }
  /* the check-in milestones: done by a conversation, an answered form or the first-shift text; tries never count */
  function checkinsBox(p, today) {
    if (!T()) return '';
    const ms = T().milestones(p, today);
    const rows = p.stage === 'wait' ? [['Every 7 days while waiting', T().waitingDue(p, today) ? ['due', 'Due now'] : ['ok', 'Up to date']]]
      : ms.map((m) => [m.label + ' · ' + nice(m.due), m.state === 'done' ? ['ok', 'Done, ' + ({ talk: 'conversation', form: 'form answered', text: 'text answered' })[m.how.by]] : m.state === 'due' ? ['due', 'Due now'] : m.state === 'missed' ? ['late', 'Missed'] : ['open', 'Coming up'], m.state === 'done' ? 0 : m.tries]);
    return '<div class="f90-box"><div style="font-weight:700;color:var(--navy)">Check-ins</div>'
      + (p.prn ? '<div class="field-note">PRN: no hours expectations. Check in on how the fill-in shifts are going.</div>' : '')
      + rows.map((r) => '<div class="f90-ci"><span>' + esc(r[0]) + '</span><span class="f90-cs ' + r[1][0] + '">' + esc(r[1][1]) + (r[2] ? ' · ' + r[2] + ' tr' + (r[2] > 1 ? 'ies' : 'y') + ' not counted' : '') + '</span></div>').join('')
      + '<div class="field-note" style="margin-top:6px">A happy form answer counts on its own. A call nobody answered never counts.</div></div>';
  }
  function commitsBox(p, today) {
    if (!T()) return '';
    const list = p.commits || [];
    const kept = list.filter((k) => k.status === 'done'), onTime = kept.filter((k) => !k.closed || !k.due || k.closed <= k.due).length;
    return '<div class="f90-box"><div style="font-weight:700;color:var(--navy)">Our commitments to ' + esc(String(p.c.first || '')) + '</div>'
      + '<div class="field-note">What they asked for that we agreed to do. Each one is a card on its owner\'s My Work; check it off there.</div>'
      + (list.length ? '<div class="f90-ci hd"><span>Asked for</span><span>Who · due</span><span>Status</span></div>' + list.map((k) => { const st = T().commitState(k, today);
          return '<div class="f90-ci"><span>' + esc(k.title) + '</span><span>' + esc(k.owner_name) + ' · ' + esc(nice(k.due)) + '</span><span class="f90-cs ' + st[0] + '">' + esc(st[1]) + '</span></div>'; }).join('')
        + '<div class="field-note" style="margin-top:6px">Kept: ' + kept.length + ' of ' + list.length + (kept.length ? ', ' + onTime + ' on time' : '') + '</div>'
        : '<div class="field-note" style="margin-top:6px">None yet. Add one from a check-in when we agree to do something for them.</div>') + '</div>';
  }

  /* ── ON THEIR ONGOING PROFILE (Caregivers > Directory > First 90 tab; Samantha 2026-12-06: "make sure it goes into their
     ongoing profile too"). The same journey, kept with them after day 90. With First 90's read loaded it is the full view;
     without it (or for someone First 90 does not read visits for) it shows what is kept on their record: the graduation
     record, conversations, paused or withdrew, and commitments. Nothing here saves; the buttons open First 90. ── */
  function goF90(ax, talkKind) { if (typeof switchTab === 'function') switchTab('first90'); setTimeout(() => { if (talkKind != null) talk(ax, talkKind || undefined); else open(ax); }, 50); }
  function profileHtml(ax) {
    ax = String(ax || ''); const today = chiYmd(Date.now());
    if (!(live() || isOwner())) return '<div class="field-note">First 90 is not switched on.</div>';
    const D = get('DATA') || {}, c = (D.caregivers || []).find((x) => String(x.axiscare_id || '') === ax) || null;
    const btns = '<div class="f90-btns" style="margin:0 0 12px"><button class="fb" onclick="F90.goF90(\'' + esc(ax) + '\',\'\')">💬 Log a check-in</button><button class="fb" onclick="F90.goF90(\'' + esc(ax) + '\')">Open in First 90 →</button></div>';
    const p = (ST.people || []).find((x) => x.ax === ax);
    if (p) {
      const [cls, txt] = pill(p);
      const top = p.grad && p.stage === 'graduated' ? gradCard(p, true)
        + '<div class="f90-box f90-handoff">Graduated from First 90 on ' + esc(nice(p.grad.day90)) + '. Open commitments stay on My Work; the check-in program sends their regular form every 3 months.</div>'
        : '<div class="f90-box"><span class="f90-pill ' + cls + '" style="margin:0">' + esc(txt) + '</span>'
          + '<div class="f90-four"><div class="f90-m"><span>' + (p.first ? 'Waited for work' : 'Waiting for work') + '</span><b>' + p.waited + ' days</b></div>'
          + '<div class="f90-m"><span>Since first shift</span><b>' + (p.first ? p.day + ' days' : 'not yet') + '</b></div>'
          + '<div class="f90-m"><span>Wants</span><b>' + (p.prn ? 'PRN' : p.want ? p.want + ' h' : 'not said') + '</b></div>'
          + '<div class="f90-m"><span>Next 7 days</span><b>' + p.sched7 + ' h</b></div></div>'
          + p.why.map((w) => '<div class="f90-why" style="margin-top:8px">⚠ ' + esc(w[1]) + '</div>').join('') + '</div>';
      return btns + top + checkinsBox(p, today) + commitsBox(p, today) + '<div class="f90-box"><div style="font-weight:700;color:var(--navy)">First 90 journey</div>' + journey(p, today) + '</div>';
    }
    /* not in First 90's read right now: what is kept on their record */
    const inCohort = c && cohort([c], today).length;
    if (inCohort && !ST.people && !ST.loading && !ST.err) setTimeout(() => load(false), 0);
    const ov = (D.caregiver_overlay || []).find((o) => String(o.axiscare_id || '') === ax) || {};
    const talks = (Array.isArray(ov.f90_talks) ? ov.f90_talks : []).slice().sort((a, b) => String(b.at).localeCompare(String(a.at)));
    const commits = T() ? T().commitsFor(ax, D.ops_items || []) : [], g = ov.f90_graduated, st = ov.f90_status;
    if (!g && !talks.length && !commits.length && !st)
      return inCohort ? (ST.loading || !ST.people ? '<div class="field-note">Reading their First 90 journey…</div>' : '') + btns
        : '<div class="field-note">Not part of First 90: approved to work before First 90 looks back (168 days), or not on the roster as active. Regular check-ins come from the check-in program.</div>';
    const K = T() ? T().KINDS : {};
    const MOOD = { great: 'going great', concerns: 'a few concerns', help: 'needs help' };
    return btns
      + (g ? '<div class="f90-box f90-grad" style="text-align:left"><div class="f90-gk">🎓 Made it to 90 on ' + esc(nice(g.day90)) + '</div>'
        + '<div class="f90-gstats">' + [[g.visits, 'visits completed'], [g.hours, 'hours of care'], [g.waited, 'days waited to start']].map((x) => '<div class="f90-gs"><b>' + esc(x[0]) + '</b><span>' + esc(x[1]) + '</span></div>').join('') + '</div>'
        + '<div class="f90-gl">First shift ' + esc(nice(g.first_shift)) + '</div></div>' : '')
      + (st && st.state !== 'active' ? '<div class="f90-box">' + esc(st.state === 'paused' ? 'Paused until ' + nice(st.until) : 'Withdrew') + ': ' + esc(st.reason || '') + (st.note ? '<div class="field-note">' + esc(st.note) + '</div>' : '') + '</div>' : '')
      + (commits.length ? commitsBox({ c: c || { first: '' }, commits }, today) : '')
      + (talks.length ? '<div class="f90-box"><div style="font-weight:700;color:var(--navy)">Conversations</div>' + talks.map((t) => '<div class="f90-ci" style="grid-template-columns:110px minmax(0,1fr)"><span>' + esc(nice(String(t.at).slice(0, 10))) + '</span><span>'
          + esc(K[t.kind] || 'Check-in') + (t.reached ? ' with ' + esc(t.by_name || t.by || 'the office') + (t.mood ? ': ' + esc(MOOD[t.mood] || t.mood) : '') : ': ' + (t.attempt === 'msg' ? 'left a message' : 'no answer') + ' <span class="f90-nc">Not counted</span>')
          + (t.note ? '<br><span class="field-note">"' + esc(String(t.note).slice(0, 240)) + '"</span>' : '') + '</span></div>').join('') + '</div>' : '');
  }
  function profileDraw() { if (typeof document === 'undefined') return; const pb = document.getElementById('cgdF90'); if (pb) { style(); pb.innerHTML = profileHtml(pb.dataset.ax); } }

  /* ── the tab ── */
  const settings = () => { const d = get('DATA'); return (d && d.ops_settings) || {}; };
  const isOwner = () => { try { return typeof ccIsOwner === 'function' && !!ccIsOwner(); } catch (e) { return false; } };
  const live = () => settings().first90_live === true;
  function syncPill() { const el = document.getElementById('f90Pill'); if (el) el.style.display = (live() || isOwner()) ? '' : 'none'; }
  function html(today) {
    if (!live() && !isOwner()) return '<div class="card"><div class="empty">First 90 is not switched on yet.</div></div>';
    const pv = !live() ? '<div class="f90-pv"><b>Preview.</b> Only owners see this tab until First 90 is switched on. Check-ins you save here are real: they go on the caregiver\'s record, and commitments go on My Work.</div>' : '';
    if (ST.err && !ST.people) return pv + '<div class="card"><div class="empty">First 90 could not load: ' + esc(ST.err) + ' <button class="fb" onclick="F90.load(true)">Try again</button></div></div>';
    if (!ST.people) return pv + '<div class="card"><div class="empty">Reading the roster, AxisCare visits and check-ins…</div></div>';
    const open = ST.open && ST.people.find((p) => p.ax === ST.open);
    if (open) return pv + detail(open, today);
    const gone = (p) => p.status && p.status.state === 'withdrew';
    const in90 = ST.people.filter((p) => p.stage !== 'graduated' && !gone(p)), grads = ST.people.filter((p) => p.stage === 'graduated' && !gone(p)), left = ST.people.filter(gone);
    const gal = grads.concat((ST.light || []).filter((x) => !grads.some((g) => g.ax === x.ax))).sort((a, b) => String(b.grad.day90).localeCompare(String(a.grad.day90)));
    const n = (s) => s === 'all' ? in90.length : s === 'grad' ? gal.length : in90.filter((p) => p.stage === s).length;
    const att = in90.filter((p) => p.why.length).length;
    const shown = in90.filter((p) => (ST.stage === 'all' || p.stage === ST.stage) && (!ST.att || p.why.length))
      .sort((a, b) => b.why.length - a.why.length || (a.stage === 'wait' ? b.waited - a.waited : (a.day || 0) - (b.day || 0)));
    return pv + '<div class="f90-stages">' + STAGES.map(([k, l, sub]) => '<button class="f90-st' + (ST.stage === k ? ' on' : '') + '" onclick="F90.pick(\'' + k + '\')"><b' + (k === 'wait' && n(k) ? ' style="color:#854F0B"' : '') + '>' + n(k) + '</b><span>' + esc(l) + (sub ? ' · ' + esc(sub) : '') + '</span></button>').join('') + '</div>'
      + '<div class="f90-bar"><button class="f90-att' + (ST.att ? ' on' : '') + '" onclick="F90.att()">⚠ Needs attention · ' + att + '</button>'
      + '<span style="flex:1"></span>'
      + '<button class="fb" onclick="F90.load(true)">' + (ST.loading ? 'Checking…' : 'Check again') + '</button></div>'
      + (ST.partial ? '<div class="field-note" style="color:#A32D2D;margin-bottom:8px">AxisCare had more visits than one read can hold, so a few early shifts may be missing.</div>' : '')
      + (ST.stage === 'grad'
        ? (() => { const recent = grads.filter((p) => daysBetween(p.grad.day90, today) <= 30).sort((a, b) => b.grad.day90.localeCompare(a.grad.day90));
            return (recent.length ? '<div class="f90-lab2">Made it in the last 30 days</div><div class="f90-grid">' + recent.map((p) => gradCard(p)).join('') + '</div>' : '') + gallery(gal); })()
        : shown.length ? '<div class="f90-grid">' + shown.map(card).join('') + '</div>' : '<div class="card"><div class="empty">Nobody here right now.</div></div>')
      + (left.length ? '<details class="f90-left"><summary>Withdrew or left before day 90 · ' + left.length + '</summary>' + left.map((p) => '<a href="#" onclick="F90.open(\'' + esc(p.ax) + '\');return false;">' + esc(p.name) + '</a> <span class="field-note">' + esc(p.status.reason) + ', ' + esc(nice(String(p.status.at).slice(0, 10))) + '</span>').join('<br>') + '</details>' : '')
      + '<p class="field-note" style="margin-top:14px">Who: active caregivers approved to work since ' + esc(nice(addDays(today, -MAX_BACK))) + '. Day 90 counts from the first completed shift in AxisCare. Hours wanted come from what they told us or from a check-in; the next 7 days from AxisCare. Check-ins come from the check-in program and from conversations saved here. Commitments live on My Work. Nothing here sends anything.</p>';
  }
  function render(toForm) {
    style(); syncPill();
    const box = document.getElementById('f90Mount'); if (!box) { profileDraw(); return; }
    box.innerHTML = html(chiYmd(Date.now()));
    profileDraw();
    if (ST.people && !stamping && (live() || isOwner())) setTimeout(stampGraduates, 0);   /* roles can arrive after the list loads */
    if (toForm) try { const f = document.getElementById('f90Form'); if (f) f.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) {}
  }
  /* after a save, draw again from what the page already has (no new AxisCare read) */
  function redraw(toForm) { if (ST.ctx) { const D = get('DATA') || {}; Object.assign(ST.ctx, { avail: D.caregiver_availability || [], overlay: D.caregiver_overlay || [], items: D.ops_items || [], chk: (root.CHK && root.CHK.VIEW.data) || ST.ctx.chk }); ST.people = ST.who.map((c) => person(c, ST.ctx)); ST.light = (ST.lightCg || []).map((c) => Object.assign(person(c, ST.ctx), { light: true })); } render(toForm); }

  /* AxisCare is shared by the whole Hub (Cara, coverage, the calendar), so First 90 reads gently: one range at a time,
     a pause and one more try when AxisCare says "too many requests" (429), and the last read is kept for 30 minutes. */
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  async function visitsRange(start, end) {
    for (let attempt = 0; ; attempt++) {
      const { data: { session } } = await sb.auth.getSession();
      if (!session) throw new Error('sign in again');
      const r = await fetch(CONFIG.supabase_url + '/functions/v1/coverage-shifts', { method: 'POST',
        headers: { 'Authorization': 'Bearer ' + session.access_token, 'Content-Type': 'application/json' }, body: JSON.stringify({ live_schedule: true, start, end }) });
      const j = await r.json().catch(() => ({}));
      const busy = /\b429\b/.test(String(j.error || '')) || r.status === 429;
      if (busy && attempt < 2) { await wait(8000 * (attempt + 1)); continue; }
      if (busy) throw new Error('AxisCare is busy right now. Try again in a few minutes.');
      if (!r.ok || j.error) throw new Error(j.error || ('AxisCare read ' + r.status));
      if (j.partial) ST.partial = true;
      return j.rows || [];
    }
  }
  const CACHE = 'f90Visits';
  function cached(key) { try { const c = JSON.parse(root.sessionStorage.getItem(CACHE) || 'null'); return c && c.key === key && Date.now() - c.at < 30 * 60000 ? c.rows : null; } catch (e) { return null; } }
  function keep(key, rows) { try { root.sessionStorage.setItem(CACHE, JSON.stringify({ key, at: Date.now(), rows })); } catch (e) {} }
  async function load(force) {
    if (ST.loading || (!force && ST.people && Date.now() - ST.at < 30 * 60000)) { render(); return; }
    ST.loading = true; ST.err = ''; ST.partial = false; render();
    try {
      const D = get('DATA') || {}, today = chiYmd(Date.now());
      const who = cohort(D.caregivers, today);
      const earliest = who.reduce((m, c) => startOf(c) < m ? startOf(c) : m, today);
      /* past reads in 42-day steps back to the earliest approval, plus today and the next 13 days */
      const ranges = [[today, addDays(today, 13)]];
      for (let end = addDays(today, -1), i = 0; end >= earliest && i < MAX_BACK / WINDOW_DAYS; i++) {
        const start = addDays(end, -(WINDOW_DAYS - 1)); ranges.push([start < earliest ? earliest : start, end]); end = addDays(start, -1);
      }
      const key = ranges.map((x) => x.join('~')).join('|');
      const readAll = async () => { const hit = !force && cached(key); if (hit) return [hit];
        const out = []; for (const [a, b] of ranges) out.push(await visitsRange(a, b)); keep(key, [].concat(...out)); return out; };
      /* graduates kept on their record (f90_graduated) who are older than the visits read here: shown in the gallery only */
      const inWho = new Set(who.map((c) => String(c.axiscare_id)));
      const lightOv = (D.caregiver_overlay || []).filter((o) => o && o.f90_graduated && !inWho.has(String(o.axiscare_id || '')));
      const lightCg = lightOv.map((o) => (D.caregivers || []).find((c) => String(c.axiscare_id || '') === String(o.axiscare_id) && c.active !== false && !c.ended_at && !c.left_at)).filter(Boolean);
      const ids = who.map((c) => String(c.axiscare_id)).concat(lightCg.map((c) => String(c.axiscare_id)));
      const prof = ids.length ? sb.from('caregiver_profiles').select('axiscare_id,photo_path,photo_url,preferred_name,status').in('axiscare_id', ids).neq('status', 'withdrawn') : Promise.resolve({ data: [] });
      const prn = typeof prnLoad === 'function' ? prnLoad().catch(() => null) : Promise.resolve(null);
      const chk = root.CHK && !root.CHK.VIEW.data ? root.CHK.load().catch(() => null) : Promise.resolve(null);
      const kw = (async () => { try {
        const r = await sb.from('kind_words').select('id,quote,who,about,link,said_on,created_at').eq('status', 'kind').eq('about_role', 'caregiver').order('created_at', { ascending: false }).limit(500);
        if (r.error) return null;
        const tells = {}; try { const { data } = await sb.from('app_data').select('data').eq('key', 'kind_tells').maybeSingle(); (Array.isArray(data && data.data) ? data.data : []).forEach((x) => { if (x && x.id) tells[x.id] = x.tells || []; }); } catch (e) {}
        return { words: r.data || [], tells }; } catch (e) { return null; } })();
      const [visitSets, pr, pt, , kind] = await Promise.all([readAll(), prof, prn, chk, kw]);
      const seen = new Set(), visits = [];
      for (const set of visitSets) for (const v of set) { const k = v.visit_id || (v.caregiver_id + v.date + v.time); if (!seen.has(k)) { seen.add(k); visits.push(v); } }
      const profiles = {};
      for (const row of (pr && pr.data) || []) { const url = row.photo_path ? 'https://zngsgedlsxinbygwmxwn.supabase.co/storage/v1/object/public/caregiver-profiles/' + row.photo_path : (/^https:\/\//i.test(String(row.photo_url || '')) ? row.photo_url : '');
        profiles[String(row.axiscare_id)] = { photo: url, preferred_name: row.preferred_name || '' }; }
      const C = root.CHK;
      const ctx = { today, visits, avail: D.caregiver_availability || [], overlay: D.caregiver_overlay || [], profiles, prn: (pt && pt.tracks) || (get('PRN_T') || {}).tracks || [],
        chk: (C && C.VIEW.data) || {}, needsYou: C && C.needsYou, linkNeeds: C && C.linkNeeds, items: D.ops_items || [], kind };
      ST.people = who.map((c) => person(c, ctx)); ST.ctx = ctx; ST.who = who; ST.lightCg = lightCg;
      ST.light = lightCg.map((c) => Object.assign(person(c, ctx), { light: true }));
      setTimeout(stampGraduates, 0);
      ST.readFrom = earliest; ST.at = Date.now();
    } catch (e) { ST.err = (e && e.message) || String(e); }
    ST.loading = false; render();
  }
  /* GRADUATION (phase 3): the first time First 90 sees someone at day 90, it keeps a short record of their first 90 days on
     their caregiver record (f90_graduated), so the gallery remembers them after their visits are older than the 168 days
     read here. Written once per caregiver, read fresh first, nothing else on the record changes. Their journey (conversations,
     commitments, check-ins) is already kept where it was saved; open commitments stay on My Work. */
  let stamping = false; const tried = new Set();   /* each caregiver at most once per page load, saved or not */
  async function stampGraduates() {
    if (stamping || !T() || !(live() || isOwner()) || typeof persist !== 'function') return;
    stamping = true;
    try {
      for (const p of (ST.people || []).filter((x) => x.stage === 'graduated' && x.grad && !x.grad.stamped && !tried.has(x.ax) && !(x.status && x.status.state === 'withdrew'))) {
        tried.add(p.ax);
        const g = { day90: p.grad.day90, first_shift: p.grad.first_shift, waited: p.grad.waited, visits: p.grad.visits, hours: p.grad.hours, at: new Date().toISOString() };
        try { await T().saveOverlay(p.ax, (ov) => { if (!ov.f90_graduated) ov.f90_graduated = g; }); p.grad.stamped = true; }
        catch (e) { console.warn('First 90: graduation record not saved for ' + p.ax, e); }
      }
    } finally { stamping = false; }
  }
  function mount() { render(); load(false); }
  function pick(s) { ST.stage = s; ST.open = ''; render(); }
  function att() { ST.att = !ST.att; render(); }
  function open(ax) { ST.open = ax || ''; if (T() && T().F.open && T().F.open.ax !== ST.open) T().F.open = null; render(); try { document.getElementById('f90Mount').scrollIntoView({ block: 'start' }); } catch (e) {} }
  function talk(ax, kind) { ST.open = ax; if (T()) T().talk(ax, kind); else render(); }
  const findPerson = (ax) => (ST.people || []).find((p) => p.ax === String(ax)) || null;
  if (T()) T().hook(redraw, findPerson); else if (typeof document !== 'undefined') root.addEventListener && root.addEventListener('load', () => { if (T()) T().hook(redraw, findPerson); });
  /* the pill shows once settings have loaded (owners always, everyone once switched on) */
  /* settings and the signed-in person's roles arrive at different moments after sign-in, so keep checking (every 2 seconds,
     up to 2 minutes) until the pill should show; the tab also re-checks it every time it draws */
  if (typeof document !== 'undefined') { let tries = 0; const t = setInterval(() => { tries++; syncPill(); if (live() || isOwner() || tries > 60) clearInterval(t); }, 2000); }
  const api = { mount, load, render, redraw, pick, att, open, talk, person, cohort, action, ST, syncPill, profileHtml, profileDraw, goF90 };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.F90 = api;
})(typeof window !== 'undefined' ? window : globalThis);
