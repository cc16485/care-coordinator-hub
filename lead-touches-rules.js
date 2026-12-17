/* lead-touches-rules.js · LEAD TOUCHES (Samantha 2026-12-01: "we are still not doing a good job" on lead follow-ups;
   approved mockup https://claude.ai/artifact/Kn2fy2zHBNRMcQ4AD6Bfio, "Yes, build it").
   ONE file, byte-identical in the Hub (lead-touches-rules.js) and the Staffing server (_shared/lead-touches-rules.js),
   so the Hub list, the coordinator emails and the 4:30 PM check always agree. Pure rules: no network, no DOM.

   Her picks, in order:
   - Each family has ONE person (her "2"): a new lead goes to whoever is working when it comes in (ops_settings.lead_shifts:
     Krystal before noon, Mary noon to 5 PM); nights and weekends take turns; when the owner is off, the other covers.
   - Five tries before we let a family go: a call, a text or an email each count; a person always sends it (her rule
     2026-10-07: the Hub never texts a family on a timer). Gaps: try 1 now, then +1, +2, +4, +7 days. After five: close as
     Unable to reach. A reply or a real conversation resets the count.
   - "pay attention to if the lead tells us how to contact them and what time... make their preferences clear":
     lead.contact_wish {how, days, start, end, not_before, words, said, from, at, by}. Every try waits for their window and
     their way comes first.
   - The Hub reads calls and texts (server) and may set Hot/Warm/Cold (a person's move always wins) and close a lead only
     when the family said it plainly, with Undo (applyRead / undoClose; switch ops_settings.lead_auto_close_live).
   - Texts are drafts a person edits and sends. No "Reply STOP" line (her word 2026-12-01). */
