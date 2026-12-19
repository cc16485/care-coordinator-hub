/* =============================================================================
   growth-rules.js · the Growth Scoreboard and the Lost Hours alert (Samantha 2026-12-18: "Build it now")
   Pure functions, byte-identical in the Hub and the server (Staffing repo supabase/functions/_shared/growth-rules.js):
   the nightly growth-week job, the Growth tab (growth.html) and the tests use this one file. Nothing here reads a
   database, calls AxisCare, sends or changes anything.

   THE GOAL (her word 12-16, redone from the Dec 7-13 week): 1,000 client hours a week by the end of June 2027, from about
   562 in the week of Dec 7-13, 2026 (464 hourly + 7 live-in days x 14 hours = 562), so about +16 net hours every week. The goal line runs straight from the start week
   to the last full Monday-to-Sunday week of June 2027 (Jun 21-27). Every number is changeable in Settings
   (ops_settings.growth_goal), so nothing here needs a code change when she moves the goal.

   WHAT COUNTS AS A CLIENT HOUR (checked 2026-12-18 against the Monday payroll prep for Dec 7-13: 510.87 h with 39.7 h of
   office time = 471 hourly client hours, plus the live-in days):
     · an AxisCare visit that is not removed and has a real caregiver (not empty, not the "Canceled Shift" placeholder)
     · not the "Staff, Office" record (office time is not care)
     · a week that has ended counts verified or clocked visits only (a visit nobody clocked or verified is not billed):
       a verified visit counts AxisCare's own times, else the clock-in to clock-out; this week and next week count those
       where there are any and the scheduled time for the rest (what is on the books)
     · Dec 7-13, 2026 by this rule: 464.2 hourly hours (98 visits, 18 clients) + 7 live-in days (167.8 h) = 632. The
       payroll prep's 471 also held one 7-hour visit that was never clocked or verified; the 616 counted the 6 live-in
       days verified by Monday morning.
     · a live-in is AxisCare's "Daily" visit type (or a live-in service, or one visit of 20 hours or more). Its days are
       counted apart, and its hours are counted apart, never mixed into the hourly number.
   A LIVE-IN DAY COUNTS AS 14 HOURS toward client hours and the goal (HER WORD 12-19: 14 a day, replacing the 15 of
   12-18), never the about 24 hours the caregiver is there, so the coordinators never see more hours than are really
   billed. The worked hours AxisCare records (about 24 a day) are kept as live_in_hours for reference, never counted.
   The first start (616) counted 24 a day, then 569 at 15; it is now 562 at 14.
   The goal line compares against hourly + live-in days x 14 unless Settings says hourly only (basis 'hourly').

   THE FUNNEL for each week: new leads (Hub leads created that week, not spam or a duplicate), home visits held (a booked
   home visit whose time has passed that week, or a Home Visit record for that day), new client starts and their hours,
   hours added by clients who grew, hours lost (the Lost Hours rule below), other ups and downs (one-off cancellations,
   holidays, a visit moved to another week), and the net change from the week before. added - lost + other = net.

   LOST HOURS (one rule for the alert and the Scoreboard's lost number):
     · a client's normal = the median of their weekly hours in the 4 weeks before (only weeks since their first visit);
       only clients with at least 2 of those weeks with care and a normal of 3 hours or more are judged
     · a real drop = this week is down by at least 4 hours AND at least a quarter of their normal, AND the week after is
       down too (the week after can be what is scheduled), AND the new level is below the lowest of those normal weeks.
       One low week that bounces back is a holiday, a sick day or a one-off cancellation: it never fires. A client going
       back to their usual hours after extra holiday hours is not a drop. A drop is counted once, in its first week.
     · ended = AxisCare says the client is no longer Active (not Hospitalized) and nothing is scheduled; paused = no care
       this week and none the next (or AxisCare says Hospitalized); dropped = fewer hours than normal
     · the size of the drop = normal minus the new level (the week after's hours when known)
   Clients who grow are found the same way, upward.
   ============================================================================= */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GrowthRules = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var TZ = 'America/Chicago';
  var DROP_MIN_HOURS = 4, DROP_MIN_SHARE = 0.25, MIN_NORMAL = 3, NORMAL_WEEKS = 4, LIVE_IN_SPAN_H = 20, LIVE_IN_DAY_HOURS = 14;
  var GOAL_DEFAULTS = { start_week: '2026-12-07', start_hours: 562, goal_hours: 1000, goal_week: '2027-06-21', basis: 'all' };

  function s(v) { return String(v == null ? '' : v).trim(); }
  function r1(n) { return Math.round(n * 10) / 10; }
  function r2(n) { return Math.round(n * 100) / 100; }
  function rowsOf(v) { return Array.isArray(v) ? v : (v && typeof v === 'object') ? Object.keys(v).map(function (k) { return v[k]; }) : []; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymdUTC(t) { return t.getUTCFullYear() + '-' + pad(t.getUTCMonth() + 1) + '-' + pad(t.getUTCDate()); }
  function addDays(ymd, n) { var p = ymd.split('-').map(Number); return ymdUTC(new Date(Date.UTC(p[0], p[1] - 1, p[2] + n, 12))); }
  function weekday(ymd) { var p = ymd.split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2], 12)).getUTCDay(); }
  /** The Monday (YYYY-MM-DD) of the Monday-to-Sunday week holding this date. */
  function weekStart(ymd) { var w = weekday(ymd); return addDays(ymd, w === 0 ? -6 : 1 - w); }
  function weeksBetween(a, b) { var pa = a.split('-').map(Number), pb = b.split('-').map(Number);
    return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / (7 * 864e5)); }
  /** The Central calendar date of an instant (ISO string, ms, or Date). */
  var FMT = null;
  function centralYmd(at) {
    var t = at instanceof Date ? at : new Date(at);
    if (isNaN(t.getTime())) return '';
    if (!FMT) FMT = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
    return FMT.format(t);
  }
  var MONTHS = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
  /** A date the Hub wrote either as ISO or as "Thursday, December 10, 2026 10:00 AM" (Central): its Central date. */
  function dayOf(v) {
    var t = s(v); if (!t) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
    if (/^\d{4}-\d{2}-\d{2}T/.test(t)) return centralYmd(t);
    var m = t.match(/([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/);
    if (m && MONTHS[m[1].toLowerCase()]) return m[3] + '-' + pad(MONTHS[m[1].toLowerCase()]) + '-' + pad(Number(m[2]));
    return '';
  }

  /* ---------------- one AxisCare visit ---------------- */
  var PLACEHOLDER = /^(cancel+ed( shifts?)?|shifts? cancel+ed)$/i;
  function nameOf(p) { return [s(p && p.firstName), s(p && p.lastName)].filter(Boolean).join(' ').replace(/\s+/g, ' '); }
  function isOffice(c) { var n = [s(c && c.lastName), s(c && c.firstName)].join(' ').replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
    return /^(staff office|office staff|office)$/i.test(n); }
  function when(v) { var t = s(v); return t ? Date.parse(/T/.test(t) ? t : t.replace(' ', 'T')) : NaN; }
  /** "Jane D." (first name, last initial): all the scoreboard and the alert ever keep of a client's name. */
  function shortName(c) { var f = s(c && (c.goesBy || c.firstName)), l = s(c && c.lastName); return (f + (l ? ' ' + l[0].toUpperCase() + '.' : '')).trim(); }
  /**
   * One AxisCare visit -> what it adds to a week, or null when it does not count.
   * closed = the week has ended (clocked time only); otherwise clocked time where there is one, else the scheduled time.
   */
  function visitHours(v, closed) {
    if (!v || v.removed === true || s(v.removed) === 'true') return null;
    var cg = v.caregiver && v.caregiver.id != null ? v.caregiver : null;
    if (!cg || PLACEHOLDER.test(nameOf(cg))) return null;
    if (isOffice(v.client)) return null;
    var st = s(v.scheduledStartDate || v.startDate), en = s(v.scheduledEndDate || v.endDate);
    var ci = when(v.clockIn && v.clockIn.time), co = when(v.clockOut && v.clockOut.time);
    var clocked = isFinite(ci) && isFinite(co) && co > ci;
    var sched = isFinite(when(st)) && isFinite(when(en)) ? when(en) - when(st) : 0;
    /* a verified visit counts AxisCare's own times (startDate/endDate: the clocked times as the office fixed them) */
    var verified = v.verified === true || s(v.verified) === 'true';
    var act = isFinite(when(v.startDate)) && isFinite(when(v.endDate)) ? when(v.endDate) - when(v.startDate) : 0;
    if (closed && !clocked && !(verified && act > 0)) return null;
    var span = verified && act > 0 ? act : clocked ? co - ci : sched;
    if (!(span > 0)) return null;
    var svc = v.service || {};
    var svcText = [svc.name, svc.code, svc.description, typeof v.service === 'string' ? v.service : ''].map(s).join(' ');
    var liveIn = /^daily$/i.test(s(v.type)) || /live-?\s?in/i.test(svcText) || Math.max(span, sched) >= LIVE_IN_SPAN_H * 36e5;
    return { date: st.slice(0, 10), client_id: v.client && v.client.id != null ? s(v.client.id) : '', name: shortName(v.client),
             hours: r2(span / 36e5), live_in: liveIn, clocked: clocked };
  }

  /**
   * One Monday-to-Sunday week of AxisCare visits -> the stored week.
   * { id: Monday, week: Monday, closed, hourly, live_in_days, live_in_hours, clients: { axId: { h, d, dh, n } }, visits }
   *   h = hourly hours, d = live-in days, dh = live-in hours, n = "Jane D."
   */
  function summarizeWeek(raw, monday, closed) {
    var end = addDays(monday, 6), out = { id: monday, week: monday, closed: !!closed, hourly: 0, live_in_days: 0, live_in_hours: 0, clients: {}, visits: 0 };
    rowsOf(raw).forEach(function (v) {
      var x = visitHours(v, closed); if (!x || !x.client_id) return;
      if (x.date && (x.date < monday || x.date > end)) return;
      var c = out.clients[x.client_id] || (out.clients[x.client_id] = { h: 0, d: 0, dh: 0, n: x.name });
      out.visits++;
      if (x.live_in) { c.d += 1; c.dh = r2(c.dh + x.hours); out.live_in_days += 1; out.live_in_hours = r2(out.live_in_hours + x.hours); }
      else { c.h = r2(c.h + x.hours); out.hourly = r2(out.hourly + x.hours); }
    });
    out.hourly = r1(out.hourly); out.live_in_hours = r1(out.live_in_hours);
    return out;
  }

  /* ---------------- the goal ---------------- */
  function goalOf(settings) {
    var g = (settings && settings.growth_goal) || {}, o = {};
    Object.keys(GOAL_DEFAULTS).forEach(function (k) { o[k] = g[k] != null && g[k] !== '' ? g[k] : GOAL_DEFAULTS[k]; });
    o.start_week = weekStart(s(o.start_week)); o.goal_week = weekStart(s(o.goal_week));
    o.start_hours = Number(o.start_hours); o.goal_hours = Number(o.goal_hours);
    o.basis = o.basis === 'hourly' ? 'hourly' : 'all';
    var n = weeksBetween(o.start_week, o.goal_week);
    o.per_week = n > 0 ? r1((o.goal_hours - o.start_hours) / n) : 0;
    return o;
  }
  /** The goal line's number for a week (straight line; flat before the start and after the goal week). */
  function target(monday, goal) {
    var n = weeksBetween(goal.start_week, goal.goal_week), k = weeksBetween(goal.start_week, weekStart(monday));
    if (n <= 0) return goal.goal_hours;
    k = Math.max(0, Math.min(n, k));
    return Math.round(goal.start_hours + (goal.goal_hours - goal.start_hours) * k / n);
  }
  /** A week's number on the goal's basis. */
  function total(w, basis) { return w ? r1(Number(w.hourly || 0) + (basis === 'hourly' ? 0 : Number(w.live_in_days || 0) * LIVE_IN_DAY_HOURS)) : 0; }
  function clientHours(c, basis) { return c ? Number(c.h || 0) + (basis === 'hourly' ? 0 : Number(c.d || 0) * LIVE_IN_DAY_HOURS) : 0; }

  /* ---------------- client moves (new, grew, dropped, paused, ended) ---------------- */
  function median(xs) { var a = xs.slice().sort(function (x, y) { return x - y; }), m = a.length >> 1; return a.length ? (a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2) : 0; }
  /** AxisCare status label -> 'active' | 'paused' | 'ended' | '' (not known). */
  function statusKind(label) { var t = s(label).toLowerCase(); if (!t) return ''; if (t === 'active') return 'active'; if (/hospital/.test(t)) return 'paused'; return 'ended'; }

  /**
   * What moved in week i. weeks = stored weeks sorted oldest first (one per Monday; missing Mondays count as no care).
   * statuses = { axId: AxisCare status label } (client_status_log 'latest'). Returns a list of
   * { client_id, name, kind: new|grew|dropped|paused|ended, normal, now, next, level, hours (+added / lost) }.
   */
  function movesAt(weeks, i, opts) {
    opts = opts || {};
    var basis = opts.basis === 'hourly' ? 'hourly' : 'all', statuses = opts.statuses || {};
    var byMon = {}; weeks.forEach(function (w) { byMon[w.week] = w; });
    var wk = weeks[i]; if (!wk) return [];
    var mon = wk.week, first = weeks[0].week, next = byMon[addDays(mon, 7)] || null;
    var hist = [1, 2, 3, 4].map(function (k) { return byMon[addDays(mon, -7 * k)] || null; });
    if (weeksBetween(first, mon) < 2) return [];   // too little history to judge anyone
    var ids = {};
    [wk, next, byMon[addDays(mon, -7)]].concat(hist).forEach(function (w) { if (w) Object.keys(w.clients || {}).forEach(function (id) { ids[id] = 1; }); });
    var firstSeen = {};
    weeks.forEach(function (w) { Object.keys(w.clients || {}).forEach(function (id) { if (clientHours(w.clients[id], basis) > 0 && !firstSeen[id]) firstSeen[id] = w.week; }); });
    var out = [];
    Object.keys(ids).forEach(function (id) {
      var h = clientHours(wk.clients[id], basis), h1 = next ? clientHours(next.clients[id], basis) : null;
      var name = ((wk.clients[id] || (next && next.clients[id]) || {}).n) || '';
      hist.forEach(function (w) { if (!name && w && w.clients[id]) name = w.clients[id].n; });
      var kindNow = statusKind(statuses[id]);
      if (h > 0 && firstSeen[id] === mon) {
        out.push({ client_id: id, name: name, kind: 'new', normal: 0, now: r1(h), next: h1 == null ? null : r1(h1), level: r1(Math.max(h, h1 || 0)), hours: r1(Math.max(h, h1 || 0)) });
        return;
      }
      var past = hist.filter(function (w) { return w && firstSeen[id] && w.week >= firstSeen[id]; }).map(function (w) { return clientHours(w.clients[id], basis); });
      if (past.filter(function (x) { return x > 0; }).length < 2) return;
      var normal = median(past); if (normal < MIN_NORMAL) return;
      var T = Math.max(DROP_MIN_HOURS, DROP_MIN_SHARE * normal);
      var prev = hist[0] ? clientHours(hist[0].clients[id], basis) : 0;
      var low = function (x) { return x <= normal - T; }, high = function (x) { return x >= normal + T; };
      var pos = past.filter(function (x) { return x > 0; }), floor = Math.min.apply(null, pos), ceil = Math.max.apply(null, pos);
      if (low(h) && !low(prev)) {
        var gone = kindNow === 'ended' && !(h1 > 0);
        if (!gone && !(h1 != null && low(h1))) return;           // one low week that bounces back: holiday or one-off
        var level = h1 != null ? h1 : h;
        if (!gone && level > 0 && level >= floor - 1) return;    // back to their usual after extra hours ended: not a loss
        var kind = gone ? 'ended' : (h === 0 && !(h1 > 0)) || kindNow === 'paused' ? 'paused' : 'dropped';
        if (kind === 'ended' || kind === 'paused') level = 0;
        out.push({ client_id: id, name: name, kind: kind, normal: r1(normal), now: r1(h), next: h1 == null ? null : r1(h1), level: r1(level), hours: r1(normal - level) });
      } else if (high(h) && !high(prev) && (h1 == null || high(h1))) {
        var lv = h1 != null ? Math.min(h, h1) : h;
        if (lv <= ceil + 1) return;                              // back up to a level they already had: not growth
        out.push({ client_id: id, name: name, kind: 'grew', normal: r1(normal), now: r1(h), next: h1 == null ? null : r1(h1), level: r1(lv), hours: r1(lv - normal) });
      }
    });
    return out.sort(function (a, b) { return b.hours - a.hours; });
  }

  /** The save step Mary is handed with each lost-hours alert. */
  function saveStep(m) {
    if (m.kind === 'ended') return 'Call the family this week. Ask how things are going and what changed, and whether a lighter schedule (fewer days or shorter visits) would let care continue.';
    if (m.kind === 'paused') return 'Call the family. Ask when they expect care to start again, offer to keep the same caregiver ready, and set a date to check back.';
    return 'Call the family. Ask what changed, then offer a different schedule (other days, shorter or longer visits) before the hours go.';
  }
  function alertText(m) {
    var what = m.kind === 'ended' ? 'care ended' : m.kind === 'paused' ? 'care paused' : 'hours dropped';
    return m.name + ': ' + what + ', ' + m.normal + ' hours a week down to ' + m.level + ' (' + m.hours + ' hours lost a week).';
  }

  /* ---------------- leads and home visits ---------------- */
  function inWeek(day, monday) { return !!day && day >= monday && day <= addDays(monday, 6); }
  function countLeads(leads, monday) {
    return rowsOf(leads).filter(function (l) { return l && !l.spam && !l.duplicate_of && inWeek(dayOf(l.created_at), monday); }).length;
  }
  /** Home visits held that week: a Home Visit record's day, or a booked time that has passed (one per lead). */
  function countHomeVisits(leads, assessments, monday, todayYmd) {
    var seen = {}, n = 0;
    rowsOf(assessments).forEach(function (a) {
      var d = dayOf(a && (a.visit_date || a.created_at));
      if (inWeek(d, monday) && d <= todayYmd) { var k = s(a.lead_id) || ('a:' + s(a.id)); if (!seen[k]) { seen[k] = 1; n++; } }
    });
    rowsOf(leads).forEach(function (l) {
      if (!l || l.spam || l.duplicate_of) return;
      var d = dayOf(l.assessment_at);
      if (inWeek(d, monday) && d <= todayYmd && !seen[s(l.id)]) { seen[s(l.id)] = 1; n++; }
    });
    return n;
  }

  /**
   * The scoreboard: one row per stored week (oldest first), with the funnel.
   * input = { weeks, settings, leads, assessments, statuses, today }  (today = YYYY-MM-DD Central)
   */
  function scoreboard(input) {
    var goal = goalOf(input.settings), basis = goal.basis, today = input.today;
    var weeks = rowsOf(input.weeks).filter(function (w) { return w && /^\d{4}-\d{2}-\d{2}$/.test(s(w.week)); })
      .sort(function (a, b) { return a.week < b.week ? -1 : 1; });
    var rows = weeks.map(function (w, i) {
      var moves = movesAt(weeks, i, { basis: basis, statuses: input.statuses });
      var sum = function (k) { return r1(moves.filter(function (m) { return k.indexOf(m.kind) > -1; }).reduce(function (t, m) { return t + m.hours; }, 0)); };
      var prev = weeks[i - 1] && weeks[i - 1].week === addDays(w.week, -7) ? weeks[i - 1] : null;
      var tot = total(w, basis), tgt = target(w.week, goal);
      var added = r1(sum(['new']) + sum(['grew'])), lost = sum(['dropped', 'paused', 'ended']);
      var net = prev ? r1(tot - total(prev, basis)) : null;
      return {
        week: w.week, closed: !!w.closed, current: inWeek(today, w.week),
        hourly: r1(w.hourly || 0), live_in_days: w.live_in_days || 0, live_in_hours: r1(w.live_in_hours || 0), total: tot,
        target: tgt, vs_goal: r1(tot - tgt),
        leads: countLeads(input.leads, w.week), home_visits: countHomeVisits(input.leads, input.assessments, w.week, today),
        starts: moves.filter(function (m) { return m.kind === 'new'; }).length, start_hours: sum(['new']), grew_hours: sum(['grew']),
        added: added, lost: lost, net: net, other: net == null ? null : r1(net - added + lost), moves: moves,
      };
    });
    return { goal: goal, rows: rows };
  }

  /**
   * The Lost Hours alerts to raise now: drops found in the last ended week (checked against this week, worked plus
   * scheduled) and in this week (checked against next week's schedule), not already raised for the same client in the
   * 3 weeks around it. raised = the growth_lost_hours list. Returns new items for that list.
   */
  function newAlerts(weeks, raised, opts) {
    opts = opts || {};
    var sorted = rowsOf(weeks).slice().sort(function (a, b) { return a.week < b.week ? -1 : 1; });
    var thisMon = weekStart(opts.today), out = [], seen = {};
    [addDays(thisMon, -7), thisMon].forEach(function (mon) {
      var i = sorted.findIndex(function (w) { return w.week === mon; }); if (i < 0) return;
      movesAt(sorted, i, opts).filter(function (m) { return m.kind === 'dropped' || m.kind === 'paused' || m.kind === 'ended'; }).forEach(function (m) {
        if (seen[m.client_id]) return;
        var dup = rowsOf(raised).some(function (r) { return r && s(r.client_id) === m.client_id && Math.abs(weeksBetween(s(r.week), mon)) <= 3; });
        if (dup) return;
        seen[m.client_id] = 1;
        out.push({ id: 'lh_' + m.client_id + '_' + mon, client_id: m.client_id, name: m.name, week: mon, kind: m.kind,
                   normal: m.normal, level: m.level, lost: m.hours, text: alertText(m), save_step: saveStep(m),
                   for_whom: 'Mary', task_made_at: null });
      });
    });
    return out;
  }

  return { GOAL_DEFAULTS: GOAL_DEFAULTS, LIVE_IN_DAY_HOURS: LIVE_IN_DAY_HOURS, DROP_MIN_HOURS: DROP_MIN_HOURS, DROP_MIN_SHARE: DROP_MIN_SHARE, MIN_NORMAL: MIN_NORMAL,
           addDays: addDays, weekStart: weekStart, weeksBetween: weeksBetween, centralYmd: centralYmd, dayOf: dayOf,
           visitHours: visitHours, summarizeWeek: summarizeWeek, goalOf: goalOf, target: target, total: total,
           movesAt: movesAt, statusKind: statusKind, saveStep: saveStep, alertText: alertText,
           countLeads: countLeads, countHomeVisits: countHomeVisits, scoreboard: scoreboard, newAlerts: newAlerts };
});
