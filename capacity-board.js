/* =====================================================================================================================
   CAPACITY BOARD (Recruit & Onboard > Ongoing openings; Samantha 2026-12-18, "Build it now", growth to 1,000 billed hours
   a week by the end of June 2027). It answers one question for the office: "If a family wants 20 hours a week starting
   next week, can we staff it, and with whom?"
     · per active caregiver: the hours they want each week against the hours AxisCare has them on this week and next,
       so the room left is plain; grouped or narrowed by care level, town and time of day
     · on top: room next week by level, the hours to hire for (the Ongoing openings below) and the open visits next week
     · where open need is bigger than the room, which kind of caregiver to hire
     · a quick check: hours a week, level, time of day, town -> who has room for it
   NOTHING NEW IS STORED OR FETCHED FROM ANYWHERE NEW:
     · the schedule is the same 5-week AxisCare read the Ongoing openings list below makes (axiscare-open-shifts mode
       'ongoing'), read once and shared, so AxisCare is not asked twice
     · who is active, their level (Level classes, same rule as _shared/care-level.ts), town and PRN class: the AxisCare
       caregiver census (caregiver-census-report); client levels and towns: the AxisCare client census (client-census-report)
     · hours wanted and the days and times they can work: the Hub's caregiver_availability (Step 1 and the availability
       page). AxisCare's Preferred Weekly Hours is not in AxisCare's API, so it cannot be read here (see the PR).
   PRN caregivers are shown but never counted as room: they pick up as they like, and the office never pushes them.
   Read only. Scheduling stays in AxisCare. Behind ops_settings.capacity_board_live, or an owner's own preview.
   ===================================================================================================================== */
