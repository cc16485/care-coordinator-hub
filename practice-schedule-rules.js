/* =====================================================================================================================
   PRACTICE SCHEDULE: the rules (Samantha 2026-12-18: a place for care coordinators to try schedule changes for one
   client without touching the real AxisCare schedule). practice-schedule.html draws the page; this file is only the
   arithmetic, so it can be tested without a browser (tests/practice-schedule-test.js).

   The week is Monday 12 AM to the next Monday 12 AM, as AxisCare's and payroll's is. A shift belongs to the day it
   STARTS; one that runs past midnight keeps going (end is more than 1440 minutes). Hours and checks count only the
   minutes inside the week: a Sunday night shift's hours after midnight belong to next week, and Monday morning starts
   with whatever AxisCare carries over from the Sunday night before (a "carry" shift: official, never part of a plan).
   AxisCare sometimes splits an overnight visit at midnight and sometimes does not; counting real minutes handles both.

   A shift: { id, day 0-6 (0 = Monday), start, end (minutes from that day's midnight, end > start), who (name, '' = open),
   who_id (AxisCare caregiver id, '' for someone not in AxisCare yet), carry (true = the part of the Sunday night before
   that runs into this Monday) }.
   Nothing here reads or writes anything.
   ===================================================================================================================== */
(function(root, factory){
  if(typeof module === 'object' && module.exports) module.exports = factory();
  else root.PSR = factory();
})(typeof self !== 'undefined' ? self : this, function(){
  'use strict';
  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const WEEK = 10080, DAY = 1440, LONG_STRETCH = 16 * 60, FULL_TIME = 40 * 60;
  const SLOTS = ['A', 'B', 'C'];
  /* where a whole plan stands, for the other coordinators */
  const STAGES = [['working', 'Being worked on'], ['ready', 'Ready to put in AxisCare'], ['done', 'Done, it is in AxisCare']];
  const stageOf = row => { const v = row && row.stage; return v === 'ready' || v === 'done' ? v : 'working'; };
  const stageLabel = k => (STAGES.find(x => x[0] === k) || STAGES[0])[1];
  const cleanNotes = t => String(t == null ? '' : t).replace(/\r\n?/g, '\n').slice(0, 4000);
  const STATUS = [['no', "Haven't asked yet"], ['wait', 'Asked, waiting for answer'], ['yes', 'Caregiver approved']];

  /* ── dates ───────────────────────────────────────────────────────────────────────────────────────────────── */
  const isYmd = s => /^\d{4}-\d\d-\d\d$/.test(String(s || ''));
  function addDays(ymd, n){ const d = new Date(ymd + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function dayDiff(a, b){ return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5); }
  /* the Monday of the week a date is in */
  function mondayOf(ymd){ const dow = new Date(ymd + 'T12:00:00Z').getUTCDay(); return addDays(ymd, -((dow + 6) % 7)); }
  function weekLabel(monday){
    const f = y => new Date(y + 'T12:00:00Z').toLocaleDateString('en-US', { month:'short', day:'numeric', timeZone:'UTC' });
    return f(monday) + ' to ' + f(addDays(monday, 6)) + ', ' + monday.slice(0, 4);
  }

  /* ── words ───────────────────────────────────────────────────────────────────────────────────────────────── */
  function clock(m){ m = ((m % DAY) + DAY) % DAY; const h = Math.floor(m / 60), mi = m % 60;
    return ((h % 12) || 12) + (mi ? ':' + String(mi).padStart(2, '0') : '') + (h < 12 ? ' AM' : ' PM'); }
  function span(s){ return clock(s.start) + ' to ' + clock(s.end) + (s.end > DAY ? ' next morning' : ''); }
  function hrs(min){ return String(Math.round(min / 60 * 100) / 100); }
  /* a stretch of the week in words: "Tuesday 8 PM to Wednesday 8 AM" */
  function when(a, b){
    const A = ((a % WEEK) + WEEK) % WEEK, B = ((b % WEEK) + WEEK) % WEEK;
    const d1 = Math.floor(A / DAY), d2 = Math.floor((B === 0 ? WEEK - 1 : B - 1) / DAY);
    return DAYS[d1] + ' ' + clock(A) + ' to ' + (d1 === d2 && b - a < DAY ? '' : DAYS[Math.floor(B / DAY) % 7] + ' ') + clock(B);
  }
  const hm = t => { const m = /^(\d{1,2}):(\d{2})/.exec(String(t || '')); return m ? (+m[1]) * 60 + (+m[2]) : null; };

  /* ── who ─────────────────────────────────────────────────────────────────────────────────────────────────── */
  /* one caregiver, however the shift names them: the AxisCare id when there is one, else the name */
  function whoKey(s){ return s && s.who_id ? 'id:' + s.who_id : (s && s.who ? 'n:' + String(s.who).trim().toLowerCase() : ''); }
  const byStart = (a, b) => a.day - b.day || a.start - b.start || a.end - b.end;
  function sorted(shifts){ return (shifts || []).slice().sort(byStart); }

  /* ── AxisCare's visits into shifts ───────────────────────────────────────────────────────────────────────── */
  /* rows: what coverage-shifts { live_schedule, start, end } returns, read from the Sunday BEFORE the week through its
     Sunday. Visits that start in the week are its shifts. A visit from the Sunday before that runs past midnight becomes
     a carry shift on Monday for the part inside the week. AxisCare gives an end TIME, so an end at or before the start
     is the next day (the same time is a 24-hour visit). */
  function fromVisits(rows, monday){
    const clients = {}, all = [];
    (rows || []).forEach((v, i) => {
      const day = dayDiff(monday, String(v.date || '').slice(0, 10)), s = hm(v.time), e = hm(v.end);
      if(!(day >= -1 && day <= 6) || s == null || e == null) return;
      const end = e > s ? e : e + DAY;
      if(day === -1 && end <= DAY) return;
      const cid = String(v.client_id || '');
      const sh = { id:String(v.visit_id || ('v' + day + '_' + s + '_' + i)), day:Math.max(day, 0), start:day === -1 ? 0 : s, end:day === -1 ? end - DAY : end,
        who:v.caregiver ? String(v.caregiver) : '', who_id:v.caregiver ? String(v.caregiver_id || '') : '',
        client_id:cid, client:String(v.client || '') };
      if(day === -1){ sh.carry = true; sh.id = 'carry_' + sh.id; }
      all.push(sh);
      const c = clients[cid] || (clients[cid] = { id:cid, name:sh.client, min:0 });
      c.min += inWeek(sh);
    });
    return { all, clients:Object.values(clients).sort((a, b) => a.name.localeCompare(b.name)) };
  }
  /* the minutes of a shift that fall inside the week */
  function inWeek(s){ return Math.max(0, Math.min(s.day * DAY + s.end, WEEK) - (s.day * DAY + s.start)); }
  /* a client's official week as plain shifts (no client fields), earliest first */
  function officialFor(all, clientId){
    return sorted((all || []).filter(s => s.client_id === String(clientId)).map(s => Object.assign({ id:s.id, day:s.day, start:s.start, end:s.end, who:s.who, who_id:s.who_id }, s.carry ? { carry:true } : {})));
  }
  function othersFor(all, clientId){ return (all || []).filter(s => s.client_id !== String(clientId) && s.who); }
  /* a fresh plan is a copy of the official week (the carry from the Sunday before stays official, outside the plan) */
  function freshPlan(official){ return { shifts:JSON.parse(JSON.stringify(sorted(official).filter(s => !s.carry))), told:{} }; }
  const carried = official => (official || []).filter(s => s.carry);
  /* a short fingerprint of a week, to tell "AxisCare changed since this plan was started" */
  function signature(shifts){ return sorted(shifts).map(s => [s.day, s.start, s.end, whoKey(s)].join('/')).join('|'); }
  /* the official visit a plan shift came from (the same AxisCare visit), or null for a shift added here */
  function officialOf(s, official){
    return (official || []).find(o => o.id === s.id) || null;
  }
  /* every one of a caregiver's shifts in a plan becomes open */
  function takeOff(plan, key){
    let n = 0;
    (plan.shifts || []).forEach(s => { if(whoKey(s) === key){ s.who = ''; s.who_id = ''; n++; } });
    return n;
  }
  function statusOf(plan, key){ const v = plan && plan.told ? plan.told[key] : ''; return v === 'wait' || v === 'yes' ? v : 'no'; }
  const statusLabel = k => (STATUS.find(x => x[0] === k) || STATUS[0])[1];

  /* ── the minute-by-minute picture of a week ──────────────────────────────────────────────────────────────── */
  function paint(shifts, test){
    const a = new Uint8Array(WEEK);
    (shifts || []).forEach(s => { if(test && !test(s)) return; const from = s.day * DAY + s.start, to = Math.min(s.day * DAY + s.end, WEEK);
      for(let i = Math.max(from, 0); i < to; i++){ if(a[i] < 255) a[i]++; } });
    return a;
  }
  /* the stretches where test is true, Monday 12 AM to the next Monday 12 AM */
  function runs(a, test){
    const out = []; let st = -1;
    for(let i = 0; i < WEEK; i++){ const on = test(a[i]); if(on && st < 0) st = i; if(!on && st >= 0){ out.push([st, i]); st = -1; } }
    if(st >= 0) out.push([st, WEEK]);
    return out;
  }
  const count = a => { let n = 0; for(let i = 0; i < WEEK; i++) if(a[i]) n++; return n; };
  const total = shifts => (shifts || []).reduce((t, s) => t + s.end - s.start, 0);
  const totalInWeek = shifts => (shifts || []).reduce((t, s) => t + inWeek(s), 0);
  /* a week is "around the clock" when the official schedule leaves two hours or less uncovered */
  function aroundTheClock(official){ return count(paint(official)) >= WEEK - 120; }

  /* ── everything the page shows about one plan ────────────────────────────────────────────────────────────── */
  /* plan, official: this client's shifts. others: every OTHER client's shifts that week that have a caregiver (for the
     hours across all clients and for "already with another client"). opts.aroundClock: every hour should be covered. */
  function check(planShifts, official, others, opts){
    /* Monday's carry from the Sunday before is official either way: it is added to whatever plan is being checked */
    planShifts = (planShifts || []).filter(s => !s.carry).concat(carried(official));
    const o = opts || {}, items = [], add = (level, code, text, extra) => items.push(Object.assign({ level, code, text }, extra || {}));
    const all = paint(planShifts), off = paint(official);
    if(o.aroundClock){
      runs(all, v => v === 0).forEach(([a, b]) => add('warn', 'gap', 'No one scheduled: ' + when(a, b) + ' (' + hrs(b - a) + ' h)', { from:a, to:b }));
    }else{
      const lost = new Uint8Array(WEEK); for(let i = 0; i < WEEK; i++) lost[i] = off[i] && !all[i] ? 1 : 0;
      runs(lost, v => v > 0).forEach(([a, b]) => add('warn', 'gap', 'Care in the official schedule with no shift here: ' + when(a, b) + ' (' + hrs(b - a) + ' h)', { from:a, to:b }));
    }
    runs(all, v => v > 1).forEach(([a, b]) => add('warn', 'overlap', 'Two shifts overlap: ' + when(a, b), { from:a, to:b }));
    const opens = sorted((planShifts || []).filter(s => !s.who));
    opens.forEach(s => add('heads', 'open', 'Open shift: ' + DAYS[s.day] + ' ' + span(s) + ' (' + hrs(s.end - s.start) + ' h)', { id:s.id }));

    /* one row per caregiver in the official week or the plan */
    const names = {}, order = [];
    const see = s => { const k = whoKey(s); if(!k) return; if(!names[k]){ names[k] = s.who; order.push(k); } };
    (official || []).forEach(see); (planShifts || []).forEach(see);
    const rows = order.map(key => {
      const name = names[key], is = s => whoKey(s) === key;
      const offP = paint(official, is), now = paint(planShifts, is), elseP = paint(others, is);
      const oMin = count(offP), nMin = count(now), otherMin = count(elseP);
      runs(now, v => v > 1).forEach(([a, b]) => add('warn', 'double', name + ' is on two shifts at once: ' + when(a, b), { who:key, from:a, to:b }));
      const clash = new Uint8Array(WEEK), together = new Uint8Array(WEEK);
      for(let i = 0; i < WEEK; i++){ clash[i] = now[i] && elseP[i] ? 1 : 0; together[i] = now[i] || elseP[i] ? 1 : 0; }
      runs(clash, v => v > 0).forEach(([a, b]) => {
        const where = [...new Set((others || []).filter(s => is(s) && overlaps(s, a, b)).map(s => s.client).filter(Boolean))];
        add('warn', 'elsewhere', name + ' is already with another client' + (where.length ? ' (' + where.join(', ') + ')' : '') + ': ' + when(a, b), { who:key, from:a, to:b });
      });
      const stretches = runs(now, v => v > 0);
      /* a stretch that began the Sunday night before is not a drive in this week */
      const cameIn = carried(official).some(is) ? 1 : 0, drives = rs => rs.length - (cameIn && rs.length && rs[0][0] === 0 ? 1 : 0);
      runs(together, v => v > 0).forEach(([a, b]) => { if(b - a > LONG_STRETCH && touches(now, a, b))
        add('heads', 'long', 'Long stretch for ' + name + ': ' + hrs(b - a) + ' h in a row, ' + when(a, b) + (touches(elseP, a, b) ? ' (counting other clients)' : ''), { who:key, from:a, to:b }); });
      const weekMin = nMin + otherMin;
      if(weekMin > FULL_TIME && nMin > 0) add('heads', 'over40', name + ' is over 40 hours this week across all clients: ' + hrs(weekMin) + ' h ('
        + hrs(nMin) + ' h here' + (otherMin ? ', ' + hrs(otherMin) + ' h with other clients' : '') + ', ' + hrs(weekMin - FULL_TIME) + ' h overtime)', { who:key, min:weekMin });
      const gain = new Uint8Array(WEEK), loss = new Uint8Array(WEEK);
      for(let i = 0; i < WEEK; i++){ gain[i] = now[i] && !offP[i] ? 1 : 0; loss[i] = offP[i] && !now[i] ? 1 : 0; }
      return { key, name, oMin, nMin, otherMin, weekMin, officialWeekMin:oMin + otherMin, trips:drives(stretches), oTrips:drives(runs(offP, v => v > 0)),
        gains:runs(gain, v => v > 0), losses:runs(loss, v => v > 0) };
    });
    return { items, rows, opens, openMin:totalInWeek(opens), covered:count(all), ok:!items.length,
      changed:rows.filter(r => r.gains.length || r.losses.length).sort((a, b) => a.name.localeCompare(b.name)) };
  }
  /* does a shift share any minute with the stretch a..b? */
  function overlaps(s, a, b){ return s.day * DAY + s.start < b && Math.min(s.day * DAY + s.end, WEEK) > a; }
  function touches(arr, a, b){ for(let i = a; i < b; i++) if(arr[((i % WEEK) + WEEK) % WEEK]) return true; return false; }

  /* ── the time pickers ────────────────────────────────────────────────────────────────────────────────────── */
  /* every quarter hour, 5 AM first, in 12-hour words */
  function timeOptions(){
    const out = [];
    for(let i = 0; i < 96; i++){ const m = (300 + i * 15) % DAY, h = Math.floor(m / 60);
      out.push({ value:m, label:((h % 12) || 12) + ':' + String(m % 60).padStart(2, '0') + (h < 12 ? ' AM' : ' PM') + (m === 0 ? ' (midnight)' : m === 720 ? ' (noon)' : '') }); }
    return out;
  }
  /* start and end times of day into a shift's minutes: an end at or before the start is the next day */
  function shiftTimes(startMin, endMin){ const s = ((startMin % DAY) + DAY) % DAY; let e = ((endMin % DAY) + DAY) % DAY; if(e <= s) e += DAY; return { start:s, end:e }; }

  /* a plan as the database keeps it: only the fields a shift has, tidy and bounded */
  function cleanPlan(plan){
    const shifts = sorted((plan.shifts || []).filter(s => !s.carry)).slice(0, 200).map(s => ({ id:String(s.id).slice(0, 60), day:Math.max(0, Math.min(6, s.day | 0)), start:s.start | 0, end:s.end | 0,
      who:String(s.who || '').slice(0, 80), who_id:String(s.who_id || '').slice(0, 40) }));
    const told = {}; Object.keys(plan.told || {}).slice(0, 200).forEach(k => { const v = plan.told[k]; if(v === 'wait' || v === 'yes') told[k.slice(0, 100)] = v; });
    return { shifts, told };
  }

  return { DAYS, WEEK, DAY, SLOTS, STATUS, STAGES, stageOf, stageLabel, cleanNotes, LONG_STRETCH, FULL_TIME, isYmd, addDays, dayDiff, mondayOf, weekLabel, clock, span, hrs, when, whoKey, sorted,
    fromVisits, inWeek, totalInWeek, carried, officialFor, othersFor, freshPlan, signature, officialOf, takeOff, statusOf, statusLabel, paint, runs, count, total, aroundTheClock,
    check, timeOptions, shiftTimes, cleanPlan };
});