(function(root){
  'use strict';
  const TZ = 'America/Chicago';
  const GAPS = [0, 1, 2, 4, 7];
  const QUIET_DAYS = 30;                   /* Samantha 2026-12-01 "Yes, build it": no real contact and nothing booked for 30 days = Inactive */            /* days before try 1..5, counted from the try before it */
  const MAX_TRIES = 5;
  const MERGE_MIN = 60;                    /* a call and the text right after it are one try */
  const DAY_START = '08:00', DAY_END = '18:00', LATE_END = '20:00';
  const HOWS = { call:'Call', text:'Text', email:'Email' };
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  /* reasons the Hub may close a lead by itself (plain words from the family); keys match LeadRules.LOST */
  const AUTO_CLOSE = {
    hospice_deceased:'Hospice or passed away',
    price:'Price',
    chose_agency:'Chose another agency',
    chose_facility:'Chose a facility',
    family_providing:'Family or a friend is providing the care',
    no_longer_needs:'No longer needs care',
    do_not_contact:'No longer needs care'
  };
  const TEMPS = ['hot', 'warm', 'cold'];

  /* ── time ─────────────────────────────────────────────────────────────────────────────────────────────────────── */
  const isYmd = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  const isHm = s => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s || ''));
  const hmMin = s => { const [h, m] = String(s).split(':').map(Number); return h * 60 + m; };
  function chicago(iso){
    const d = new Date(iso);
    const p = {}; new Intl.DateTimeFormat('en-US', { timeZone:TZ, year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hour12:false, weekday:'short' })
      .formatToParts(d).forEach(x => { p[x.type] = x.value; });
    const hh = p.hour === '24' ? '00' : p.hour;
    return { ymd:p.year + '-' + p.month + '-' + p.day, hm:hh + ':' + p.minute, dow:DOW.indexOf(p.weekday) };
  }
  function addDays(day, n){ const [y, m, d] = String(day).split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); }
  function daysBetween(a, b){ return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5); }
  /* the instant that is day at hm in Chicago (handles daylight time) */
  function at(day, hm){
    for(const off of [5, 6]){
      const iso = new Date(Date.parse(day + 'T' + hm + ':00Z') + off * 36e5).toISOString();
      const c = chicago(iso); if(c.ymd === day && c.hm === hm) return iso;
    }
    return new Date(Date.parse(day + 'T' + hm + ':00Z') + 6 * 36e5).toISOString();
  }
  function clock(iso){ const c = chicago(iso), h = Number(c.hm.slice(0, 2)), m = c.hm.slice(3); return ((h % 12) || 12) + (m === '00' ? '' : ':' + m) + ' ' + (h < 12 ? 'AM' : 'PM'); }
  function hmWords(hm){ return clock(at('2026-01-05', hm)); }
  function dayWords(day, today){
    const d = daysBetween(today, day);
    if(d === 0) return 'today'; if(d === 1) return 'tomorrow'; if(d === -1) return 'yesterday';
    const [y, m, dd] = day.split('-').map(Number), dt = new Date(Date.UTC(y, m - 1, dd));
    const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1];
    return (d > 1 && d < 7 ? DOW[dt.getUTCDay()] + ' ' : '') + mon + ' ' + dd;
  }
  const firstName = s => String(s || '').trim().split(/\s+/)[0] || '';
  const same = (a, b) => !!firstName(a) && firstName(a).toLowerCase() === firstName(b).toLowerCase();

  /* ── who owns a new lead: whoever is working when it comes in (her pick 2) ─────────────────────────────────────────
     ops_settings.lead_shifts = { live:true, people:[{ name:'Krystal', email, start:'06:00', end:'12:00', days:[1,2,3,4,5] },
     { name:'Mary', start:'12:00', end:'17:00', days:[1..5] }] }. Outside every window: null (the caller gives a turn). */
  function shiftSettings(settings){
    const s = (settings && settings.lead_shifts) || {};
    const people = (Array.isArray(s.people) ? s.people : []).map(p => ({
      name:firstName(p && p.name), email:String(p && p.email || '').toLowerCase(),
      start:isHm(p && p.start) ? p.start : null, end:isHm(p && p.end) ? p.end : null,
      days:Array.isArray(p && p.days) && p.days.length ? p.days.map(Number) : [1, 2, 3, 4, 5], on:!(p && p.on === false)
    })).filter(p => p.name && p.start && p.end && hmMin(p.end) > hmMin(p.start));
    /* one person owns every new lead (Samantha 2026-12-17: "I would like the leads to be Mary's responsibility - she is
       growth"; then "B": when she is not in, whoever is working gets the first-call text and the lead stays hers).
       lead_shifts.owner = a first name on the list; the hours then say who makes the first call, not who owns it. */
    const own = people.find(p => p.on && same(p.name, s.owner));
    return { live:!!(s.live === true), people, owner:own ? own.name : '' };
  }
  /* who owns a lead that came in at iso: the one owner when set and not out, else whoever was working */
  function ownerFor(settings, iso, opts){
    const ss = shiftSettings(settings), isOut = (opts && opts.isOut) || (() => false);
    return ss.owner && !isOut(ss.owner) ? ss.owner : onShift(settings, iso, opts);
  }
  /* is this person inside their own hours at iso (time off is asked separately) */
  function working(settings, name, iso){
    const ss = shiftSettings(settings), c = chicago(iso || new Date().toISOString());
    return ss.people.some(x => x.on && same(x.name, name) && x.days.indexOf(c.dow) > -1 && hmMin(c.hm) >= hmMin(x.start) && hmMin(c.hm) < hmMin(x.end));
  }
  /* the first call on the one owner's lead, right now: { off:true } when the owner is not in (nothing counts against
     them), and cover = whoever is working now, '' when nobody is (the text then goes to the owner, as before). */
  function firstCall(settings, owner, iso, opts){
    const ss = shiftSettings(settings);
    if(!ss.live || !ss.owner || !same(owner, ss.owner) || working(settings, owner, iso)) return { off:false, cover:'' };
    const c = onShift(settings, iso, opts);
    return { off:true, cover:c && !same(c, owner) ? c : '' };
  }
  function onShift(settings, iso, opts){
    const ss = shiftSettings(settings), c = chicago(iso || new Date().toISOString()), isOut = (opts && opts.isOut) || (() => false);
    const p = ss.people.find(x => x.on && x.days.indexOf(c.dow) > -1 && hmMin(c.hm) >= hmMin(x.start) && hmMin(c.hm) < hmMin(x.end) && !isOut(x.name));
    return p ? p.name : null;
  }
  /* the person who works this family's list today: the owner, or (owner off) the first other person who is in */
  function coveredBy(owner, settings, opts){
    const isOut = (opts && opts.isOut) || (() => false), ss = shiftSettings(settings);
    if(!owner || !isOut(owner)) return firstName(owner) || '';
    const other = ss.people.find(p => p.on && !same(p.name, owner) && !isOut(p.name));
    return other ? other.name : firstName(owner);
  }

  /* ── their wish: how and when to reach them ─────────────────────────────────────────────────────────────────────── */
  function wish(l){
    const w = l && l.contact_wish; if(!w || typeof w !== 'object') return null;
    const how = HOWS[w.how] ? w.how : '';
    const start = isHm(w.start) ? w.start : null, end = isHm(w.end) ? w.end : null;
    const days = Array.isArray(w.days) && w.days.length ? w.days.map(Number).filter(d => d >= 0 && d <= 6) : null;
    const notBefore = isYmd(w.not_before) ? w.not_before : null;
    const words = String(w.words || '').trim();
    if(!how && !start && !end && !days && !notBefore && !words) return null;
    return { how, start, end, days, not_before:notBefore, words, said:String(w.said || '').trim(), from:String(w.from || '').trim(), at:w.at || null, by:String(w.by || '') };
  }
  function wishWords(l){
    const w = wish(l); if(!w) return '';
    if(w.words) return w.words;
    const parts = [];
    if(w.how) parts.push(w.how === 'text' ? 'Text' : w.how === 'email' ? 'Email' : 'Call');
    if(w.days && w.days.length < 7) parts.push(w.days.map(d => DOW[d]).join(', '));
    if(w.start && w.end) parts.push(hmWords(w.start) + ' to ' + hmWords(w.end));
    else if(w.start) parts.push('after ' + hmWords(w.start));
    else if(w.end) parts.push('before ' + hmWords(w.end));
    if(w.not_before) parts.push('not before ' + w.not_before);
    return parts.join(', ');
  }
  /* is iso inside their window (and inside our working day)? */
  function fits(l, iso){
    const w = wish(l), c = chicago(iso), m = hmMin(c.hm);
    /* our day is 8 AM to 6 PM; a family who asked for the evening ("after 6") is reached until 8 PM, never later (her quiet hours) */
    const lateOk = !!(w && ((w.start && hmMin(w.start) >= hmMin(DAY_END)) || (w.end && hmMin(w.end) > hmMin(DAY_END))));
    const dayEnd = lateOk ? hmMin(LATE_END) : hmMin(DAY_END);
    const s = Math.max(hmMin(DAY_START), w && w.start ? hmMin(w.start) : 0), e = Math.min(dayEnd, w && w.end ? hmMin(w.end) : 24 * 60);
    if(w && w.not_before && c.ymd < w.not_before) return false;
    if(w && w.days && w.days.indexOf(c.dow) < 0) return false;
    return m >= s && m < e;
  }
  /* the first moment at or after iso that fits their window (looks 14 days ahead; else iso) */
  function nextFit(l, iso){
    if(fits(l, iso)) return iso;
    const w = wish(l), startHm = w && w.start && hmMin(w.start) > hmMin(DAY_START) ? w.start : DAY_START;
    let day = chicago(iso).ymd;
    if(w && w.not_before && day < w.not_before) day = w.not_before;
    for(let k = 0; k < 15; k++){
      const d = addDays(day, k), cand = at(d, startHm);
      if(Date.parse(cand) >= Date.parse(iso) && fits(l, cand)) return cand;
    }
    return iso;
  }

  /* ── the five tries ─────────────────────────────────────────────────────────────────────────────────────────── */
  const evts = l => Array.isArray(l && l.contact_events) ? l.contact_events.filter(e => e && e.at) : [];
  const TOUCH = ['call', 'sms', 'text', 'email'];
  function closed(l){ return !l || l.archived || (l.spam && l.spam !== false) || l.said_yes_at || l.status === 'Lost' || l.status === 'Converted' || l.status === 'Saved' || l.do_not_contact === true; }
  /* a person stopped following up (Samantha 2026-12-01: "a way to also dismiss the follow up ... we dont want to follow up
     with for whatever reason"). The lead stays open; it only leaves the touches list and the emails. If the family reaches
     out again (a message, or a call where we talked) after the stop, they come back on their own. */
  function stopped(l){
    const s = l && l.touch_stop; if(!s || !s.at) return false;
    const rp = resetPoint(l);
    return !(rp.kind !== 'came_in' && rp.at && Date.parse(rp.at) > Date.parse(s.at));
  }
  function stopFollowUp(l, why, by, nowIso){
    if(!l) return l;
    l.touch_stop = { at:nowIso || new Date().toISOString(), by:String(by || ''), why:String(why || '').trim() };
    return l;
  }
  function restartFollowUp(l, by, nowIso){
    if(!l || !l.touch_stop) return false;
    l.touch_stop_history = (Array.isArray(l.touch_stop_history) ? l.touch_stop_history : []).concat([Object.assign({}, l.touch_stop, { ended_at:nowIso || new Date().toISOString(), ended_by:String(by || '') })]);
    delete l.touch_stop; return true;
  }
  /* INACTIVE (Samantha 2026-12-01: "another tab that says inactive, i dont want to have a forever long cold list"; her yes
     to: 30 days with no real contact and nothing scheduled, five tries unanswered, or a person stopped the follow-up).
     The lead stays open, off the board, the touches list and the emails. Nothing is ever sent to them on its own. A family
     message or a call where we talked brings them back by itself; Bring back does it by hand.
     ctx.stage (the Hub's stage word): only a family still at 'new' or 'talking' can go Inactive. */
  function inactive(l, ctx){
    ctx = ctx || {}; if(!l || closed(l)) return null;
    if(ctx.stage && ctx.stage !== 'new' && ctx.stage !== 'talking') return null;
    if(stopped(l)) return { key:'stopped', since:l.touch_stop.at, words:'Follow-up stopped' + (l.touch_stop.why ? ': ' + l.touch_stop.why : '') };
    const now = ctx.now || new Date().toISOString(), today = chicago(now).ymd;
    const t = touch(l, Object.assign({}, ctx, { now }));
    if(t.kind === 'reply') return null;
    if(t.kind === 'park' && t.at && chicago(t.at).ymd < today) return { key:'no_answer', since:t.at, words:'Five tries, no answer' };
    if(t.kind === 'promise' || t.kind === 'check_back' || t.kind === 'follow_up'){
      if(t.at && daysBetween(chicago(t.at).ymd, today) < QUIET_DAYS) return null;
    }
    const rp = resetPoint(l); if(!rp.at) return null;
    const quiet = daysBetween(chicago(rp.at).ymd, today);
    if(quiet >= QUIET_DAYS && !(t.kind === 'try' && !t.due)) return { key:'quiet', since:at(addDays(chicago(rp.at).ymd, QUIET_DAYS), DAY_START), words:'No real contact in ' + quiet + ' days' };
    return null;
  }
  function bringBack(l, by, nowIso){
    if(!l) return l; const now = nowIso || new Date().toISOString();
    if(l.touch_stop) restartFollowUp(l, by, now);
    l.touch_back = { at:now, by:String(by || '') };
    return l;
  }
  /* when the count starts again: the newest family message or real conversation, else when the lead came in */
  function resetPoint(l){
    let best = { at:l && l.created_at || null, kind:'came_in' };
    evts(l).forEach(e => {
      const fam = e.actor === 'family' && e.direction === 'in' && e.channel !== 'web' && e.outcome !== 'inquiry' && e.outcome !== 'missed';
      const talk = e.channel === 'call' && e.outcome === 'connected';
      if((fam || talk) && (!best.at || String(e.at) > String(best.at))) best = { at:e.at, kind:talk ? 'talked' : 'replied', ev:e };
    });
    /* a person brought them back from Inactive: the count and the 30 days start again from then */
    const bb = l && l.touch_back && l.touch_back.at;
    if(bb && (!best.at || Date.parse(bb) > Date.parse(best.at))) best = { at:bb, kind:'brought_back' };
    return best;
  }
  /* our tries since the reset: a person's call, text or email; one within MERGE_MIN minutes of the last counts once */
  function triesSince(l, fromIso){
    const outs = evts(l).filter(e => e.actor === 'human' && e.direction === 'out' && TOUCH.indexOf(e.channel) > -1 && e.outcome !== 'connected' && (!fromIso || String(e.at) > String(fromIso)))
      .sort((a, b) => String(a.at) < String(b.at) ? -1 : 1);
    const tries = [];
    outs.forEach(e => { const last = tries[tries.length - 1]; if(last && Date.parse(e.at) - Date.parse(last.at) < MERGE_MIN * 6e4) last.parts.push(e); else tries.push({ at:e.at, parts:[e] }); });
    return tries;
  }
  function channelFor(l, n){
    const w = wish(l); if(w && w.how) return w.how;
    const byTry = { 1:'call', 2:'call', 3:'text', 4:'call', 5:l && l.email ? 'email' : 'text' };
    return byTry[n] || 'call';
  }
  /* a family message after our last move that nobody has answered */
  function replyWaiting(l){
    const E = evts(l).slice().sort((a, b) => String(a.at) < String(b.at) ? -1 : 1);
    let fam = null, human = null;
    E.forEach(e => {
      const talked = e.channel === 'call' && e.outcome === 'connected';   /* a call we talked on answers everything before it, whoever dialed */
      if(talked || (e.actor === 'human' && e.direction === 'out')) human = e;
      else if(e.actor === 'family' && e.direction === 'in' && e.channel !== 'web' && e.outcome !== 'inquiry') fam = e;
    });
    return fam && !(human && String(human.at) >= String(fam.at)) ? fam : null;
  }
  /* the one answer: what this family needs next, and when.
     {kind:'reply'|'promise'|'check_back'|'follow_up'|'try'|'park'|'none', due, at, day, try_n, of, channel, words} */
  function touch(l, ctx){
    ctx = ctx || {}; const now = ctx.now || new Date().toISOString(), today = chicago(now).ymd;
    const out = o => { o.day = o.at ? chicago(o.at).ymd : null; o.due = !!o.at && Date.parse(o.at) <= Date.parse(now); o.late_days = o.due ? Math.max(0, daysBetween(o.day, today)) : 0; return o; };
    if(closed(l) || stopped(l)) return { kind:'none', due:false, at:null, words:'' };
    const rep = replyWaiting(l);
    if(rep) return out({ kind:'reply', at:rep.at, channel:rep.channel === 'email' ? 'email' : rep.channel === 'call' ? 'call' : 'text', words:'They reached out. Answer them' });
    const R = ctx.rules || root.LeadRules;
    const nx = R && typeof R.leadNext === 'function' ? R.leadNext(l, now) : null;
    if(nx){
      const when = nx.kind === 'follow_up' && !nx.timed ? nextFit(l, nx.at) : nx.at;
      const words = nx.kind === 'promise' ? 'We promised to call back' : nx.kind === 'check_back' ? 'Check-back day' : 'Follow up' + (nx.why ? ': ' + nx.why : '');
      return out({ kind:nx.kind, at:when, channel:channelFor(l, 1), words });
    }
    const rp = resetPoint(l), tries = triesSince(l, rp.kind === 'came_in' ? null : rp.at), n = tries.length;
    if(n >= MAX_TRIES) return out({ kind:'park', at:tries[n - 1].at, try_n:n, of:MAX_TRIES, channel:channelFor(l, MAX_TRIES), words:'Five tries and no answer: close as Unable to reach' });
    const nextN = n + 1;
    let base;
    if(n === 0) base = rp.kind === 'came_in' || rp.kind === 'brought_back' ? (rp.at || now) : at(addDays(chicago(rp.at).ymd, 1), DAY_START);
    else base = at(addDays(chicago(tries[n - 1].at).ymd, GAPS[nextN - 1]), DAY_START);
    const when = nextFit(l, base);
    return out({ kind:'try', at:when, try_n:nextN, of:MAX_TRIES, after:rp.kind, channel:channelFor(l, nextN),
      words:'Try ' + nextN + ' of ' + MAX_TRIES + (nextN === MAX_TRIES ? ' (last)' : '') });
  }
  /* the person who should make this touch today */
  function ownerOf(l){ return firstName(l && l.assigned_coordinator); }
  /* the list for one person: families due today (theirs, or a teammate's they cover), plus what they finished today */
  function touchesFor(leads, who, ctx){
    ctx = ctx || {}; const now = ctx.now || new Date().toISOString(), today = chicago(now).ymd, settings = ctx.settings || {};
    const due = [], done = [];
    (Array.isArray(leads) ? leads : []).forEach(l => {
      if(!l || closed(l) || inactive(l, Object.assign({}, ctx, { now, stage:ctx.stageOf ? ctx.stageOf(l) : null }))) return;
      const worker = coveredBy(ownerOf(l), settings, ctx);
      if(!same(worker, who)) return;
      const t = touch(l, Object.assign({}, ctx, { now }));
      const touchedToday = evts(l).some(e => e.actor === 'human' && e.direction === 'out' && chicago(e.at).ymd === today);
      if(t.kind !== 'none' && t.due && !touchedToday) due.push({ lead:l, t, covering:!same(ownerOf(l), who) ? ownerOf(l) : '' });
      else if(touchedToday) done.push({ lead:l, t });
    });
    const rank = { reply:0, promise:1, check_back:2, follow_up:3, try:4, park:5 };
    const temp = l => { const v = String(l.lead_temp && l.lead_temp.v || '').toLowerCase(); return v === 'hot' ? 0 : v === 'warm' ? 1 : v === 'cold' ? 2 : 1; };
    due.sort((a, b) => (rank[a.t.kind] - rank[b.t.kind]) || (temp(a.lead) - temp(b.lead)) || (String(a.t.at) < String(b.t.at) ? -1 : 1));
    return { due, done };
  }
  /* 4:30 PM: families that were due today and nobody touched */
  function untouchedToday(leads, ctx){
    ctx = ctx || {}; const now = ctx.now || new Date().toISOString(), today = chicago(now).ymd;
    return (Array.isArray(leads) ? leads : []).filter(l => {
      if(!l || closed(l) || inactive(l, Object.assign({}, ctx, { now, stage:ctx.stageOf ? ctx.stageOf(l) : null }))) return false;
      const t = touch(l, Object.assign({}, ctx, { now }));
      if(!(t.due && t.kind !== 'park' && t.kind !== 'none')) return false;
      return !evts(l).some(e => e.actor === 'human' && e.direction === 'out' && chicago(e.at).ymd === today);
    });
  }

  /* ── context lines for the list, the email and the lead page ───────────────────────────────────────────────────── */
  function who(l){
    const caller = [l.first_name, l.last_name].filter(x => x && !/^\(phone lead\)$/i.test(String(x).trim())).join(' ').trim();
    const client = String(l.client_first_name || '').trim();
    const name = caller || (l.phone ? 'Caller ' + l.phone : '(no name)');
    return client && client !== firstName(caller) ? name + ', for ' + (l.relationship && /daughter|son|child/i.test(l.relationship) ? 'their parent ' : '') + client : name;
  }
  function ended(l){ const e = l && l.call_ended; return e && e.words ? { words:String(e.words), at:e.at || null, from:String(e.from || '') } : null; }
  function promise(l){ const p = l && l.our_promise; return p && p.words && !p.done ? { words:String(p.words), at:p.at || null, from:String(p.from || '') } : null; }

  /* ── the text, ready to send (a person edits it first) ───────────────────────────────────────────────────────────
     A fresh AI draft (l.next_text, written by the server after it read the newest call or text) wins; else a short
     template from what we know. No STOP line. */
  function meWord(me){ const w = String(me || '').trim(); return w && w.indexOf('@') < 0 ? firstName(w) : 'your Care Coordinator'; }
  /* her word 2026-12-01: send the ONE page on mo-care.com that fits what they need and what to expect. First match wins. */
  const PAGES = [
    { key:'va', re:/\b(veteran|va\b|tricare)/i, path:'guides/va-benefits-for-home-care', words:'how VA benefits can help with care at home' },
    { key:'overnight', re:/overnight|over night|at night|nights|hospice|7 ?pm/i, path:'services/overnight-care', words:'overnight care' },
    { key:'dementia', re:/dementia|alzheimer|memory/i, path:'care-paths/dementia', words:'memory care at home' },
    { key:'discharge', re:/hospital|rehab|discharg|surgery/i, path:'care-paths/hospital-discharge', words:'care after a hospital or rehab stay' },
    { key:'falls', re:/\bfall|fell|hip|fracture|walker|mobility/i, path:'care-paths/falls-and-mobility', words:'help after a fall' },
    { key:'stroke', re:/stroke/i, path:'care-paths/stroke-recovery', words:'care after a stroke' },
    { key:'parkinsons', re:/parkinson/i, path:'care-paths/parkinsons', words:'Parkinson\'s care at home' },
    { key:'personal', re:/bath|shower|dress|toilet|transfer|incontinen|personal ?care|diaper|brief/i, path:'services/personal-care', words:'daily help at home' },
    { key:'companion', re:/compan|lonely|clean|housekeep|meal|errand|sit with/i, path:'services/companion-care', words:'companion care' }
  ];
  const PAGE_DEFAULT = { key:'expect', path:'before-your-assessment', words:'how we get started' };
  function pageFor(l){
    if(l && l.funding_source === 'va') return PAGES[0];
    const hay = [l && l.why_called, l && l.interest_notes, l && l.times_needed, l && l.medical_notes,
      (l && Array.isArray(l.needs) ? l.needs.join(' ') : ''), (l && Array.isArray(l.medical_conditions) ? l.medical_conditions.join(' ') : ''),
      (l && Array.isArray(l.personal_care) ? l.personal_care.join(' ') : ''), (l && l.call_ended && l.call_ended.words) || ''].join(' ');
    return PAGES.find(p => p.re.test(hay)) || PAGE_DEFAULT;
  }
  function pageLine(l){ const p = pageFor(l); return 'Here is more about ' + p.words + ' and what to expect: mo-care.com/' + p.path + '.'; }
  function draftText(l, ctx){
    ctx = ctx || {}; const me = meWord(ctx.me), t = ctx.t || touch(l, ctx);
    const nt = l && l.next_text;
    const ms = v => { const n = Date.parse(v || ''); return isNaN(n) ? 0 : n; };
    const newest = evts(l).reduce((m, e) => Math.max(m, ms(e.at)), 0);
    if(nt && nt.text && ms(nt.at) >= newest) return String(nt.text).replace(/\{me\}/g, me);
    const first = firstName(l.first_name) && !/^\(phone/i.test(l.first_name) ? firstName(l.first_name) : '';
    const hi = 'Hi' + (first ? ' ' + first : '') + ', this is ' + me + ' with Caring Companions.';
    const client = String(l.client_first_name || '').trim();
    const forWho = client && client !== first ? ' for ' + client : '';
    const talked = !!(l.first_human_contact_at || evts(l).some(e => e.channel === 'call' && e.outcome === 'connected'));
    /* her word 2026-12-01: a gentle check-in, the one page that fits, and an offer to answer questions; no sales details */
    const p = promise(l), page = pageLine(l), ask = 'If any questions have come up since we talked, I am happy to help.';
    const how = client ? 'how ' + client + ' is doing' : 'how things are going';
    if(t.kind === 'reply') return hi + ' Thank you for getting back to me. [Answer their question.] ' + ask.replace(' since we talked', '');
    if(t.kind === 'park' || (t.kind === 'try' && t.try_n === MAX_TRIES)) return hi + ' I have tried to reach you a few times about care' + forWho + '. I will make this my last check-in for now. If you still need help, just call or text us at (417) 234-8494.';
    if(t.kind === 'promise' || p){
      const pw = p ? p.words.replace(/\.$/, '').trim() : '';
      const callBack = !pw || /^(to\s+)?(call|check|follow)\b/i.test(pw);
      const lead = callBack ? ' We promised to check back with you' + (pw ? ' ' + pw.replace(/^(to\s+)?(call|check|follow)( back| up)?( in| with you)?\s*/i, '') : '').replace(/\s+$/, '')
        : ' I said I would ' + pw.replace(/^to\s+/i, '');
      return hi + lead + ', and I wanted to see ' + how + '. ' + page + ' ' + ask;
    }
    if(talked || t.kind === 'check_back') return hi + ' I wanted to gently check in and see ' + how + '. ' + page + ' ' + ask;
    return hi + ' Thank you for reaching out about care' + forWho + '. ' + page + ' I would love to hear how we can help. When is a good time to call?';
  }

  /* ── what the server's reader may write (calls and texts) ────────────────────────────────────────────────────────
     read = { wish:{how,days,start,end,not_before,words,said}, ended, promise, temp:{v,why}, close:{key,said}, text, from, at }
     Rules: a person's wish or temperature is never overwritten; a close needs a plain reason, the switch, and leaves Undo.
     Returns the list of changes made (for the lead's history). */
  function applyRead(l, read, ctx){
    ctx = ctx || {}; const now = ctx.now || new Date().toISOString(), from = String(read && read.from || ''), whenAt = read && read.at || now;
    const changes = []; if(!l || !read) return changes;
    const rw = read.wish;
    if(rw && (rw.how || rw.start || rw.end || rw.days || rw.not_before || rw.words)){
      const cur = l.contact_wish;
      if(!cur || !cur.by || cur.by === 'hub'){
        l.contact_wish = { how:HOWS[rw.how] ? rw.how : '', days:Array.isArray(rw.days) && rw.days.length ? rw.days : null, start:isHm(rw.start) ? rw.start : null, end:isHm(rw.end) ? rw.end : null,
          not_before:isYmd(rw.not_before) ? rw.not_before : null, words:String(rw.words || '').trim(), said:String(rw.said || '').trim(), from, at:whenAt, by:'hub' };
        changes.push('wish');
      }
    }
    if(read.ended){ l.call_ended = { words:String(read.ended).trim(), at:whenAt, from }; changes.push('ended'); }
    /* kept first: "kept" is about the promise already on file, a new promise in the same reading starts open */
    if(read.promise_kept && l.our_promise && !l.our_promise.done){ l.our_promise.done = true; l.our_promise.done_at = whenAt; changes.push('promise_kept'); }
    if(read.promise){ l.our_promise = { words:String(read.promise).trim(), at:whenAt, from, done:false }; changes.push('promise'); }
    const tv = read.temp && String(read.temp.v || '').toLowerCase();
    if(TEMPS.indexOf(tv) > -1){
      const cur = l.lead_temp, mine = !cur || !cur.by || cur.by === 'hub';
      if(mine && (!cur || String(cur.v).toLowerCase() !== tv)){ l.lead_temp = { v:tv, by:'hub', by_name:'Hub', at:whenAt, why:String(read.temp.why || '').trim(), from }; changes.push('temp'); }
    }
    if(read.text){ l.next_text = { text:String(read.text).trim(), at:whenAt, from }; changes.push('text'); }
    const ck = read.close && read.close.key;
    if(ck && AUTO_CLOSE[ck] && !closed(l)){
      if(ctx.autoClose === true){
        const said = String(read.close.said || '').trim();
        l.hub_closed = { key:ck, said, from, at:now, prev_status:l.status || 'New', prev_follow_up_due:l.follow_up_due || null };
        l.status = 'Lost'; l.lost_reason = AUTO_CLOSE[ck]; l.lost_reason_key = ck === 'do_not_contact' ? 'no_longer_needs' : ck; l.lost_at = now;
        l.lost_detail = said ? 'They said: "' + said + '"' + (from ? ' (' + from + ')' : '') : (from || '');
        if(ck === 'do_not_contact'){ l.do_not_contact = true; l.do_not_contact_at = now; l.do_not_contact_reason = said || 'Asked us to stop'; }
        l.follow_up_due = null; l.follow_up_time = null;
        l.status_history = (Array.isArray(l.status_history) ? l.status_history : []).concat([{ at:now, by:'hub', from:l.hub_closed.prev_status, to:'Lost', why:'Closed by the Hub: ' + AUTO_CLOSE[ck] + (said ? ' ("' + said + '")' : '') }]);
        changes.push('closed');
      } else { l.close_suggest = { key:ck, said:String(read.close.said || '').trim(), from, at:now }; changes.push('close_suggest'); }
    }
    return changes;
  }
  function undoClose(l, by, nowIso){
    const h = l && l.hub_closed; if(!h || l.status !== 'Lost') return false;
    const now = nowIso || new Date().toISOString();
    l.status = h.prev_status || 'Contacted'; l.lost_reason = null; l.lost_reason_key = null; l.lost_at = null; l.lost_detail = null;
    if(h.key === 'do_not_contact'){ l.do_not_contact = false; l.do_not_contact_at = null; l.do_not_contact_reason = null; }
    if(h.prev_follow_up_due) l.follow_up_due = h.prev_follow_up_due;
    l.status_history = (Array.isArray(l.status_history) ? l.status_history : []).concat([{ at:now, by:String(by || ''), from:'Lost', to:l.status, why:'Undo: the Hub closed it, a person reopened it' }]);
    l.hub_closed_undone = Object.assign({}, h, { undone_at:now, undone_by:String(by || '') }); delete l.hub_closed;
    return true;
  }
  /* a person sets their wish (it then sticks) */
  function setWish(l, w, by, nowIso){
    if(!l) return l; w = w || {};
    l.contact_wish = { how:HOWS[w.how] ? w.how : '', days:Array.isArray(w.days) && w.days.length ? w.days.map(Number) : null, start:isHm(w.start) ? w.start : null, end:isHm(w.end) ? w.end : null,
      not_before:isYmd(w.not_before) ? w.not_before : null, words:String(w.words || '').trim(), said:String(w.said || '').trim(), from:String(w.from || 'set by ' + (firstName(by) || 'a person')), at:nowIso || new Date().toISOString(), by:String(by || 'person') };
    return l;
  }

  const api = { TZ, GAPS, MAX_TRIES, MERGE_MIN, HOWS, AUTO_CLOSE, TEMPS, chicago, at, addDays, daysBetween, clock, dayWords,
    shiftSettings, onShift, ownerFor, working, firstCall, coveredBy, wish, wishWords, fits, nextFit, resetPoint, triesSince, channelFor, replyWaiting, touch,
    touchesFor, untouchedToday, who, ended, promise, PAGES, PAGE_DEFAULT, pageFor, pageLine, draftText, applyRead, undoClose, setWish, closed,
    stopped, stopFollowUp, restartFollowUp, QUIET_DAYS, inactive, bringBack };
  if(typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LeadTouches = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