(function(root){
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
  const get = n => { try{ return (0, eval)(n); }catch(e){ return undefined; } };
  const KEY = 'capBoard';
  const ST = { caregivers:null, clients:null, loading:false, err:'', at:0, f:{ level:'all', time:'any', town:'', group:'level' }, ask:{ hours:20, level:1, time:'any', town:'' } };
  const r1 = n => Math.round(n * 10) / 10;
  const dayMs = d => Date.parse(String(d) + 'T00:00:00Z');
  const iso = ms => new Date(ms).toISOString().slice(0, 10);
  const DKEY = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const TIMES = [['days', 'Days', 'weekdays, morning and afternoon'], ['evenings', 'Evenings', ''], ['overnights', 'Overnights', ''], ['weekends', 'Weekends', 'Saturday and Sunday']];
  const TWORD = { days:'weekday days', evenings:'evenings', overnights:'overnights', weekends:'weekends' };

  /* ---------- the switch ---------- */
  function live(settings){ return !!(settings && settings.capacity_board_live === true); }
  function preview(){ try{ return root.localStorage.getItem(KEY) === '1'; }catch(e){ return false; } }
  function setPreview(on){ try{ if(on) root.localStorage.setItem(KEY, '1'); else root.localStorage.removeItem(KEY); }catch(e){} }
  const isOwner = () => { try{ return typeof get('ccIsOwner') === 'function' && !!get('ccIsOwner')(); }catch(e){ return false; } };
  const settings = () => { const d = get('DATA'); return (d && d.ops_settings) || {}; };
  function showing(){ return live(settings()) || (isOwner() && preview()); }

  /* ---------- pure parts (the node test feeds them made-up people) ---------- */
  /* same rule as cgdLevelOf in index.html and _shared/care-level.ts: the highest Level class wins */
  function levelOf(classes){
    let best = null;
    for(const t of (classes || [])){ const m = String(t).toLowerCase().match(/level\s*([123])/);
      const lv = m ? +m[1] : /complex|advanced\s*care/i.test(t) ? 3 : /personal\s*care/i.test(t) ? 2 : /wellness/i.test(t) ? 1 : null;
      if(lv != null && (best == null || lv > best)) best = lv; }
    return best;
  }
  const isPrnClass = classes => (classes || []).some(x => /\bprn\b/i.test(String(x)));
  /* a shift's time of day: Saturday or Sunday = weekends; else by start time */
  function timeOf(dow, band){ return dow === 0 || dow === 6 ? 'weekends' : band === 'overnight' ? 'overnights' : band === 'evening' ? 'evenings' : 'days'; }
  function bandOf(h24){ const h = Number(String(h24 || '').slice(0, 2)); return !Number.isFinite(h) ? '' : h < 5 ? 'overnight' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : h < 22 ? 'evening' : 'overnight'; }
  /* when a caregiver said they can work ({mon:['morning'], ...}) as the four times of day */
  function timesFrom(windows){
    const out = { days:false, evenings:false, overnights:false, weekends:false }; let any = false;
    for(const d of DKEY){ const bs = (windows && windows[d]) || []; if(!bs.length) continue; any = true;
      if(d === 'sat' || d === 'sun'){ out.weekends = true; continue; }
      if(bs.includes('morning') || bs.includes('afternoon')) out.days = true;
      if(bs.includes('evening')) out.evenings = true;
      if(bs.includes('overnight')) out.overnights = true; }
    return any ? out : null;
  }
  /* the weeks run Monday to Sunday */
  function weeksFrom(today){
    const t = dayMs(today), dow = new Date(t).getUTCDay(), mon = t - ((dow + 6) % 7) * 864e5;
    return { thisStart:iso(mon), thisEnd:iso(mon + 6 * 864e5), nextStart:iso(mon + 7 * 864e5), nextEnd:iso(mon + 13 * 864e5), today };
  }
  const nameOf = g => ((g.goes_by || g.first || '') + ' ' + (g.last || '')).trim() || ('Caregiver #' + g.id);

  /* model({ visits, today, caregivers, avail, clients, prnIds, need }) -> people, totals, need, hire advice.
     need = the Ongoing openings rows (RON.model(...).needRows): regular weekly shifts nobody has for good. */
  function model(o){
    const W = weeksFrom(o.today), prn = o.prnIds instanceof Set ? o.prnIds : new Set((o.prnIds || []).map(String));
    const av = new Map(); for(const a of (o.avail || [])) if(a && a.axiscare_id != null) av.set(String(a.axiscare_id), a);
    const cls = new Map(); for(const c of (o.clients || [])) if(c && c.id != null) cls.set(String(c.id), c);
    const sched = new Map(), bump = (id, k, h) => { let s = sched.get(id); if(!s){ s = { thisWk:0, nextWk:0 }; sched.set(id, s); } s[k] += h; };
    let openNext = 0; const openNextBy = { 1:0, 2:0, 3:0, none:0 };
    for(const v of (o.visits || [])){
      if(!v || !v.date) continue; const h = Number(v.hours) || 0;
      const k = v.date >= W.thisStart && v.date <= W.thisEnd ? 'thisWk' : v.date >= W.nextStart && v.date <= W.nextEnd ? 'nextWk' : '';
      if(!k) continue;
      if(v.caregiver_id) bump(String(v.caregiver_id), k, h);
      else if(k === 'nextWk'){ openNext += h; const lv = levelOf((cls.get(String(v.client_id)) || {}).classes); openNextBy[lv || 'none'] += h; }
    }
    const people = (o.caregivers || []).filter(g => g && g.active === true).map(g => {
      const id = String(g.id), a = av.get(id) || null, s = sched.get(id) || { thisWk:0, nextWk:0 };
      const want = a && Number(a.target_hours) > 0 ? Number(a.target_hours) : null;
      const isPrn = prn.has(id) || isPrnClass(g.classes);
      return { id, name:nameOf(g), town:String(g.city || '').trim(), level:levelOf(g.classes), prn:isPrn, want,
        wantAt:a ? String(a.updated_at || '').slice(0, 10) : '', times:a ? timesFrom(a.windows) : null, windows:a ? a.windows || null : null,
        thisWk:r1(s.thisWk), nextWk:r1(s.nextWk), room:(want == null || isPrn) ? null : Math.max(0, r1(want - s.nextWk)), over:want != null && !isPrn && s.nextWk > want ? r1(s.nextWk - want) : 0 };
    }).sort((x, y) => (y.room ?? -1) - (x.room ?? -1) || x.name.localeCompare(y.name));
    const counted = people.filter(p => p.room != null);
    const roomBy = { 1:0, 2:0, 3:0, none:0 }; counted.forEach(p => { roomBy[p.level || 'none'] = r1(roomBy[p.level || 'none'] + p.room); });
    const roomTime = {}; TIMES.forEach(([t]) => { roomTime[t] = r1(counted.filter(p => p.times && p.times[t]).reduce((s, p) => s + p.room, 0)); });

    /* the regular weekly need, by the client's level and by time of day */
    const needBy = { 1:0, 2:0, 3:0, none:0 }, needTime = { days:0, evenings:0, overnights:0, weekends:0 }, needLvTime = { 1:{}, 2:{}, 3:{}, none:{} };
    const needTown = {};
    for(const r of (o.need || [])){
      const c = cls.get(String(r.client_id)) || {}, lv = levelOf(c.classes) || 'none', band = r.band || bandOf(r.start24);
      for(const d of (r.dows || [])){
        const h = Number(r.hours) || 0, t = timeOf(d, band);
        needBy[lv] = r1(needBy[lv] + h); needTime[t] = r1(needTime[t] + h); needLvTime[lv][t] = r1((needLvTime[lv][t] || 0) + h);
        const town = String(c.city || '').trim() || 'Town not set'; needTown[town] = r1((needTown[town] || 0) + h);
      }
    }
    const needTotal = r1(needBy[1] + needBy[2] + needBy[3] + needBy.none);

    /* who can fill what: "that level and up" (a Level 3 caregiver can take a Level 1, 2 or 3 shift). Fill the hardest need
       first from the narrowest pool: Level 3 need from Level 3 room, then Level 2 from what Level 2 and 3 have left, then
       Level 1 and level-not-set from everyone's room left. What is left over is the shortfall. */
    const left = { 1:roomBy[1] + roomBy.none, 2:roomBy[2], 3:roomBy[3] };
    const take = (lvls, h) => { let need = h; for(const l of lvls){ const t = Math.min(left[l], need); left[l] -= t; need -= t; } return r1(need); };
    const short = { 3:take([3], needBy[3]), 2:take([2, 3], needBy[2]), 1:take([1, 2, 3], needBy[1] + needBy.none) };
    const hire = [];
    for(const lv of [3, 2, 1]){
      if(short[lv] <= 0) continue;
      const lt = lv === 1 ? sumTimes(needLvTime[1], needLvTime.none) : needLvTime[lv];
      const when = Object.keys(lt).filter(t => lt[t] > 0).sort((a, b) => lt[b] - lt[a]).map(t => TWORD[t]);
      hire.push({ level:lv, hours:short[lv], when, ft:short[lv] >= 30 });
    }
    /* time of day the room cannot reach, whatever the level */
    const timeShort = TIMES.map(([t]) => ({ time:t, need:needTime[t], room:roomTime[t], short:r1(Math.max(0, needTime[t] - roomTime[t])) })).filter(x => x.short > 0);

    return { weeks:W, people, totals:{ room:r1(counted.reduce((s, p) => s + p.room, 0)), roomBy, roomTime, active:people.length,
        prn:people.filter(p => p.prn).length, unknown:people.filter(p => !p.prn && p.want == null).length, counted:counted.length,
        withRoom:counted.filter(p => p.room > 0).length, openNext:r1(openNext), openNextBy:mapR1(openNextBy) },
      need:{ total:needTotal, byLevel:needBy, byTime:needTime, byTown:needTown }, short, hire, timeShort };
  }
  function sumTimes(a, b){ const o = Object.assign({}, a); for(const k in b) o[k] = r1((o[k] || 0) + b[k]); return o; }
  function mapR1(o){ const x = {}; for(const k in o) x[k] = r1(o[k]); return x; }

  /* the quick check: "hours a week at this level, this time, this town: who has room?" PRN is never offered. */
  function canStaff(people, q){
    const hours = Number(q.hours) || 0, lv = Number(q.level) || 1;
    const fits = (people || []).filter(p => !p.prn && p.room > 0 && (p.level || 1) >= lv
      && (!q.time || q.time === 'any' || (p.times && p.times[q.time]))
      && (!q.town || p.town.toLowerCase() === String(q.town).toLowerCase()))
      .sort((a, b) => b.room - a.room || a.name.localeCompare(b.name));
    const total = r1(fits.reduce((s, p) => s + p.room, 0)), one = fits.find(p => p.room >= hours) || null;
    let pick = [], got = 0; if(!one) for(const p of fits){ if(got >= hours) break; pick.push(p); got = r1(got + p.room); }
    return { hours, level:lv, fits, total, one, pick:one ? [one] : pick, answer:!hours ? 'none' : one ? 'one' : total >= hours ? 'split' : 'short', missing:r1(Math.max(0, hours - total)) };
  }

  /* ---------- loading (shares the Ongoing openings read) ---------- */
  const ron = () => { const R = get('RON'); return R && R._st ? R : null; };
  async function loadExtra(force){
    if(ST.loading) return; if(!force && ST.caregivers && ST.clients && Date.now() - ST.at < 10 * 60 * 1000) return;
    ST.loading = true; ST.err = ''; draw();
    try{
      /* one after the other, after the visit read: AxisCare refuses bursts (12-17) */
      const cg = await get('cgdCensus')(); if(!cg || !Array.isArray(cg.caregivers)) throw new Error('the AxisCare caregiver list did not come back');
      const cl = typeof get('clCensusLoad') === 'function' ? await get('clCensusLoad')() : null;
      ST.caregivers = cg.caregivers; ST.clients = (cl && Array.isArray(cl.clients)) ? cl.clients : []; ST.clientsOk = !!(cl && Array.isArray(cl.clients)); ST.at = Date.now();
    }catch(e){ ST.err = e.message || String(e); }
    ST.loading = false; draw();
  }

  /* ---------- drawing ---------- */
  const h = n => (n == null ? '?' : r1(n)) + ' h';
  const LV = l => l ? 'Level ' + l : 'Level not set';
  function fmtD(d){ try{ return new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month:'short', day:'numeric', timeZone:'UTC' }); }catch(e){ return d; } }
  function availWords(w){
    const O = get('OAV'); try{ const s = O && O.availWords ? O.availWords(w) : ''; if(s) return s; }catch(e){}
    const t = timesFrom(w); return t ? TIMES.filter(([k]) => t[k]).map(([, l]) => l).join(', ') : '';
  }
  function chip(group, val, label, cur){ return '<button class="cap-chip' + (cur === val ? ' on' : '') + '" onclick="CAP.set(\'' + group + '\',\'' + val + '\')">' + esc(label) + '</button>'; }
  function filtered(people){
    const f = ST.f;
    return people.filter(p => (f.level === 'all' || (f.level === '1' ? p.level === 1 : f.level === '2' ? (p.level || 0) >= 2 : p.level === 3))
      && (f.time === 'any' || (p.times && p.times[f.time])) && (!f.town || p.town === f.town));
  }
  function rowHTML(p){
    const room = p.prn ? '<span class="cap-tag cap-prn">PRN, not counted</span>' : p.want == null ? '<span class="cap-tag cap-unk">wants: not on file</span>'
      : p.room > 0 ? '<b class="cap-room">' + h(p.room) + '</b>' : p.over ? '<span class="cap-tag cap-over">' + h(p.over) + ' over</span>' : '<span class="cap-tag cap-full">full</span>';
    const aw = p.windows ? availWords(p.windows) : '';
    return '<tr><td><b>' + esc(p.name) + '</b><div class="cap-sub">' + esc(LV(p.level)) + (p.town ? ' · ' + esc(p.town) : '') + '</div></td>'
      + '<td class="cap-n">' + (p.want == null ? '<span class="cap-dim">?</span>' : h(p.want)) + (p.wantAt ? '<div class="cap-sub">said ' + esc(fmtD(p.wantAt)) + '</div>' : '') + '</td>'
      + '<td class="cap-n">' + h(p.thisWk) + '</td><td class="cap-n">' + h(p.nextWk) + '</td><td class="cap-n">' + room + '</td>'
      + '<td class="cap-when">' + (aw ? esc(aw) : '<span class="cap-dim">no days and times on file</span>') + '</td></tr>';
  }
  function table(list){
    return '<table class="cap-tb"><thead><tr><th>Caregiver</th><th class="cap-n">Wants a week</th><th class="cap-n">This week</th><th class="cap-n">Next week</th><th class="cap-n">Room next week</th><th>Can work</th></tr></thead><tbody>'
      + list.map(rowHTML).join('') + '</tbody></table>';
  }
  function groups(list){
    const by = new Map(), key = p => ST.f.group === 'town' ? (p.town || 'Town not set') : LV(p.level);
    list.forEach(p => { const k = key(p); if(!by.has(k)) by.set(k, []); by.get(k).push(p); });
    const order = ST.f.group === 'town' ? [...by.keys()].sort((a, b) => (a === 'Town not set') - (b === 'Town not set') || a.localeCompare(b)) : ['Level 3', 'Level 2', 'Level 1', 'Level not set'].filter(k => by.has(k));
    return order.map(k => { const ps = by.get(k), room = r1(ps.reduce((s, p) => s + (p.room || 0), 0));
      return '<div class="cap-g"><div class="cap-gh"><b>' + esc(k) + '</b><span>' + ps.length + ' caregiver' + (ps.length === 1 ? '' : 's') + ', ' + h(room) + ' of room next week</span></div>' + table(ps) + '</div>'; }).join('');
  }
  function askHTML(M){
    const q = ST.ask, c = canStaff(M.people, q), lvW = 'Level ' + c.level + (c.level < 3 ? ' (or higher)' : '');
    const towns = [...new Set(M.people.map(p => p.town).filter(Boolean))].sort();
    const form = '<div class="cap-ask"><span class="cap-k">Can we staff it?</span>'
      + '<label><input type="number" min="1" max="80" value="' + esc(q.hours) + '" onchange="CAP.ask(\'hours\',this.value)"> hours a week</label>'
      + '<select onchange="CAP.ask(\'level\',this.value)">' + [1, 2, 3].map(l => '<option value="' + l + '"' + (+q.level === l ? ' selected' : '') + '>Level ' + l + ' client</option>').join('') + '</select>'
      + '<select onchange="CAP.ask(\'time\',this.value)"><option value="any">any time</option>' + TIMES.map(([t, l]) => '<option value="' + t + '"' + (q.time === t ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>'
      + '<select onchange="CAP.ask(\'town\',this.value)"><option value="">any town</option>' + towns.map(t => '<option' + (q.town === t ? ' selected' : '') + '>' + esc(t) + '</option>').join('') + '</select></div>';
    const names = ps => ps.map(p => esc(p.name) + ' (' + h(p.room) + ')').join(', ');
    const ans = c.answer === 'one' ? '<div class="cap-yes"><b>Yes.</b> ' + esc(c.one.name) + ' has ' + h(c.one.room) + ' of room next week. ' + (c.fits.length > 1 ? 'Also with room: ' + names(c.fits.filter(p => p !== c.one).slice(0, 5)) + '.' : '') + '</div>'
      : c.answer === 'split' ? '<div class="cap-mid"><b>Yes, split between caregivers.</b> Nobody has ' + h(c.hours) + ' alone. Together: ' + names(c.pick) + '.</div>'
      : c.answer === 'short' ? '<div class="cap-no"><b>Not yet.</b> ' + (c.fits.length ? 'Only ' + h(c.total) + ' of room among ' + names(c.fits) + '.' : 'Nobody ' + lvW + ' with hours on file has room' + (q.time !== 'any' ? ' for ' + TWORD[q.time] : '') + (q.town ? ' in ' + esc(q.town) : '') + '.') + ' Short ' + h(c.missing) + ': hire ' + esc(lvW) + (q.time !== 'any' ? ' for ' + TWORD[q.time] : '') + '.</div>' : '';
    return form + ans + '<div class="cap-sub">Counts the room next week of caregivers at that level or higher whose days and times on file include it. PRN is never counted. Caregivers with no hours on file are not counted either.</div>';
  }
  function draw(){
    const box = document.getElementById('capBox'); if(!box) return;
    if(!showing()){ box.innerHTML = ''; return; }
    const R = ron(), rs = R && R._st;
    const head = '<div class="cap-top"><div><b class="cap-h">Capacity</b> <span class="cap-sub">' + (live(settings()) ? '' : 'Preview, only you') + '</span>'
      + '<div class="field-note">Can we take a new client next week, and with whom? Hours each caregiver wants against what AxisCare has them on, and where we need to hire. Read only: scheduling stays in AxisCare.</div></div></div>';
    if(rs && rs.err){ box.innerHTML = head + '<div class="ckd-msg ckd-err">Could not read the AxisCare schedule (see below).</div>'; return; }
    if(!rs || !rs.data){ box.innerHTML = head + '<div class="field-note" style="padding:8px 2px">Reading the schedule from AxisCare…</div>'; return; }
    if(ST.err){ box.innerHTML = head + '<div class="ckd-msg ckd-err">Could not read the AxisCare caregiver or client list: ' + esc(ST.err) + ' <a href="javascript:void(0)" onclick="CAP.load(true)">Try again</a></div>'; return; }
    if(!ST.caregivers){ if(!ST.loading) loadExtra(); box.innerHTML = head + '<div class="field-note" style="padding:8px 2px">Reading caregivers and clients from AxisCare…</div>'; return; }
    const today = String(rs.data.window || '').slice(0, 10);
    const need = R.model(rs.data.visits, rs.prnIds, today).needRows;
    const d = get('DATA') || {};
    const M = model({ visits:rs.data.visits, today, caregivers:ST.caregivers, avail:d.caregiver_availability || [], clients:ST.clients, prnIds:rs.prnIds, need });
    const t = M.totals, W = M.weeks;
    const warn = [];
    const miss = (rs.data.incomplete_dates || []).filter(x => x >= W.thisStart && x <= W.nextEnd);
    if(miss.length) warn.push('AxisCare did not answer for ' + miss.map(fmtD).join(', ') + ', so hours on the schedule those days are missing and room may look bigger than it is. Press Refresh below.');
    if(!ST.clientsOk) warn.push('The AxisCare client list could not be read, so open hours are not split by level and count as Level 1.');
    if(t.unknown) warn.push(t.unknown + ' active caregiver' + (t.unknown === 1 ? ' has' : 's have') + ' no hours wanted on file, so their room is not counted.');
    const tiles = '<div class="cap-tiles">'
      + [3, 2, 1].map(l => '<div class="cap-t"><b>' + h(t.roomBy[l] + (l === 1 ? t.roomBy.none : 0)) + '</b><span>room next week, Level ' + l + ' caregivers</span></div>').join('')
      + '<div class="cap-t cap-t-need"><b>' + h(M.need.total) + '</b><span>a week to hire for (Ongoing openings)</span></div>'
      + '<div class="cap-t cap-t-open"><b>' + h(t.openNext) + '</b><span>open visits next week, nobody on them</span></div></div>';
    const hire = M.hire.length ? '<div class="cap-hire"><span class="cap-k">Hire</span>' + M.hire.map(x => '<div><b>Level ' + x.level + (x.level < 3 ? ' or higher' : '') + '</b>: about ' + h(x.hours) + ' a week more than we have room for' + (x.when.length ? ', mostly ' + x.when.join(', ') : '') + (x.ft ? ' (a full-time caregiver)' : x.hours >= 15 ? ' (a part-time caregiver)' : '') + '.</div>').join('')
        + M.timeShort.map(x => '<div class="cap-sub">' + esc(TWORD[x.time][0].toUpperCase() + TWORD[x.time].slice(1)) + ': ' + h(x.need) + ' open a week, ' + h(x.room) + ' of room from caregivers who said they work ' + TWORD[x.time] + '.</div>').join('') + '</div>'
      : M.need.total ? '<div class="cap-ok">The room caregivers have next week covers the ' + h(M.need.total) + ' a week to hire for, if the days and times line up. Use the check below for a new client.</div>' : '';
    const towns = [...new Set(M.people.map(p => p.town).filter(Boolean))].sort();
    const f = ST.f;
    const bar = '<div class="cap-bar"><span class="cap-k">Level</span>' + chip('level', 'all', 'All', f.level) + chip('level', '1', 'Level 1', f.level) + chip('level', '2', 'Level 2+', f.level) + chip('level', '3', 'Level 3', f.level)
      + '<span class="cap-k">Can work</span>' + chip('time', 'any', 'Any time', f.time) + TIMES.map(([v, l]) => chip('time', v, l, f.time)).join('')
      + '<span class="cap-k">Town</span><select onchange="CAP.set(\'town\',this.value)"><option value="">All towns</option>' + towns.map(x => '<option' + (f.town === x ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</select>'
      + '<span class="cap-k">Group by</span>' + chip('group', 'level', 'Level', f.group) + chip('group', 'town', 'Town', f.group) + '</div>';
    const list = filtered(M.people);
    box.innerHTML = head + warn.map(w => '<div class="ckd-msg ckd-soft">' + esc(w) + '</div>').join('') + tiles + hire + askHTML(M)
      + '<details class="cap-list" open><summary>Caregivers (' + list.length + ' of ' + t.active + ' active; ' + t.withRoom + ' with room next week)</summary>' + bar
      + (list.length ? groups(list) : '<div class="field-note" style="padding:8px 2px">Nobody matches these choices.</div>') + '</details>'
      + '<div class="field-note cap-note">This week = ' + esc(fmtD(W.thisStart)) + ' to ' + esc(fmtD(W.thisEnd)) + ' (from today on), next week = ' + esc(fmtD(W.nextStart)) + ' to ' + esc(fmtD(W.nextEnd)) + ', Monday to Sunday. Room = hours wanted minus hours on the AxisCare schedule next week. Hours wanted and days and times come from what each caregiver told us in the Hub (Step 1 or the availability page), with the date they said it; levels, towns and PRN from AxisCare classes. PRN caregivers are listed but never counted as room.</div>';
  }
  function set(k, v){ ST.f[k] = v; draw(); }
  function ask(k, v){ ST.ask[k] = k === 'hours' || k === 'level' ? Number(v) || 0 : v; draw(); }

  /* Settings (data-set capacity-board): the switch, owners only */
  function settingsFill(){
    const now = document.getElementById('capSetNow'), b = document.getElementById('capToggleBtn'), pv = document.getElementById('capPreviewBtn'); if(!now) return;
    const on = live(settings()), owner = isOwner();
    now.innerHTML = (on ? '<b style="color:#1E8449;">On.</b> Everyone sees Capacity on the Ongoing openings tab.'
      : '<b style="color:#B7791F;">Off.</b> Nobody sees Capacity' + (preview() ? ' except you (preview, this browser).' : '.')) + (owner ? '' : ' Only Samantha or Zachary can change this.');
    if(b){ b.textContent = on ? 'Turn off Capacity' : 'Turn on Capacity for everyone'; b.style.display = owner ? '' : 'none'; }
    if(pv){ pv.textContent = preview() ? 'Stop my preview' : 'Preview it (only me)'; pv.style.display = owner && !on ? '' : 'none'; }
  }
  async function toggle(btn){
    if(!isOwner()){ alert('Only Samantha or Zachary can turn Capacity on or off.'); return; }
    const on = !live(settings());
    const ok = await get('ccConfirm')(on ? 'Turn on Capacity for everyone?\n\nOn the Ongoing openings tab: room each caregiver has next week, the hours to hire for, which kind of caregiver to hire, and a quick "can we staff it" check. Read only. Nothing is sent to anyone.'
      : 'Turn off Capacity? It leaves the Ongoing openings tab for everyone.');
    if(!ok) return;
    if(btn) btn.disabled = true;
    const out = await get('tkMerge')(m => { m.capacity_board_live = on; if(on && !m.capacity_board_live_since) m.capacity_board_live_since = new Date().toISOString(); return ['Capacity board ' + (on ? 'ON' : 'OFF')]; }, 'Capacity board');
    if(btn) btn.disabled = false;
    const sv = document.getElementById('capSaved'); if(sv) sv.textContent = out && out.error ? ('Could not save: ' + out.error.message) : (on ? 'On.' : 'Off.');
    settingsFill(); draw();
  }
  function setPreviewAndDraw(on){ setPreview(!!on); settingsFill(); draw(); }

  if(typeof document !== 'undefined' && !document.getElementById('capCss')){
    const st = document.createElement('style'); st.id = 'capCss';
    st.textContent = '#capBox:not(:empty){margin-bottom:22px;padding-bottom:18px;border-bottom:2px solid var(--border)}.cap-top{margin-bottom:10px}.cap-h{font-size:15px;color:var(--navy)}'
      + '.cap-sub{font-size:12px;color:var(--text-muted)}.cap-dim{color:var(--text-muted)}.cap-k{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--text-muted);font-weight:700}'
      + '.cap-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin:6px 0 12px}.cap-t{background:#fff;border:1px solid var(--border);border-radius:10px;padding:10px 12px}'
      + '.cap-t b{display:block;font-size:22px;color:var(--navy)}.cap-t span{font-size:12.5px;color:var(--text-muted)}.cap-t-need b{color:#B42318}.cap-t-open b{color:#93370D}'
      + '.cap-hire{background:#FEF3F2;border:1px solid #FECDCA;border-radius:10px;padding:10px 12px;margin:0 0 12px;font-size:13.5px;display:grid;gap:4px}'
      + '.cap-ok,.cap-yes{background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;padding:9px 12px;color:#166534;font-size:13.5px;margin:0 0 10px}'
      + '.cap-mid{background:#FEF0C7;border:1px solid #FEDF89;border-radius:10px;padding:9px 12px;color:#93370D;font-size:13.5px;margin:0 0 6px}.cap-no{background:#FEE4E2;border:1px solid #FECDCA;border-radius:10px;padding:9px 12px;color:#B42318;font-size:13.5px;margin:0 0 6px}'
      + '.cap-ask{display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:#fff;border:1px solid var(--border);border-radius:10px;padding:8px 12px;margin:0 0 8px;font-size:13.5px}.cap-ask input{width:58px}'
      + '.cap-list{margin-top:14px}.cap-list>summary{cursor:pointer;font-weight:700;color:var(--navy);font-size:13.5px;margin-bottom:8px}'
      + '.cap-bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0 10px}.cap-bar .cap-k{margin-left:6px}'
      + '.cap-chip{border:1px solid var(--border);background:#fff;border-radius:999px;padding:3px 10px;font-size:12.5px;cursor:pointer}.cap-chip.on{background:var(--navy);color:#fff;border-color:var(--navy)}'
      + '.cap-g{background:#fff;border:1px solid var(--border);border-radius:10px;padding:10px 12px;margin-bottom:10px;overflow-x:auto}.cap-gh{display:flex;justify-content:space-between;gap:8px;margin-bottom:4px}.cap-gh b{color:var(--navy)}.cap-gh span{font-size:12.5px;color:var(--text-muted);font-weight:600}'
      + '.cap-tb{width:100%;border-collapse:collapse;font-size:13px}.cap-tb th{text-align:left;font-size:11px;color:var(--text-muted);font-weight:700;padding:4px 6px}.cap-tb td{padding:5px 6px;border-top:1px solid var(--border);vertical-align:top}.cap-n{text-align:right;white-space:nowrap}.cap-tb th.cap-n{text-align:right}'
      + '.cap-when{font-size:12.5px;color:var(--text-muted)}.cap-room{color:#1E8449}.cap-tag{display:inline-block;font-size:11.5px;font-weight:700;border-radius:999px;padding:1px 8px}'
      + '.cap-prn{background:#EDE9FE;color:#5B21B6}.cap-unk{background:#F2F4F7;color:#475467}.cap-over{background:#FEE4E2;color:#B42318}.cap-full{background:#F2F4F7;color:#475467}.cap-note{margin-top:10px}'
      + '@media(max-width:640px){.cap-tb th:nth-child(3),.cap-tb td:nth-child(3),.cap-tb th:nth-child(6),.cap-tb td:nth-child(6){display:none}.cap-gh{flex-direction:column;gap:2px}.cap-ask select{max-width:100%}}';
    document.head.appendChild(st);
  }
  root.CAP = { live, showing, model, canStaff, levelOf, timesFrom, weeksFrom, draw, load:loadExtra, set, ask, settingsFill, toggle, preview:setPreviewAndDraw, previewOn:preview, _st:ST };
})(typeof window !== 'undefined' ? window : globalThis);
