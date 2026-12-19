/* =====================================================================================================================
   OPERATIONS BOARD (Samantha 2026-11-05, looking at My Work > Follow-ups: "Should we make all of my work on this here - take
   away all subtabs ... everything goes on one Operations Board instead of my work?"; plan
   https://claude.ai/artifact/NM8TB2ntx3CcwLV4XpWMQR; "Approved with your six recommendations. Build it switched off, in
   practice mode."). window.OPB.

   One table for all of My Work, in the Follow-ups look: tiles (Care or safety, Yours, Today, Later this week, Nobody's
   yet), one row of menus (When, Who, Need, Owner), then Who | What came in | Need | Owner | When | Waiting | Do it |
   Move it | Done. Every open card the person can see is a row; the tabs become tiles and menus. Do it opens the card
   itself under the row, with the card's own buttons, so every kind of work keeps working exactly as it does today.
   Her six picks:
     1 the side menu says Operations Board instead of My Work (only while it is on)
     2 it opens on your own rows plus care or safety rows nobody has taken; Owner: Everyone shows the whole office
     3 write-up approvals are rows, only for the approve list; Review opens the same approvals card
     4 Board cleanup (owners): one-time clear of rows more than 7 days past their day, never care or safety, never a
       promise made on a call, with the reason "Board cleanup" kept on every card and a one-day Undo (mywork-tidy.js)
     5 rows nobody owns sit under Nobody's yet with Take it
     6 Follow-ups rows join the board as cards once Follow-ups is on (cc-followups.js; that switch is hers)
   Switch: ops_settings.ops_board_live (Owners Hub Admin page). Off = practice: owners see a first tab "Operations Board
   (practice)" and every other tab works as before; nobody else sees anything new. On = everyone opens on the board, the
   other tabs are hidden behind "Older views" for 7 days after it was turned on, and the menu says Operations Board.
   The Team Work rules, Ask for help, End my shift and the care-at-risk ladder are untouched: this only draws the cards.
   Nothing here texts, emails or calls anyone. No em dashes in anything a person reads.
   ===================================================================================================================== */
(function(root){
  'use strict';
  const DAY = 864e5, HOUR = 36e5;
  const lc = s => String(s == null ? '' : s).trim().toLowerCase();
  const ms = v => { const t = Date.parse(v || ''); return isNaN(t) ? null : t; };

  /* ── the rules (pure; tests/ops-board-test.js runs them under node) ── */
  function liveOn(settings){ return !!(settings && settings.ops_board_live === true); }
  /* Older views stay one week after it was turned on (no stamp: they stay) */
  function olderViews(settings, now){ const s = ms(settings && settings.ops_board_live_since); return s == null || now - s < 7 * DAY; }
  /* Care or safety: urgent, an incident, escalated, or the Team Work care-at-risk track (passed in as careTrack) */
  function care(it, careTrack){
    const e = it && it.escalation;
    return lc(it.urgency) === 'urgent' || lc(it.domain) === 'incidents' || lc(it.sub_state) === 'escalated'
      || !!(e && !e.cleared_at && e.level === 'urgent') || !!careTrack;
  }
  /* Care or safety RIGHT NOW (the red tile and the Need column): the same 12-hour rule as Today's Act now and Team Work.
     A red card from three weeks ago is late work, not something happening now (her screenshot 2026-11-05: 49 "care or
     safety" rows, most of them weeks old). The Board cleanup still never clears a card that was ever care or safety. */
  function careNow(it, careTrack, now, past){
    if(careTrack) return true;
    if(!care(it) || past) return false;
    const d = ms(it.due) != null ? ms(it.due) : ms(it.created_at);
    return d == null || now - d <= 12 * HOUR;
  }
  /* A promise made on a call, or a call nobody could read: never cleared by the cleanup */
  function promise(it){ const id = String(it && it.id || ''); return id.indexOf('cfp_') === 0 || id.indexOf('cfu_') === 0; }
  function whoOf(it){
    const k = lc(it.kind), d = lc(it.domain);
    if(it.applicant_id || d === 'recruiting_orientation' || /^(step1|step2|interview|offer|orientation|hepb|prn_link|last_chance|gone_quiet|axiscare_hire|invite_followup)/.test(k)) return 'applicant';
    if(k === 'new_lead' || k === 'new_family_call' || /^ops_lead_/.test(String(it.id || '')) || (it.lead_id && !it.client_ax)) return 'lead';
    if(it.client_ax || it.client_person_id || /^(client_care|family_enquiries|client_onboarding)$/.test(d) || /^(journey|family_|profile_intro|care_packet|plan_recheck|confirm_times|relationship)/.test(k)) return 'family';
    if(it.caregiver_ax || it.caregiver || /^(caregivers|caregiver_performance|scheduling_coverage|money)$/.test(d) || /^(coverage|staffing|missed_note|late_notice|caregiver)/.test(k)) return 'caregiver';
    return 'office';
  }
  function needOf(it, careTrack, now, past){
    const k = lc(it.kind), d = lc(it.domain);
    if(now == null ? care(it, careTrack) : careNow(it, careTrack, now, past)) return 'care';
    if(k === 'care_note') return 'note';
    if(k === 'review') return 'review';
    if(k === 'call_followup' || k === 'reply_needed' || k === 'missed_call' || /_reply$/.test(k)) return 'call';
    if(d === 'scheduling_coverage' || /^(coverage|staffing|confirm_times|late_notice|open_shift)/.test(k)) return 'schedule';
    if(d === 'recruiting_orientation' || d === 'training_compliance' || /^(step1|step2|interview|offer|orientation|hepb|prn_link|invite_followup|axiscare_hire|last_chance|gone_quiet)/.test(k)) return 'hiring';
    if(d === 'client_onboarding' || /^(family_welcome|journey|profile_intro|new_family_call|care_packet|new_lead)/.test(k)) return 'start';
    return 'other';
  }
  const NEED = { care:'Care or safety', note:'Shift-note flag', call:'Call or text back', schedule:'Scheduling', hiring:'Hiring', start:'Family start', approval:'Approval', review:'Review', other:'Other' };
  const WHO = { family:'Family or client', caregiver:'Caregiver', applicant:'Applicant', lead:'Lead', office:'Office' };
  /* when: 'late' | 'today' | 'later' (parked with a wake-up still ahead, or due after today) */
  function whenOf(it, now, parked){
    if(parked) return 'later';
    const d = ms(it.due); if(d == null) return 'today';
    const end = new Date(now); end.setHours(23, 59, 59, 999);
    if(d > end.getTime()) return 'later';
    const start = new Date(now); start.setHours(0, 0, 0, 0);
    return d < start.getTime() ? 'late' : 'today';
  }
  /* What the Do it button says (it always opens the card itself, where the real buttons are) */
  function doWord(it){
    const k = lc(it.kind);
    if(k === 'care_note') return 'Read the note';
    if(k === 'coverage' || k === 'open_shift') return 'Find cover';
    if(k === 'coverage_outcome') return 'Was it covered?';
    if(k === 'confirm_times') return 'Confirm times';
    if(k === 'call_followup') return 'See the call';
    if(k === 'new_family_call') return 'Make a lead';   /* her word 11-23: the card's Yes, lead / Not a lead, never only Call back */
    if(k === 'reply_needed' || k === 'missed_call' || k === 'family_call') return 'Call back';
    if(k === 'step1_countersign') return 'Countersign';
    if(k === 'review') return 'Review';
    if(k === 'send_problem') return 'Fix the send';
    if(k === 'journey') return 'Next step';
    if(!it.owner) return 'Take a look';
    return 'Open';
  }
  /* Rows more than 7 days past their day that the cleanup may clear (her pick 4) */
  function cleanable(it, now, careTrack){
    if(!it || it.status !== 'open' || care(it, careTrack) || promise(it)) return false;
    if(/^(journey|project)$/.test(lc(it.kind))) return false;
    const d = ms(it.due) != null ? ms(it.due) : ms(it.created_at);
    return d != null && now - d > 7 * DAY;
  }
  /* Her pick 2: the board opens on my rows plus care or safety nobody has taken */
  function startView(row, me){ return row.mine || (!row.owner && row.need === 'care'); }

  /* ── THE NEW LAYOUT (Samantha 2026-11-07: "I can't help but feel like we still haven't found the right Operations Board
     items, layout"; plan https://claude.ai/artifact/Ep6gjjMwVNnNLMFbGMZDsg; "Approve all picks"). Three lanes instead of one
     table: Waiting on us (people who called, texted or were promised a call back), Care today, Batches (same-kind work as
     one row with a count). An "Open shifts, next 7 days" card sits on top. "Was it covered?" questions are not shown. Cards
     more than 7 days old fold under "Older than a week", never care, never a promise. Owners see one line per teammate.
     Switch: ops_settings.ops_board_lanes_live (off). While off, owners can try it from "Try the new layout". ── */
  function lanesOn(settings){ return !!(settings && settings.ops_board_lanes_live === true); }
  const WAIT_KINDS = /^(reply_needed|missed_call|new_family_call|family_call)$/;
  const CARE_KINDS = /^(care_note|health_news|missed_note|profile_intro|open_shift|late_notice)$/;
  const HIRING = /^(step1|step2|interview|offer|orientation|hepb|prn_link|invite_followup|axiscare_hire|last_chance|gone_quiet)/;
  /* a call card that is a promise to get back to a person ("Text Cheryl the address", "...; update Joyce", Call back) */
  function waitPromise(it){
    if(!it || lc(it.kind) !== 'call_followup') return false;
    if(promise(it)) return true;
    return /(^|;\s*)(call|text|email|reply|resend|tell|let|update)\b/i.test(String(it.title || '')) || /^(call back|text the|email the)/i.test(String(it.next_action || ''));
  }
  /* which lane: 'hide' | 'wait' | 'care' | 'old' | 'batch' (row carries need and past from rows()) */
  function laneOf(it, row, now){
    const k = lc(it.kind);
    if(k === 'coverage_outcome') return 'hide';           /* her pick 4: stop asking "Was it covered?" */
    if(WAIT_KINDS.test(k) || waitPromise(it)) return 'wait';
    if(row && row.need === 'care') return 'care';
    const d = ms(it.due) != null ? ms(it.due) : ms(it.created_at), made = ms(it.created_at);
    if(CARE_KINDS.test(k) && !(row && row.past) && (made == null || now - made <= 36 * HOUR)) return 'care';
    if(!promise(it) && !care(it) && d != null && now - d > 7 * DAY) return 'old';
    return 'batch';
  }
  function batchOf(it, row){
    const k = lc(it.kind);
    if(row && row.kind === 'approval') return 'approval';
    if(k === 'family_welcome') return 'welcome';
    if(k === 'send_problem') return 'send';
    if(HIRING.test(k) || lc(it.domain) === 'recruiting_orientation') return 'hiring';
    if(k === 'call_followup') return 'calls';
    if(k === 'care_note') return 'notes';
    const n = row && row.need;
    return n === 'schedule' ? 'schedule' : n === 'start' ? 'start' : n === 'review' ? 'review' : 'other';
  }
  const BATCH = { approval:['Write-ups to approve', 'You approve them before they go out'], welcome:['Family welcomes to send', 'From the Family & Contacts tab'],
    send:['Texts or emails that didn\'t go out', 'Fix the number or email, then send again'], hiring:['Hiring steps waiting on the office', 'Step 1, Step 2, Hep B, orientation and more'],
    calls:['Office to-dos from calls', 'Things said on a call that need doing in AxisCare or the Hub'], notes:['Shift notes to read', 'Flags from caregivers\' notes'],
    schedule:['Scheduling', 'Times to confirm, coverage cases'], start:['Family start', 'New families getting started'], review:['Reviews', 'Waiting for a look'], other:['Other office work', 'Everything else'] };
  const BATCH_ORDER = ['approval', 'welcome', 'send', 'calls', 'hiring', 'schedule', 'start', 'notes', 'review', 'other'];
  /* one person shows once in Waiting: the same contact or phone number */
  function personKey(it){
    if(it.contact_id) return 'c:' + it.contact_id;
    const p = String(it.phone || it.phone10 || '').replace(/\D/g, '').slice(-10);
    return p.length === 10 ? 'p:' + p : '';
  }
  /* Open shifts, next N days: AxisCare's unassigned visits ({client,date,start,end,start24}) by day, from today */
  function weekOf(open, now, days){
    const out = [], pad = n => String(n).padStart(2, '0');
    for(let i = 0; i < days; i++){
      const d = new Date(now); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + i);
      const key = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
      const shifts = (open || []).filter(s => s && s.date === key).map(s => {
        const t = Date.parse(s.date + 'T' + (s.start24 || '23:59'));
        return { client:s.client || 'A client', start:s.start || '', end:s.end || '', at:t, soon:!isNaN(t) && t - now <= 48 * HOUR };
      }).sort((a, b) => (a.at || 0) - (b.at || 0));
      out.push({ key, day:d.toLocaleDateString('en-US', { weekday:'short' }), num:d.getDate(), shifts });
    }
    return out;
  }
  /* The week card's body (pure, 2026-11-07): a day AxisCare did not answer in full (incomplete_dates from
     axiscare-open-shifts) is never shown as "All covered"; it says it could not be read. */
  function weekCard(open, gaps, now, asked){
    const e = x => String(x == null ? '' : x).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
    const days = weekOf(open, now, 7), all = days.reduce((a, d) => a.concat(d.shifts), []), soon = all.filter(s => s.soon).length;
    const ask = asked || (() => false), nAsked = all.filter(ask).length;
    const g = Array.isArray(gaps) ? gaps : [], gap = k => g.indexOf(k) >= 0, nGap = days.filter(d => gap(d.key)).length;
    return '<div class="opl-week" id="oplWeek"><div class="opl-hd"><h3>Open shifts, next 7 days</h3><small>From AxisCare: visits with no caregiver. Fill them in AxisCare or open a coverage case.</small></div>'
      + '<div class="opl-days">' + days.map(d => '<div class="opl-day"><b>' + e(d.day + ' ' + d.num) + '</b>'
        + d.shifts.map(s => '<span class="opl-sh' + (s.soon ? ' soon' : '') + '">' + e((s.start || '') + ' ' + s.client) + (ask(s) ? '<small>team being asked</small>' : '') + '</span>').join('')
        + (gap(d.key) ? '<span class="opl-gap" style="color:var(--amber,#B45309);font-weight:700;">Couldn\'t read all of this day from AxisCare. Check AxisCare.</span>'
          : (d.shifts.length ? '' : '<span class="opl-ok">All covered</span>')) + '</div>').join('') + '</div>'
      + '<div class="opl-wf">' + (all.length ? '<b>' + all.length + '</b> open this week' + (soon ? ' · <b style="color:var(--red);">' + soon + ' within 48 hours</b>' : '') + (nAsked ? ' · ' + nAsked + ' already have the team being asked' : '')
        : (nGap ? 'No open shifts found on the days AxisCare answered.' : 'Every visit in the next 7 days has a caregiver.'))
        + (nGap ? ' · <b style="color:var(--amber,#B45309);">' + nGap + ' day' + (nGap === 1 ? '' : 's') + ' could not be fully read, so ' + (nGap === 1 ? 'it' : 'they') + ' may be missing open shifts</b>' : '') + ' · <button class="linklike" style="font:inherit;" onclick="switchTab(\'coverage\')">Open the coverage page</button></div></div>';
  }
  /* ── TODAY FIRST (Samantha 2026-11-19, looking at the three lanes with 294 cards open: "It's still more busy than
     helpful"; she said "Yes, build it" to the picture). The board opens on one short Today list: care today, people
     waiting on a call or text back, new family calls, and promises or call to-dos made in the last 2 days. One person is
     one row with one button. A promise or call to-do older than 2 days leaves Today for "Older promises and call to-dos"
     (nothing is closed). Everything else is quiet one-line lists under "Everything else, when you have time".
     Switch: ops_settings.ops_board_today_live. Until it is on, owners can try it from "Try the calmer board". ── */
  function todayOn(settings){ return !!(settings && settings.ops_board_today_live === true); }
  const FRESH = 2 * DAY;
  /* what a Waiting row is: 'reply' (someone is waiting to hear back) | 'newfam' | 'promise' | 'todo' */
  function waitType(it){
    const k = lc(it && it.kind);
    if(k === 'reply_needed' || k === 'missed_call' || k === 'family_call') return 'reply';
    if(k === 'new_family_call') return 'newfam';
    if(promise(it)) return 'promise';
    return /^call\s+back\b/i.test(String(it.title || '')) ? 'reply' : 'todo';
  }
  /* where a row sits now: 'today' | 'oldp' (older promise or call to-do) | its lane ('batch', 'old', 'hide') */
  function todayOf(it, lane, now){
    if(lane === 'care') return 'today';
    if(lane !== 'wait') return lane;
    const t = waitType(it); if(t === 'reply' || t === 'newfam') return 'today';
    const made = ms(it.created_at);
    return (made == null || now - made <= FRESH) ? 'today' : 'oldp';
  }
  /* a call card about a client's health or care (2026-11-19: Eddie's possible mini stroke sat under "Office to-dos from calls").
     It is on Today at any age, with the care rows, until a person closes it. */
  function careCall(it){ return !!it && lc(it.kind) === 'call_followup' && lc(it.domain) === 'client_care'; }
  /* one person, one row: the contact or phone when the card has one, else the name on it (never "Unknown caller") */
  function todayKey(it){
    const k = personKey(it); if(k) return k;
    const n = lc(it && it.about).replace(/\s+/g, ' ');
    if(!n || n.length < 3 || /unknown|not on file|do not know|\(phone lead\)/.test(n)) return '';
    return 'n:' + n;
  }
  /* rows [{it, lane, since}] that belong on Today, as one group per person: care first (newest first), then people
     waiting to hear back and new families (longest wait first), then fresh promises and call to-dos (oldest first) */
  function todayGroups(rows, now){
    const tierOf = r => waitType(r.it) === 'newfam' ? -1 : r.lane === 'care' ? 0 : (waitType(r.it) === 'reply' ? 1 : 2);   /* her word 11-23: possible new families on top */
    const by = {}, out = [];
    (rows || []).forEach(r => {
      const k = todayKey(r.it), g = (k && by[k]) || { key:k || 'i:' + r.it.id, rows:[] };
      if(k && !by[k]) by[k] = g; if(!g.rows.length) out.push(g);
      r.tier = tierOf(r); g.rows.push(r);
    });
    out.forEach(g => { g.rows.sort((a, b) => (a.tier - b.tier) || ((a.since || 0) - (b.since || 0))); g.top = g.rows[0]; g.tier = g.top.tier; g.since = g.top.since || 0; });
    return out.sort((a, b) => (a.tier - b.tier) || (a.tier === 0 ? b.since - a.since : a.since - b.since));
  }
  /* what a Today row says came in: a new family row says what the caller asked for, never "New family? NAME" */
  function todayWhat(it){
    const t = waitType(it), k = lc(it.kind), cut = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; };
    if(k === 'new_family_call'){ const d = String(it.detail || '').replace(/\s+/g, ' ').trim(), one = (d.match(/^.*?[.!?](\s|$)/) || [d])[0].trim(); return cut(one || it.title, 150); }
    if(k === 'reply_needed'){ const a = String(it.about || ''); let d = String(it.detail || it.title || ''); if(a && d.indexOf(a + ':') === 0) d = d.slice(a.length + 1); return cut(d, 150); }
    if(t === 'promise') return cut(String(it.title || '').replace(/^promise not kept yet:\s*/i, ''), 150);
    return cut(it.title || it.detail, 150);
  }
  /* ── THE CALLS BOARD (Samantha 2026-12-18: "i love the ai call reader - i almost only want cards to come from calls, to-dos
     from calls we take, then list of clients onboarding ... its still is just busy and not helpful"; "Yes, build it").
     Three tabs and nothing else: Call to-dos (cards the AI call reader made from calls, texts and voicemails), New families
     (callers the AI read as a family asking about care) and Clients starting (the Clients page's Starting care list, the same
     one). Every other kind of card stays where it is and is simply not shown here; nothing is closed or changed by this view.
     Call to-dos: one row per person or topic (the same contact, or three or more of the same words in the title within 3
     days: the WellSky outage cards from Tamiko, Tracy and the caregivers become one row). A card the check saw done says
     "Looks done" with Close it. A card more than 3 days old asks "Still needed?": Yes keeps it 3 more days, No closes it.
     Switch: ops_settings.ops_board_calls_live (off). While off, owners can try it from "Try the calls board". ── */
  function callsOn(settings){ return !!(settings && settings.ops_board_calls_live === true); }
  const CALL_TODO = /^(call_followup|reply_needed|missed_call|family_call|health_news)$/;
  function callTodo(it){ return !!it && CALL_TODO.test(lc(it.kind)); }
  function callFamily(it){ return !!it && lc(it.kind) === 'new_family_call'; }
  const STILL = 3 * DAY;
  /* "Still needed?": more than 3 days since it came in, or since someone last said Yes, still needed */
  /* 2026-12-19 "Still needed?" right away: Follow-ups found the call this card was made for was answered after all, but a person
     had already worked the card, so it was not closed (it.needs_check {why, at}, set by cc-followups). A Yes saved after that
     answers it; a No closes the card, and its Follow-ups row closes with it. */
  function finalAsk(it){
    if(!it || !it.needs_check || it.status !== 'open') return false;
    return (ms(it.still_needed_at) || 0) < (ms(it.needs_check.at) || 1);
  }
  function stillAsk(it, now){
    if(finalAsk(it)) return true;
    if(!it || (it.looks_done && !lookedNo(it))) return false;
    const a = Math.max(ms(it.created_at) || 0, ms(it.still_needed_at) || 0);
    return !!a && now - a > STILL;
  }
  /* the check said it looks done, and nobody has said Not yet since (the same rule the card itself uses) */
  function lookedNo(it){ return !!(it && it.looks_done_no && (ms(it.looks_done_no.at) || 0) >= (ms(it.looks_done && it.looks_done.at) || 0)); }
  function looksDone(it){ return !!(it && it.looks_done && it.status === 'open' && !lookedNo(it)); }
  const STOP = new Set(('the and for with from into onto about that this their them they she her his him our you your not but are was has have had will can '
    + 'once after before back call calls text texts email reply enter confirm tell let know update ask check send see get make need needs add set find plan '
    + 'follow today tomorrow monday tuesday wednesday thursday friday saturday sunday mon tue wed thu fri sat sun week day days time client clients caregiver '
    + 'family office care visit visits schedule axiscare hub new left still also any all she\'ll it\'s is it to of in on at by or if be up out how why who what when').split(/\s+/));
  /* the words a card's title is about, never the person's own name, plural s dropped from longer words */
  function topicWords(it){
    const names = new Set(lc(it && it.about).split(/[^a-z0-9]+/).filter(Boolean)), out = new Set();
    lc(it && it.title).replace(/^\s*promise not kept yet:\s*/, '').replace(/['’]s\b/g, '').split(/[^a-z0-9]+/).forEach(w => {
      if(w.length < 3 || /^\d/.test(w) || STOP.has(w) || names.has(w)) return;
      out.add(w.length > 4 ? w.replace(/s$/, '') : w);
    });
    return out;
  }
  /* rows [{it, since}] into groups: the same person (todayKey) or the same topic (3+ shared words, made within 3 days) */
  function callGroups(rows, now){
    /* 1 the same person is one group; 2 a person with only one card may join a topic: three or more of the same words as
       that topic's words, within 3 days of its first card (a person with several cards never joins a topic, so topics do
       not chain people together) */
    const list = (rows || []).slice().sort((a, b) => (a.since || 0) - (b.since || 0));
    const keys = list.map(r => todayKey(r.it)), by = {}, order = [];
    list.forEach((r, i) => { const k = keys[i] ? 'p:' + keys[i] : 'i:' + r.it.id; if(!by[k]){ by[k] = []; order.push(k); } by[k].push(r); });
    const seeds = [];
    order.slice().forEach(k => {
      if(by[k].length !== 1) return;
      const r = by[k][0], w = topicWords(r.it);
      const s = seeds.find(x => Math.abs((r.since || 0) - (x.since || 0)) <= STILL && [...w].filter(t => x.words.has(t)).length >= 3);
      if(s){ by[s.key].push(r); delete by[k]; w.forEach(t => s.words.add(t)); } else seeds.push({ key:k, words:w, since:r.since || 0 });
    });
    /* a card that came before the rest of its topic had grown: one more look, now that the topics are whole */
    seeds.forEach(x => {
      if(!by[x.key] || by[x.key].length !== 1) return;
      const s = seeds.find(y => y !== x && by[y.key] && by[y.key].length > 1 && Math.abs(x.since - y.since) <= STILL && [...x.words].filter(t => y.words.has(t)).length >= 3);
      if(s){ by[s.key].push(by[x.key][0]); delete by[x.key]; x.words.forEach(t => s.words.add(t)); }
    });
    const tier = g => g.health ? 0 : g.done ? 3 : g.reply ? 1 : 2;
    return Object.keys(by).map(k => {
      const rs = by[k].sort((a, b) => (a.since || 0) - (b.since || 0));
      const g = { key:'g:' + (keys[list.indexOf(rs[0])] || rs[0].it.id), rows:rs, top:rs[rs.length - 1],
        health:rs.some(r => careCall(r.it) || lc(r.it.kind) === 'health_news'),
        reply:rs.some(r => waitType(r.it) === 'reply'),
        done:rs.every(r => looksDone(r.it)),
        still:rs.length === 1 && stillAsk(rs[0].it, now),
        ask:rs.filter(r => finalAsk(r.it)).length,
        oldest:rs[0].since || 0, newest:rs[rs.length - 1].since || 0,
        topic:new Set(rs.map(r => todayKey(r.it) || r.it.id)).size > 1 };
      g.tier = tier(g);
      return g;
    }).sort((a, b) => (a.tier - b.tier) || (a.tier === 1 ? a.oldest - b.oldest : b.newest - a.newest));
  }
  /* the words on the "Still needed?" line */
  function stillText(it, since, now){
    if(finalAsk(it)) return String(it.needs_check.why || 'The call this came from was answered after all.');
    return 'It came in ' + waited(Math.max(since || 0, ms(it.still_needed_at) || 0), now) + ' ago.';
  }
  /* a call to-do row more than a week old (by its newest card): folded, never health and never Looks done */
  function oldRow(g, now){ return !!g && !g.health && !g.done && now - (g.newest || 0) > 7 * DAY; }
  const CORE = { liveOn, olderViews, care, careNow, promise, whoOf, needOf, whenOf, doWord, cleanable, startView, NEED, WHO,
    lanesOn, waitPromise, laneOf, batchOf, personKey, weekOf, weekCard, BATCH, BATCH_ORDER,
    todayOn, waitType, todayOf, todayKey, todayGroups, todayWhat, careCall, FRESH,
    callsOn, callTodo, callFamily, stillAsk, finalAsk, stillText, looksDone, topicWords, callGroups, oldRow, STILL };
  if(typeof module !== 'undefined' && module.exports){ module.exports = CORE; return; }

  /* ═══════════════════════════════════ in the Hub ═══════════════════════════════════ */
  const W = root;
  const D = () => { try{ return DATA || {}; }catch(e){ return {}; } };
  const esc = s => (typeof W.escapeHtmlComms === 'function' ? W.escapeHtmlComms(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c])));
  const settings = () => D().ops_settings || {};
  const on = () => liveOn(settings());
  const owner = () => { try{ return !!W.ccIsOwner(); }catch(e){ return false; } };
  const visible = () => on() || owner();
  const me = () => { try{ return lc(W.opsMeKey()); }catch(e){ return ''; } };
  /* a name, never an email address (with no staff list loaded, opsOwnerName hands the email back) */
  const name = e => { let n = ''; try{ n = (typeof W.opsOwnerName === 'function' && W.opsOwnerName(e)) || ''; }catch(_){}
    if(!n || n.indexOf('@') > 0){ const p = String(n || e).split('@')[0]; n = p.charAt(0).toUpperCase() + p.slice(1); } return n; };
  const ls = (k, v) => { try{ if(v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); }catch(e){} return null; };

  const S = { tile:'', open:'', clean:false, appr:false, started:false, older:false, f:{ when:'', who:'', need:'', owner:'start' } };
  try{ const s = JSON.parse(ls('opbF') || 'null'); if(s && typeof s === 'object') S.f = Object.assign(S.f, s); }catch(e){}
  const save = () => ls('opbF', JSON.stringify(S.f));

  function careTrackOf(it, c){ try{ return !!(W.TW && c && W.TW.track(it, c) === 'care'); }catch(e){ return false; } }
  function rows(){
    const now = Date.now(), m = me(), c = (W.TW && W.TW.ctx) ? W.TW.ctx() : null;
    const team = (W.TW && W.TW.on()) ? W.TW.teamIds() : new Set();
    const open = (D().ops_items || []).filter(i => i && i.status === 'open' && (typeof W.opsCanSee !== 'function' || W.opsCanSee(i)));
    const out = open.map(it => {
      const ct = careTrackOf(it, c), parked = typeof W.opsParked === 'function' && W.opsParked(it), past = typeof W.opsPastDay === 'function' && W.opsPastDay(it);
      const mine = !!m && (lc(it.owner) === m || (Array.isArray(it.also_for) && it.also_for.some(x => lc(x) === m)) || lc(it.claimed_by) === m);
      return { it, id:it.id, kind:'card', owner:lc(it.owner), mine, team:team.has(it.id), need:needOf(it, ct, now, past), who:whoOf(it), when:whenOf(it, now, parked),
        since:ms(it.created_at), past, clean:cleanable(it, now, ct) };
    });
    /* her pick 3: write-ups waiting on an approver are rows, only for the approve list */
    try{ if(typeof W.discMayApproveAny === 'function' && W.discMayApproveAny()) W.discForMe().forEach(a => out.push({ it:a, id:'appr_' + a.id, kind:'approval',
      owner:m, mine:true, team:false, need:'approval', who:'caregiver', when:'today', since:ms(a.created_at || a.submitted_at), past:false, clean:false })); }catch(e){}
    const R = { care:0, approval:1 }, W2 = { late:0, today:1, later:2 };
    return out.sort((a, b) => ((R[a.need] != null ? R[a.need] : 2) - (R[b.need] != null ? R[b.need] : 2)) || (W2[a.when] - W2[b.when]) || ((a.since || 0) - (b.since || 0)));
  }
  function pass(r, skip){
    const f = S.f, t = S.tile;
    if(t === 'care' && r.need !== 'care') return false;
    if(t === 'mine' && !r.mine) return false;
    if(t === 'today' && r.when === 'later') return false;
    if(t === 'later' && r.when !== 'later') return false;
    if(t === 'nobody' && r.owner) return false;
    if(skip !== 'when' && f.when && r.when !== f.when) return false;
    if(skip !== 'who' && f.who && r.who !== f.who) return false;
    if(skip !== 'need' && f.need && r.need !== f.need) return false;
    if(skip !== 'owner'){
      if(f.owner === 'start' && !t && !startView(r, me())) return false;
      if(f.owner === 'mine' && !r.mine) return false;
      if(f.owner === 'nobody' && r.owner) return false;
      if(f.owner === 'team' && !r.team) return false;
      if(f.owner && f.owner.indexOf('@') > 0 && r.owner !== f.owner) return false;
    }
    return true;
  }
  function count(){ if(!visible()) return 0; return rows().filter(r => r.need === 'care' && (!r.owner || r.mine)).length; }

  /* ── drawing ── */
  const CSS = '<style id="opbCss">'
    + '.opb-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:0 0 12px;}'
    + '.opb-tile{all:unset;box-sizing:border-box;cursor:pointer;background:var(--card,#fff);border:1px solid var(--border);border-radius:12px;padding:12px 14px;display:flex;flex-direction:column;gap:2px;}'
    + '.opb-tile:focus-visible{outline:2px solid var(--teal);outline-offset:2px;}.opb-tile.on{border-color:var(--teal);box-shadow:inset 0 0 0 1px var(--teal);}'
    + '.opb-tile b{font-size:26px;line-height:1;font-variant-numeric:tabular-nums;color:var(--navy);}.opb-tile.red b{color:var(--red);}.opb-tile.gold b{color:var(--amber);}.opb-tile.teal b{color:var(--teal);}'
    + '.opb-tile span{font-weight:700;font-size:14px;}.opb-tile small{color:var(--text-muted);font-size:12px;}'
    + '.opb-menus{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 10px;}.opb-menus label{display:flex;align-items:center;gap:6px;border:1px solid var(--border);border-radius:999px;padding:3px 6px 3px 12px;font-size:13px;color:var(--text-muted);}'
    + '.opb-menus select{border:0;background:transparent;font-weight:600;font-size:13px;width:auto;padding:2px;}'
    + '.opb-wrap{overflow-x:auto;}.opb{width:100%;border-collapse:collapse;font-size:13.5px;min-width:980px;}'
    + '.opb th{text-align:left;font-size:12px;color:var(--text-muted);padding:8px;border-bottom:1px solid var(--border);}'
    + '.opb td{padding:9px 8px;border-bottom:1px solid var(--border);vertical-align:top;}'
    + '.opb tr.opb-red>td:first-child{box-shadow:inset 4px 0 0 var(--red);}.opb tr.opb-gold>td:first-child{box-shadow:inset 4px 0 0 var(--amber);}'
    + '.opb-name{font-weight:700;color:var(--navy);}.opb-sub{color:var(--text-muted);font-size:12px;}'
    + '.opb-need{display:inline-block;border-radius:6px;padding:1px 8px;font-weight:600;font-size:12px;background:var(--bg);}.opb-need.care{background:var(--red-bg);color:var(--red);}'
    + '.opb-when{display:inline-block;border-radius:6px;padding:1px 8px;font-weight:700;font-size:12px;background:var(--amber-bg);color:var(--amber);}.opb-when.late{background:var(--red-bg);color:var(--red);}.opb-when.later{background:var(--bg);color:var(--navy);}'
    + '.opb button{padding:5px 11px;font-size:12.5px;margin:0 4px 4px 0;white-space:nowrap;}'
    + '.opb-card td{background:var(--bg);padding:10px 12px;}'
    + '</style>';
  function waited(t, now){
    if(!t) return '';
    const m = Math.max(0, Math.round((now - t) / 60000));
    if(m < 60) return m + ' m'; if(m < 24 * 60) return Math.floor(m / 60) + ' h ' + (m % 60) + ' m';
    return Math.floor(m / 1440) + ' d';
  }
  function tiles(all){
    const T = [
      { k:'care', n:all.filter(r => r.need === 'care').length, t:'Care or safety', h:'Anyone\'s, right now', c:'red' },
      { k:'mine', n:all.filter(r => r.mine).length, t:'Yours', h:'Everything you own', c:'teal' },
      { k:'today', n:all.filter(r => r.when !== 'later' && (r.mine || !r.owner)).length, t:'Today', h:'Due or late, yours and nobody\'s', c:'gold' },
      { k:'later', n:all.filter(r => r.when === 'later' && r.mine).length, t:'Later this week', h:'Waiting, with a day to come back', c:'' },
      { k:'nobody', n:all.filter(r => !r.owner).length, t:'Nobody\'s yet', h:'Take it from here', c:'' }
    ];
    return '<div class="opb-tiles">' + T.map(x => '<button class="opb-tile ' + x.c + (S.tile === x.k ? ' on' : '') + '" aria-pressed="' + (S.tile === x.k) + '" onclick="OPB.tile(\'' + x.k + '\')">'
      + '<b>' + x.n + '</b><span>' + esc(x.t) + '</span><small>' + esc(x.h) + '</small></button>').join('') + '</div>';
  }
  function menus(all){
    const sel = (id, label, key, opts) => '<label for="' + id + '">' + label + ' <select id="' + id + '" onchange="OPB.set(\'' + key + '\',this.value)">'
      + opts.map(([v, t]) => '<option value="' + esc(v) + '"' + (S.f[key] === v ? ' selected' : '') + '>' + esc(t) + '</option>').join('') + '</select></label>';
    const people = [...new Set(all.map(r => r.owner).filter(Boolean))].sort((a, b) => name(a).localeCompare(name(b)));
    return '<div class="opb-menus">'
      + sel('opbWhen', 'When', 'when', [['', 'All'], ['late', 'Late'], ['today', 'Today'], ['later', 'Later this week']])
      + sel('opbWho', 'Who', 'who', [['', 'All']].concat(Object.keys(WHO).map(k => [k, WHO[k]])))
      + sel('opbNeed', 'Need', 'need', [['', 'All']].concat(Object.keys(NEED).map(k => [k, NEED[k]])))
      + sel('opbOwner', 'Owner', 'owner', [['start', 'Mine + care nobody has'], ['mine', 'Me'], ['', 'Everyone'], ['nobody', 'Nobody yet']]
          .concat(W.TW && W.TW.on() ? [['team', 'On duty pile (Team Work)']] : []).concat(people.map(p => [p, name(p)])))
      + '</div>';
  }
  function rowHtml(r, now){
    const it = r.it, id = esc(r.id);
    if(r.kind === 'approval'){
      return '<tr class="opb-gold" data-id="' + id + '"><td><div class="opb-name">' + esc(it.caregiver || 'Write-up') + '</div><div class="opb-sub">Caregiver</div></td>'
        + '<td>' + esc((it.level ? it.level + ': ' : '') + (it.reason || '')) + '</td><td><span class="opb-need">Approval</span></td>'
        + '<td>You approve it</td><td><span class="opb-when">Today</span></td><td>' + esc(waited(r.since, now)) + '</td>'
        + '<td><button class="primary" onclick="OPB.approvals()">Review</button></td><td></td><td></td></tr>';
    }
    /* "(phone lead)" is the old placeholder for no name (2026-10-15), not a name */
    const title = (/^\s*\(phone lead\)\s*$/i.test(String(it.about || '')) ? 'Name not on file' : (it.about || it.title || '')), what = (it.about && it.title && it.about !== it.title) ? it.title : (it.detail || '');
    const kindWord = typeof W.opsKindLabel === 'function' ? W.opsKindLabel(it) : it.kind;
    const ownerCell = r.owner ? esc(it.owner_name || name(r.owner)) + (r.team ? '<div class="opb-sub">On duty pile</div>' : '')
      : '<button class="primary" onclick="opsTakeIt(\'' + id + '\')">Take it</button>';
    const whenCell = '<span class="opb-when ' + r.when + '">' + (r.when === 'late' ? 'Late' : r.when === 'later' ? 'Back ' + esc(String(it.check_back || it.due || '').slice(5, 10).replace('-', '/')) : 'Today') + '</span>'
      + (r.past ? '<div class="opb-sub">Its day has passed</div>' : '');
    const openNow = S.open === r.id;
    const closes = !/^(journey|project)$/.test(lc(it.kind));
    let h = '<tr class="' + (r.need === 'care' ? 'opb-red' : r.when !== 'later' ? 'opb-gold' : '') + '" data-id="' + id + '">'
      + '<td><div class="opb-name">' + esc(title) + '</div><div class="opb-sub">' + esc(WHO[r.who]) + ' · ' + esc(kindWord) + '</div></td>'
      + '<td>' + esc(String(what).slice(0, 220)) + (it.detail && what !== it.detail ? '<div class="opb-sub">“' + esc(String(it.detail).slice(0, 160)) + '”</div>' : '') + '</td>'
      + '<td><span class="opb-need' + (r.need === 'care' ? ' care' : '') + '">' + esc(NEED[r.need]) + '</span></td>'
      + '<td>' + ownerCell + '</td><td>' + whenCell + '</td><td style="font-variant-numeric:tabular-nums;">' + esc(waited(r.since, now)) + (W.CT ? '<div>' + W.CT.badge(r.id) + '</div>' : '') + '</td>'
      + '<td><button class="' + (openNow ? 'ghost' : 'primary') + '" aria-expanded="' + openNow + '" onclick="OPB.toggle(\'' + id + '\')">' + (openNow ? 'Close' : esc(doWord(it))) + '</button></td>'
      + '<td id="opbmv_' + id + '"><button class="ghost" onclick="opsWaitOpen(\'' + id + '\',\'opbmv_' + id + '\')">Later this week</button></td>'
      + '<td id="opbdn_' + id + '">' + (closes ? '<button class="ghost" onclick="opsClose(\'' + id + '\',\'opbdn_' + id + '\')">Done</button>' : '') + '</td></tr>';
    if(openNow && typeof W.myWorkCard === 'function') h += '<tr class="opb-card"><td colspan="9">' + W.myWorkCard(it, -1) + (W.CS ? W.CS.panel(it) : '') + (W.CT ? W.CT.thread(it) : '') + '</td></tr>';
    return h;
  }
  function cleanHtml(all){
    if(!owner()) return '';
    const L = all.filter(r => r.clean), last = W.MWTidy && W.MWTidy.state && W.MWTidy.state.last;
    let h = '';
    if(last && last.why === 'Board cleanup' && last.ids && last.ids.length)
      h += '<div class="card" style="padding:9px 14px;margin:0 0 10px;background:#E7F6EC;color:#1E6B45;font-size:13px;">Board cleanup cleared ' + last.ids.length + ' card' + (last.ids.length === 1 ? '' : 's')
        + '. <button class="linklike" style="font:inherit;" onclick="OPB.undo()">Undo</button> (for one day)</div>';
    if(!L.length) return h;
    if(!S.clean) return h + '<div class="field-note" style="margin:0 0 10px;">Owners: ' + L.length + ' open card' + (L.length === 1 ? ' is' : 's are')
      + ' more than 7 days past its day. <button class="linklike" style="font:inherit;" onclick="OPB.cleanOpen()">Board cleanup</button></div>';
    const by = {}; L.forEach(r => { const k = r.owner || 'nobody'; by[k] = (by[k] || 0) + 1; });
    return h + '<div class="card" style="padding:14px 16px;margin:0 0 12px;border:2px solid var(--navy);"><b style="color:var(--navy);">Board cleanup: clear ' + L.length + ' old card' + (L.length === 1 ? '' : 's') + '?</b>'
      + '<div class="field-note" style="margin:6px 0;">Every open card more than 7 days past its day. Never care or safety, never a promise made on a call, never a client\'s journey step. '
      + Object.keys(by).sort((a, b) => by[b] - by[a]).map(k => esc(k === 'nobody' ? 'Nobody' : name(k)) + ' ' + by[k]).join(' · ') + '</div>'
      + '<div class="field-note" style="margin:0 0 8px;">Each card closes with the reason "Board cleanup", your name and the time. Nothing is deleted and nothing is sent. Undo reopens them for one day.</div>'
      + '<button class="primary" style="padding:7px 16px;" onclick="OPB.cleanGo(this)">Clear them</button> <button class="ghost" style="padding:7px 14px;" onclick="OPB.cleanClose()">Cancel</button></div>';
  }
  function olderHtml(){
    if(!on() || !olderViews(settings(), Date.now())) return '';
    const was = S.older; S.older = true;   /* the full list of tabs, not just the board */
    let T = [];
    try{ T = typeof W.myWorkTabs === 'function' ? W.myWorkTabs(typeof W.myWorkBuckets === 'function' ? W.myWorkBuckets() : null).filter(([k]) => k !== 'board') : []; }catch(e){}
    S.older = was;
    return '<div class="field-note" style="margin-top:14px;text-align:center;">Older views, for one week: '
      + T.map(([k, l]) => '<button class="linklike" style="font:inherit;" onclick="OPB.older(\'' + k + '\')">' + esc(l) + '</button>').join(' · ') + '</div>';
  }
  /* ═══ the new layout ═══ */
  /* on: everyone gets it, though an owner can still pick the table; off: only an owner who chose to try it */
  const lanesView = () => { const pref = ls('opbLanes'); if(owner() && pref === '0') return false; return lanesOn(settings()) || (owner() && pref === '1'); };
  const L = { who:'mine', bopen:'', oldOpen:false, week:undefined, weekAt:0, weekErr:'' };
  const LCSS = '<style id="opbLaneCss">'
    + '.opl-week{background:var(--card,#fff);border:1px solid var(--border);border-radius:12px;padding:12px 14px;margin:0 0 14px;}'
    + '.opl-week h3,.opl-lane h3{margin:0;font-size:16px;color:var(--navy);}.opl-hd{display:flex;justify-content:space-between;align-items:baseline;gap:6px 12px;flex-wrap:wrap;margin:0 0 10px;}'
    + '.opl-hd small{color:var(--text-muted);font-size:12.5px;}'
    + '.opl-days{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;}'
    + '.opl-day{background:var(--bg);border-radius:8px;padding:8px 6px;display:flex;flex-direction:column;gap:5px;min-height:78px;min-width:0;}'
    + '.opl-day b{font-size:13px;color:var(--navy);}.opl-sh{font-size:12.5px;font-weight:700;background:var(--amber-bg);color:var(--amber);border-radius:5px;padding:3px 6px;overflow-wrap:anywhere;}'
    + '.opl-sh.soon{background:var(--red-bg);color:var(--red);}.opl-sh small{display:block;font-weight:600;opacity:.85;}.opl-ok{font-size:12px;color:var(--green,#1E6B45);}'
    + '.opl-wf{font-size:13px;color:var(--text-muted);margin-top:8px;}'
    + '.opl-tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:0 0 14px;}'
    + '.opl-tile{all:unset;box-sizing:border-box;cursor:pointer;background:var(--card,#fff);border:1px solid var(--border);border-radius:12px;padding:10px 14px;display:flex;flex-direction:column;gap:2px;}'
    + '.opl-tile:focus-visible{outline:2px solid var(--teal);outline-offset:2px;}.opl-tile b{font-size:26px;line-height:1;font-variant-numeric:tabular-nums;}'
    + '.opl-tile.w b{color:var(--teal);}.opl-tile.c b{color:var(--red);}.opl-tile.b b{color:var(--amber);}.opl-tile span{font-weight:700;font-size:14px;}.opl-tile small{color:var(--text-muted);font-size:12px;}'
    + '.opl-lane{background:var(--card,#fff);border:1px solid var(--border);border-radius:12px;margin:0 0 14px;overflow:hidden;}'
    + '.opl-lane .opl-hd{padding:10px 14px;margin:0;border-bottom:1px solid var(--border);}'
    + '.opl-lane.n{box-shadow:inset 4px 0 0 #1F7A8C;}.opl-lane.w{box-shadow:inset 4px 0 0 var(--teal);}.opl-lane.c{box-shadow:inset 4px 0 0 var(--red);}.opl-lane.b{box-shadow:inset 4px 0 0 var(--amber);}'
    + '.opl-row{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,2fr) auto auto;gap:8px 14px;align-items:center;padding:10px 14px;border-bottom:1px solid var(--border);}'
    + '.opl-row:last-child{border-bottom:0;}.opl-who b{display:block;color:var(--navy);}.opl-sub{color:var(--text-muted);font-size:12.5px;}'
    + '.opl-what{font-size:13.5px;}.opl-t{font-size:12.5px;font-variant-numeric:tabular-nums;color:var(--text-muted);white-space:nowrap;}.opl-t.long{color:var(--red);font-weight:700;}'
    + '.opl-btns{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;}.opl-btns button,.opl-brow button{padding:5px 12px;font-size:12.5px;white-space:nowrap;}'
    + '.opl-card{padding:10px 14px;background:var(--bg);border-bottom:1px solid var(--border);}'
    + '.opl-brow{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:12px;align-items:center;padding:10px 14px;border-bottom:1px solid var(--border);}'
    + '.opl-brow .n{font-size:20px;font-weight:700;color:var(--amber);min-width:2.2ch;text-align:right;font-variant-numeric:tabular-nums;}'
    + '.opl-in{background:var(--bg);border-bottom:1px solid var(--border);}.opl-in .opl-row{background:transparent;}'
    + '.opl-none{padding:14px;color:var(--text-muted);font-size:13.5px;}.opl-foot{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:13px;color:var(--text-muted);margin:4px 0 0;}'
    + '@media (max-width:700px){.opl-days{grid-template-columns:1fr;}.opl-day{min-height:0;flex-direction:row;flex-wrap:wrap;align-items:center;}.opl-day b{min-width:4.5em;}'
    + '.opl-tiles{grid-template-columns:1fr;}.opl-row{grid-template-columns:minmax(0,1fr) auto;}.opl-row .opl-what,.opl-row .opl-btns{grid-column:1/-1;}.opl-row .opl-btns{justify-content:flex-start;}}'
    + '</style>';
  /* Open shifts: the same AxisCare lookup the manager strip uses (2 weeks there, 7 days here), once per 15 minutes */
  async function loadWeek(){
    if(L.week === null) return;
    if(L.week !== undefined && Date.now() - L.weekAt < 15 * 60000) return;
    L.week = null;
    try{
      const anon = (typeof COMMS_ANON !== 'undefined') ? COMMS_ANON : '';
      const r = await fetch('https://rdqujxiycycwhskyvrwa.supabase.co/functions/v1/axiscare-open-shifts', { method:'POST',
        headers:{ 'x-hub-token':await W.trainHubTok(), 'apikey':anon, 'Authorization':'Bearer ' + anon, 'Content-Type':'application/json' }, body:JSON.stringify({ days:7 }) });
      const d = await r.json();
      if(d && d.error){ L.week = []; L.weekErr = String(d.error).indexOf('403') >= 0 ? 'AxisCare said no (403): the API token needs Visits read.' : 'Couldn\'t load open shifts from AxisCare.'; }
      else { L.week = (d && d.open) || []; L.weekErr = ''; L.weekGap = (d && Array.isArray(d.incomplete_dates)) ? d.incomplete_dates : []; }   /* 2026-11-07: days AxisCare did not answer in full */
    }catch(e){ L.week = []; L.weekErr = 'Couldn\'t reach the open-shifts lookup. Check your connection.'; }
    L.weekAt = Date.now();
    if(MYWORK_ON_BOARD()) redraw();
  }
  const MYWORK_ON_BOARD = () => { try{ return typeof MYWORK_TAB !== 'undefined' && MYWORK_TAB === 'board'; }catch(e){ return false; } };
  function weekHtml(now){
    if(L.week === undefined || L.week === null) return '<div class="opl-week"><div class="opl-hd"><h3>Open shifts, next 7 days</h3><small>Checking AxisCare…</small></div></div>';
    if(L.weekErr) return '<div class="opl-week"><div class="opl-hd"><h3>Open shifts, next 7 days</h3></div><div class="opl-wf">' + esc(L.weekErr) + '</div></div>';
    const asked = s => (D().ops_items || []).some(i => i && i.status === 'open' && lc(i.kind) === 'coverage' && i.about && lc(i.about) === lc(s.client));
    return weekCard(L.week, L.weekGap, now, asked);
  }
  function laneRow(r, now){
    const it = r.it, id = esc(r.id), openNow = S.open === r.id;
    if(r.kind === 'approval') return '<div class="opl-row" data-id="' + id + '"><div class="opl-who"><b>' + esc(it.caregiver || 'Write-up') + '</b><span class="opl-sub">Caregiver</span></div>'
      + '<div class="opl-what">' + esc((it.level ? it.level + ': ' : '') + (it.reason || '')) + '</div><div class="opl-t">' + esc(waited(r.since, now)) + '</div>'
      + '<div class="opl-btns"><button class="primary" onclick="OPB.approvals()">Review</button></div></div>';
    const nf = lc(it.kind) === 'new_family_call';
    let who = /^\s*\(phone lead\)\s*$/i.test(String(it.about || '')) ? 'Name not on file' : (it.about || it.title || '');
    if(nf && /^unknown caller$/i.test(who)) who = 'New caller';   /* 11-23: a new family row says what they asked for, never "New family? Unknown caller" */
    const fu = lc(it.kind) === 'reply_needed';
    const what = nf ? todayWhat(it) : fu ? String(it.detail || it.title || '').replace(it.about ? new RegExp('^' + String(it.about).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ':\\s*') : /^$/, '') :(it.about && it.title && it.about !== it.title) ? it.title : (it.detail || '');
    const sub = [fu ? 'Called or texted' : WHO[r.who], r.owner && !r.mine ? (it.owner_name || name(r.owner)) : (!r.owner ? 'Nobody yet' : '')].filter(Boolean).join(' · ');
    const long = r.since && now - r.since > 12 * HOUR;
    let h = '<div class="opl-row" data-id="' + id + '"><div class="opl-who"><b>' + esc(who) + '</b><span class="opl-sub">' + esc(sub) + (r.dupe ? ' · also on a call card' : '') + '</span></div>'
      + '<div class="opl-what">' + esc(String(what).slice(0, 200)) + (it.next_action && !fu ? '<div class="opl-sub">' + esc(String(it.next_action).slice(0, 140)) + '</div>' : '') + '</div>'
      + '<div class="opl-t' + (long ? ' long' : '') + '">' + esc(waited(r.since, now)) + '</div>'
      + '<div class="opl-btns">' + (W.CT ? W.CT.badge(r.id) : '') + (!r.owner ? '<button class="ghost" onclick="opsTakeIt(\'' + id + '\')">Take it</button>' : '')
      + '<button class="' + (openNow ? 'ghost' : 'primary') + '" aria-expanded="' + openNow + '" onclick="OPB.toggle(\'' + id + '\')">' + (openNow ? 'Close' : esc(doWord(it))) + '</button>'
      + (!/^(journey|project)$/.test(lc(it.kind)) ? '<span id="opldn_' + id + '"><button class="ghost" onclick="opsClose(\'' + id + '\',\'opldn_' + id + '\')">Done</button></span>' : '') + '</div></div>';
    if(openNow && typeof W.myWorkCard === 'function') h += '<div class="opl-card">' + W.myWorkCard(it, -1) + (W.CS ? W.CS.panel(it) : '') + (W.CT ? W.CT.thread(it) : '') + '</div>';
    return h;
  }
  /* the pieces of the new layout, from the same rows the table uses (pure enough to test in the page) */
  function laneModel(){
    const now = Date.now(), all = rows(), m = me();
    const scope = r => L.who === 'all' || r.mine || !r.owner;
    const lanes = { wait:[], care:[], batch:[], old:[], hide:[] };
    all.forEach(r => { r.lane = r.kind === 'approval' ? 'batch' : laneOf(r.it, r, now); lanes[r.lane].push(r); });
    /* one person once in Waiting: a Follow-ups row wins over a call card for the same contact */
    const seen = {};
    lanes.wait.sort((a, b) => (lc(a.it.kind) === 'reply_needed' ? 0 : 1) - (lc(b.it.kind) === 'reply_needed' ? 0 : 1));
    lanes.wait = lanes.wait.filter(r => { const k = personKey(r.it); if(!k) return true; if(seen[k]){ seen[k].dupe = true; lanes.batch.push(Object.assign(r, { lane:'batch' })); return false; } seen[k] = r; return true; });
    const byWait = (a, b) => (a.since || 0) - (b.since || 0);
    const team = {};
    if(owner()) lanes.wait.forEach(r => { if(r.owner && !r.mine){ const t = team[r.owner] || (team[r.owner] = { n:0, oldest:null }); t.n++; if(r.since && (t.oldest == null || r.since < t.oldest)) t.oldest = r.since; } });
    const batches = {};
    lanes.batch.filter(scope).forEach(r => { const k = batchOf(r.it, r); (batches[k] = batches[k] || []).push(r); });
    /* her word 11-23: possible new families pop to the top, in their own lane above everything else */
    const isNf = r => lc(r.it.kind) === 'new_family_call';
    const newfam = lanes.wait.filter(r => isNf(r) && scope(r)).sort(byWait);
    lanes.wait = lanes.wait.filter(r => !isNf(r));
    return { now, me:m, newfam, wait:lanes.wait.filter(scope).sort(byWait), care:lanes.care.filter(scope).sort(byWait), batches, old:lanes.old.filter(scope).sort(byWait), hidden:lanes.hide.length, team };
  }
  function renderLanes(wrap){
    if(!document.getElementById('opbCss')){ const t = document.createElement('div'); t.innerHTML = CSS; document.head.appendChild(t.firstChild); }
    if(!document.getElementById('opbLaneCss')){ const t = document.createElement('div'); t.innerHTML = LCSS; document.head.appendChild(t.firstChild); }
    loadWeek();
    const M = laneModel(), now = M.now, bk = BATCH_ORDER.filter(k => M.batches[k] && M.batches[k].length);
    /* lists from other tabs, one row each (board-feeds.js, her rule 2026-11-12: if it needs a person, it is on the board) */
    let feedHtml = '', feeds = []; try{ if(W.BF){ feedHtml = W.BF.html(); feeds = W.BF.rows(); } }catch(e){}
    const bn = bk.reduce((a, k) => a + M.batches[k].length, 0) + feeds.reduce((a, r) => a + r.n, 0);
    let h = '';
    if(!lanesOn(settings())) h += '<div class="card" style="padding:10px 14px;margin:0 0 12px;background:var(--amber-bg);color:var(--amber);font-size:13.5px;"><b>New layout, practice.</b> Only you see it; everyone else sees the table. '
      + 'When it looks right, turn on "Operations Board: new layout" on the Owners Hub Admin page. <button class="linklike" style="font:inherit;" onclick="OPB.lanesTry(false)">Back to the table</button></div>';
    if(owner()) h += '<div class="field-note" style="margin:0 0 10px;"><b>New:</b> a calmer board. One short Today list, one row per person, everything else folded. '
      + '<button class="linklike" style="font:inherit;" onclick="OPB.todayTry(true)">Try the calmer board</button> (only you see it)</div>';
    if(W.CT) h += W.CT.strip();   /* card conversations (card-threads.js): For you on top */
    h += '%%OPL_NEWFAM%%';
    h += weekHtml(now);
    const oldestW = M.wait.length ? waited(M.wait[0].since, now) : '';
    h += '<div class="opl-tiles">'
      + '<button class="opl-tile w" onclick="OPB.jump(\'oplWait\')"><b>' + M.wait.length + '</b><span>Waiting on us</span><small>' + (oldestW ? 'oldest ' + esc(oldestW) : 'Nobody waiting') + '</small></button>'
      + '<button class="opl-tile c" onclick="OPB.jump(\'oplCare\')"><b>' + M.care.length + '</b><span>Care today</span><small>' + (M.care.length ? 'Care or safety, today' : 'Nothing right now') + '</small></button>'
      + '<button class="opl-tile b" onclick="OPB.jump(\'oplBatch\')"><b>' + (bk.length + feeds.length) + '</b><span>Batches</span><small>' + bn + ' item' + (bn === 1 ? '' : 's') + ' in all</small></button></div>';
    if(owner()) h += '<div class="field-note" style="margin:-6px 0 12px;">Showing ' + (L.who === 'all' ? 'everyone\'s work' : 'yours and nobody\'s') + ' · <button class="linklike" style="font:inherit;" onclick="OPB.lanesWho(\'' + (L.who === 'all' ? 'mine' : 'all') + '\')">' + (L.who === 'all' ? 'Show only mine and nobody\'s' : 'Show everyone') + '</button></div>';
    const lane = (key, cls, title, small, list) => '<div class="opl-lane ' + cls + '" id="' + key + '"><div class="opl-hd"><h3>' + esc(title) + '</h3><small>' + esc(small) + '</small></div>'
      + (list.length ? list.map(r => laneRow(r, now)).join('') : '<div class="opl-none">' + (key === 'oplWait' ? 'Nobody is waiting on a call or text back.' : 'Nothing here right now.') + '</div>') + '</div>';
    h = h.replace('%%OPL_NEWFAM%%', M.newfam.length ? lane('oplNew', 'n', 'Possible new families', 'Calls the AI read as a family asking about care. Make a lead, or say who it was. Longest wait first.', M.newfam) : '');
    h += lane('oplWait', 'w', 'Waiting on us', 'Called, texted or promised a call back. Longest wait first. Follow-ups rows close themselves when the office line calls or texts back.', M.wait);
    h += lane('oplCare', 'c', 'Care today', 'Shift-note flags, health news, a call before a first visit, an open shift soon', M.care);
    h += '<div class="opl-lane b" id="oplBatch"><div class="opl-hd"><h3>Batches</h3><small>Same kind of work, done in one sitting</small></div>'
      + (bk.length ? bk.map(k => { const list = M.batches[k], open = L.bopen === k;
        const names = list.slice(0, 3).map(r => r.kind === 'approval' ? (r.it.caregiver || 'Write-up') : (r.it.about || r.it.title || '')).filter(Boolean).join(', ');
        return '<div class="opl-brow" data-batch="' + k + '"><div class="n">' + list.length + '</div><div><b>' + esc(BATCH[k][0]) + '</b><div class="opl-sub">' + esc(names ? names + (list.length > 3 ? ' and ' + (list.length - 3) + ' more' : '') : BATCH[k][1]) + '</div></div>'
          + '<button class="' + (open ? 'ghost' : 'primary') + '" aria-expanded="' + open + '" onclick="OPB.batch(\'' + k + '\')">' + (open ? 'Close' : 'Open') + '</button></div>'
          + (open ? '<div class="opl-in">' + list.map(r => laneRow(r, now)).join('') + '</div>' : ''); }).join('') : (feedHtml ? '' : '<div class="opl-none">Nothing to batch right now.</div>')) + feedHtml + '</div>';
    const foot = [];
    if(M.old.length) foot.push('<button class="linklike" style="font:inherit;" aria-expanded="' + L.oldOpen + '" onclick="OPB.oldToggle()">' + (L.oldOpen ? 'Hide' : 'Show') + ' ' + M.old.length + ' older than a week</button>');
    const T = Object.keys(M.team).sort((a, b) => M.team[b].n - M.team[a].n);
    if(T.length) foot.push('Team: ' + T.map(e => esc(name(e)) + ' ' + M.team[e].n + ' waiting' + (M.team[e].oldest ? ', oldest ' + esc(waited(M.team[e].oldest, now)) : '')).join(' · '));
    if(M.hidden) foot.push(M.hidden + ' "Was it covered?" question' + (M.hidden === 1 ? ' is' : 's are') + ' no longer shown here');
    if(owner()) foot.push('<button class="linklike" style="font:inherit;" onclick="OPB.lanesTry(false)">See the table</button>');
    if(foot.length) h += '<div class="opl-foot">' + foot.join('<span aria-hidden="true">·</span>') + '</div>';
    if(L.oldOpen && M.old.length) h += '<div class="opl-lane" id="oplOld" style="margin-top:10px;"><div class="opl-hd"><h3>Older than a week</h3><small>Not care or safety, not a promise. Close what is done.</small></div>' + M.old.map(r => laneRow(r, now)).join('') + '</div>';
    if(window.CFU && !(settings().cc_followups_live === true)) h += '<div class="field-note" style="margin:10px 0 0;">Calls and texts from Follow-ups join Waiting on us once Follow-ups is turned on.</div>';
    wrap.innerHTML = h + olderHtml();
  }

  /* ── Today first, in the Hub (2026-11-19) ── */
  const T = { more:false, lists:false, week:false, oldp:false, CAP:6 };
  /* on: everyone gets it, though an owner can still go back; off: only an owner who chose to try it */
  const todayView = () => { const pref = ls('opbToday'); if(owner() && pref === '0') return false; return todayOn(settings()) || (owner() && pref === '1'); };
  const TCSS = '<style id="opbTodayCss">'
    + '.opt-card{background:var(--card,#fff);border:1px solid var(--border);border-radius:12px;margin:0 0 14px;overflow:hidden;}'
    + '.opt-hd{display:flex;justify-content:space-between;align-items:baseline;gap:6px 12px;flex-wrap:wrap;padding:12px 14px;}'
    + '.opt-hd h3{margin:0;font-size:17px;color:var(--navy);display:inline;}.opt-hd small,.opt-hd span{color:var(--text-muted);font-size:13px;}'
    + '.opt-row{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,2.2fr) 4.5em auto;gap:8px 14px;align-items:center;padding:10px 14px;border-top:1px solid var(--border);}'
    + '.opt-row .opl-who b{display:block;color:var(--navy);}.opt-row.care{box-shadow:inset 4px 0 0 var(--red);}'
    + '.opt-what{font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}.opt-t{font-size:12.5px;color:var(--text-muted);text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;}'
    + '.opt-btns{display:flex;gap:6px;justify-content:flex-end;}.opt-btns button{padding:5px 12px;font-size:12.5px;white-space:nowrap;}'
    + '.opt-line{all:unset;box-sizing:border-box;cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:12px;width:100%;padding:10px 14px;border-top:1px solid var(--border);font-size:14px;color:var(--text-muted);}'
    + '.opt-line:hover{background:var(--bg);}.opt-line:focus-visible{outline:2px solid var(--teal);outline-offset:-2px;}'
    + '.opt-line b{display:inline-block;min-width:2.4ch;margin-right:8px;color:var(--navy);font-variant-numeric:tabular-nums;}.opt-line.more{color:var(--teal);font-weight:600;}'
    + '.opt-in{background:var(--bg);border-top:1px solid var(--border);}.opt-in .opl-row{background:transparent;}.opt-in .opl-brow:first-child{border-top:0;}'
    + '.opt-none{padding:16px 14px;border-top:1px solid var(--border);color:var(--text-muted);font-size:14px;}'
    + '.opt-week{font-size:13.5px;color:var(--text-muted);margin:0 0 12px;}'
    + '@media (max-width:700px){.opt-row{grid-template-columns:minmax(0,1fr) auto;}.opt-row .opt-what{grid-column:1/-1;white-space:normal;}.opt-row .opt-t{display:none;}}'
    + '</style>';
  function todayModel(){
    const M = laneModel(), now = M.now, today = [], oldp = [];
    M.care.forEach(r => today.push(r));
    /* health from a call comes up to Today from wherever it was folded */
    const pull = list => (list || []).filter(r => { if(!careCall(r.it)) return true; r.lane = 'care'; r.carecall = true; today.push(r); return false; });
    pull(M.newfam.concat(M.wait)).forEach(r => (todayOf(r.it, 'wait', now) === 'today' ? today : oldp).push(r));
    Object.keys(M.batches).forEach(k => { M.batches[k] = pull(M.batches[k]); if(!M.batches[k].length) delete M.batches[k]; });
    M.old = pull(M.old);
    return Object.assign(M, { groups:todayGroups(today, now), oldp });
  }
  /* the header chip's number: people on my Today list */
  function todayCount(){ try{ return todayModel().groups.length; }catch(e){ return 0; } }
  const SUBT = { reply:'Called or texted', newfam:'New family', promise:'We said we would', todo:'From a call' };
  function todayRow(g, now){
    const r = g.top, it = r.it, n = g.rows.length, gid = esc(g.key), id = esc(r.id), multi = n > 1;
    const openNow = multi ? S.open === g.key : S.open === r.id;
    let who = String(it.about || '').trim();
    if(!who || /^\s*\(phone lead\)\s*$/i.test(who)) who = 'Name not on file';
    if(/^unknown caller$/i.test(who)) who = lc(it.kind) === 'new_family_call' ? 'New caller' : 'Caller we do not know';
    const sub = [r.carecall ? 'Health, from a call' : r.lane === 'care' ? (WHO[r.who] || 'Care') + ', care today' : SUBT[waitType(it)], multi ? n + ' things' : '',
      r.owner && !r.mine ? (it.owner_name || name(r.owner)) : (!r.owner ? 'Nobody yet' : '')].filter(Boolean).join(' · ');
    const what = r.lane === 'care' && !r.carecall ? String(it.title || it.detail || '') : todayWhat(it);
    let h = '<div class="opt-row' + (r.lane === 'care' ? ' care' : '') + '" data-id="' + id + '" data-n="' + n + '"><div class="opl-who"><b>' + esc(who) + '</b><span class="opl-sub">' + esc(sub) + '</span></div>'
      + '<div class="opt-what" title="' + esc(what) + '">' + esc(what) + '</div><div class="opt-t">' + esc(waited(r.since, now)) + '</div><div class="opt-btns">'
      + (openNow && !multi && !/^(journey|project)$/.test(lc(it.kind)) ? '<span id="optdn_' + id + '"><button class="ghost" onclick="opsClose(\'' + id + '\',\'optdn_' + id + '\')">Done</button></span>' : '')
      + '<button class="' + (openNow ? 'ghost' : 'primary') + '" aria-expanded="' + openNow + '" onclick="OPB.toggle(\'' + (multi ? gid : id) + '\')">' + (openNow ? 'Close' : multi ? (n === 2 ? 'See both' : 'See all ' + n) : esc(doWord(it))) + '</button></div></div>';
    if(openNow && multi) h += '<div class="opt-in">' + g.rows.map(x => laneRow(x, now)).join('') + '</div>';
    else if(openNow && typeof W.myWorkCard === 'function') h += '<div class="opl-card">' + W.myWorkCard(it, -1) + (W.CS ? W.CS.panel(it) : '') + (W.CT ? W.CT.thread(it) : '') + '</div>';
    return h;
  }
  /* Open shifts as one quiet line; Show opens the same week card as before. A day AxisCare could not read is said. */
  function weekLine(now){
    const wrapL = t => '<div class="opt-week"><b style="color:var(--navy);">Open shifts, next 7 days:</b> ' + t + '</div>';
    if(L.week === undefined || L.week === null) return wrapL('checking AxisCare…');
    if(L.weekErr) return wrapL(esc(L.weekErr));
    const days = weekOf(L.week, now, 7), all = days.reduce((a, d) => a.concat(d.shifts), []), soon = all.filter(s => s.soon).length;
    const g = Array.isArray(L.weekGap) ? L.weekGap : [], nGap = days.filter(d => g.indexOf(d.key) >= 0).length;
    const say = (all.length ? '<b>' + all.length + '</b> open' + (soon ? ' · <b style="color:var(--red);">' + soon + ' within 48 hours</b>' : '') : (nGap ? 'none found on the days AxisCare answered' : 'every visit has a caregiver'))
      + (nGap ? ' · <b style="color:var(--amber,#B45309);">' + nGap + ' day' + (nGap === 1 ? '' : 's') + ' could not be read, check AxisCare</b>' : '');
    return wrapL(say + ' · <button class="linklike" style="font:inherit;" aria-expanded="' + T.week + '" onclick="OPB.todayFlip(\'week\')">' + (T.week ? 'Hide' : 'Show') + '</button>') + (T.week ? weekHtml(now) : '');
  }
  function renderToday(wrap){
    ['opbCss', 'opbLaneCss', 'opbTodayCss'].forEach((id, i) => { if(!document.getElementById(id)){ const t = document.createElement('div'); t.innerHTML = [CSS, LCSS, TCSS][i]; document.head.appendChild(t.firstChild); } });
    loadWeek();
    const M = todayModel(), now = M.now, G = M.groups;
    if(S.open && !G.some(g => g.key === S.open) && !rows().some(r => r.id === S.open)) S.open = '';
    let h = '';
    if(!todayOn(settings())) h += '<div class="card" style="padding:10px 14px;margin:0 0 12px;background:var(--amber-bg);color:var(--amber);font-size:13.5px;"><b>Calmer board, practice.</b> Only you see it. Nothing was closed or changed: every card is still here, most of them folded. '
      + '<button class="linklike" style="font:inherit;" onclick="OPB.todayTry(false)">Back to the three lanes</button></div>';
    if(W.CT) h += W.CT.strip();
    h += weekLine(now);
    const shown = T.more ? G : G.slice(0, T.CAP), rest = G.length - shown.length;
    h += '<div class="opt-card" id="optToday"><div class="opt-hd"><div><h3>Today</h3> <span>' + (G.length ? G.length + (G.length === 1 ? ' person needs' : ' people need') + (L.who === 'all' ? ' the office' : ' you') : 'Nobody is waiting') + '</span></div>'
      + '<small>' + esc(new Date(now).toLocaleDateString('en-US', { weekday:'long', month:'long', day:'numeric' })) + '</small></div>'
      + (G.length ? shown.map(g => todayRow(g, now)).join('') : '<div class="opt-none">Nobody is waiting on a call or text back, and there is no care flag today.</div>')
      + (rest > 0 ? '<button class="opt-line more" aria-expanded="false" onclick="OPB.todayFlip(\'more\')"><span>Show ' + rest + ' more for today</span><span aria-hidden="true">▾</span></button>'
        : (T.more && G.length > T.CAP ? '<button class="opt-line more" aria-expanded="true" onclick="OPB.todayFlip(\'more\')"><span>Show fewer</span><span aria-hidden="true">▴</span></button>' : '')) + '</div>';
    /* everything else: one quiet line per list */
    let feedHtml = '', feeds = []; try{ if(W.BF){ feedHtml = W.BF.html(); feeds = W.BF.rows(); } }catch(e){}
    const lines = [];
    const line = (key, n, label, open, click, body) => lines.push('<button class="opt-line" data-list="' + key + '" aria-expanded="' + open + '" onclick="' + click + '"><span><b>' + n + '</b>' + esc(label) + '</span><span aria-hidden="true">' + (open ? '▾' : '›') + '</span></button>' + (open ? '<div class="opt-in">' + body() + '</div>' : ''));
    if(M.oldp.length) line('oldp', M.oldp.length, 'Older promises and call to-dos', T.oldp, 'OPB.todayFlip(\'oldp\')', () => M.oldp.map(r => laneRow(r, now)).join(''));
    BATCH_ORDER.filter(k => M.batches[k] && M.batches[k].length).forEach(k => line(k, M.batches[k].length, BATCH[k][0], L.bopen === k, 'OPB.batch(\'' + k + '\')', () => M.batches[k].map(r => laneRow(r, now)).join('')));
    const KEEP = 5, extra = Math.max(0, lines.length - KEEP) + feeds.length, openAll = T.lists || (L.bopen && lines.length > KEEP);
    let body = (openAll ? lines : lines.slice(0, KEEP)).join('');
    if(openAll && feedHtml) body += '<div class="opt-in">' + feedHtml + '</div>';
    if(extra) body += '<button class="opt-line more" aria-expanded="' + !!openAll + '" onclick="OPB.todayFlip(\'lists\')"><span>' + (openAll ? 'Show fewer lists' : 'Show ' + extra + ' more list' + (extra === 1 ? '' : 's')) + '</span><span aria-hidden="true">' + (openAll ? '▴' : '▾') + '</span></button>';
    if(M.old.length) body += '<button class="opt-line" data-list="old" aria-expanded="' + L.oldOpen + '" onclick="OPB.oldToggle()"><span><b>' + M.old.length + '</b>Older than a week</span><span aria-hidden="true">' + (L.oldOpen ? '▾' : '›') + '</span></button>'
      + (L.oldOpen ? '<div class="opt-in" id="oplOld">' + M.old.map(r => laneRow(r, now)).join('') + '</div>' : '');
    if(body) h += '<div class="opt-card" id="optRest"><div class="opt-hd" style="padding-bottom:8px;"><small>Everything else, when you have time</small></div>' + body + '</div>';
    const foot = [];
    if(owner()) foot.push('Showing ' + (L.who === 'all' ? 'everyone\'s work' : 'yours and nobody\'s') + ' · <button class="linklike" style="font:inherit;" onclick="OPB.lanesWho(\'' + (L.who === 'all' ? 'mine' : 'all') + '\')">' + (L.who === 'all' ? 'Show only mine and nobody\'s' : 'Show everyone') + '</button>');
    const TM = Object.keys(M.team).sort((a, b) => M.team[b].n - M.team[a].n);
    if(TM.length) foot.push('Team: ' + TM.map(e => esc(name(e)) + ' ' + M.team[e].n + ' waiting').join(' · '));
    if(owner() && todayOn(settings())) foot.push('<button class="linklike" style="font:inherit;" onclick="OPB.todayTry(false)">See the three lanes</button>');
    if(foot.length) h += '<div class="opl-foot">' + foot.join('<span aria-hidden="true">·</span>') + '</div>';
    wrap.innerHTML = h + olderHtml();
  }
  /* ── the calls board, in the Hub (2026-12-18) ── */
  const C = { tab:'todo', more:false, old:false, CAP:8, cjSeen:-1, cjTimer:null };
  /* on: everyone gets it, though an owner can still go back; off: only an owner who chose to try it */
  const callsView = () => { const pref = ls('opbCalls'); if(owner() && pref === '0') return false; return callsOn(settings()) || (owner() && pref === '1'); };
  const CCSS = '<style id="opbCallsCss">'
    + '.opc-tabs{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 12px;}'
    + '.opc-tab{all:unset;box-sizing:border-box;cursor:pointer;border:1px solid var(--border);border-radius:999px;padding:7px 14px;font-weight:600;font-size:14px;color:var(--navy);background:var(--card,#fff);}'
    + '.opc-tab:focus-visible{outline:2px solid var(--teal);outline-offset:2px;}.opc-tab.on{background:var(--navy);border-color:var(--navy);color:#fff;}'
    + '.opc-tab .n{display:inline-block;min-width:1.6ch;margin-left:6px;padding:0 7px;border-radius:999px;background:var(--bg);color:var(--navy);font-variant-numeric:tabular-nums;font-size:12.5px;}'
    + '.opc-tab.on .n{background:rgba(255,255,255,.2);color:#fff;}.opc-go{font-size:13px;color:var(--text-muted);margin-left:auto;}'
    + '.opc-row.health{box-shadow:inset 4px 0 0 var(--red);}.opc-row.done{background:#EEF8F1;}.opc-row.done .opl-who b{color:#1F6E43;}'
    + '.opc-ask{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;padding:7px 14px 9px;background:var(--amber-bg);color:var(--amber);font-size:13px;border-top:1px dashed var(--border);}'
    + '.opc-ask button{padding:4px 11px;font-size:12.5px;}.opc-ld{color:#1F6E43;font-size:12.5px;}'
    + '</style>';
  function callsModel(){
    const now = Date.now(), all = rows().filter(r => r.kind === 'card');
    const scope = r => L.who === 'all' || r.mine || !r.owner;
    const todo = all.filter(r => callTodo(r.it) && scope(r)), fam = all.filter(r => callFamily(r.it) && scope(r)).sort((a, b) => (a.since || 0) - (b.since || 0));
    const team = {};
    if(owner() && L.who !== 'all') all.filter(r => callTodo(r.it) && r.owner && !r.mine).forEach(r => { team[r.owner] = (team[r.owner] || 0) + 1; });
    let nClients = 0; try{ nClients = typeof W.cjStartingCount === 'function' ? W.cjStartingCount() : 0; }catch(e){}
    return { now, groups:callGroups(todo, now), fam, nClients, team, nTodo:todo.length };
  }
  /* the count on the tab and the header chip: call to-do rows (people or topics) */
  function callsCount(){ try{ return callsModel().groups.length; }catch(e){ return 0; } }
  function callRow(g, now){
    const r = g.top, it = r.it, n = g.rows.length, multi = n > 1, id = esc(r.id), gid = esc(g.key);
    const openNow = multi ? S.open === g.key : S.open === r.id;
    let who = String(it.about || '').trim();
    if(!who || /^\s*\(phone lead\)\s*$/i.test(who)) who = 'Name not on file';
    if(/^unknown caller$/i.test(who)) who = 'Caller we do not know';
    if(g.topic){ const first = a => { a = String(a || '').trim(); const p = a.split(/\s+/); return /:$/.test(p[0] || '') && p[1] ? p[1] : (p[0] || ''); };
      const ns = [...new Set(g.rows.map(x => first(x.it.about)).filter(x => x && !/^unknown|^\(/i.test(x)))]; who = ns.length ? ns.slice(0, 3).join(', ') + (ns.length > 3 ? ' and ' + (ns.length - 3) + ' more' : '') : who; }
    const sub = [g.health ? 'Health, from a call' : g.done ? 'Looks done' : SUBT[waitType(it)] || 'From a call', multi ? n + (g.topic ? ' cards, same topic' : ' things') : '',
      r.owner && !r.mine ? (it.owner_name || name(r.owner)) : (!r.owner ? 'Nobody yet' : ''), multi && g.ask ? 'Still needed? inside' : ''];
    const what = g.done && !multi ? 'Looks done: ' + String(it.looks_done.why || '') : todayWhat(it);
    let h = '<div class="opt-row opc-row' + (g.health ? ' health' : g.done ? ' done' : '') + '" data-id="' + id + '" data-n="' + n + '"><div class="opl-who"><b>' + esc(who) + '</b><span class="opl-sub">' + esc(sub.filter(Boolean).join(' · ')) + '</span></div>'
      + '<div class="opt-what" title="' + esc(what) + '">' + esc(what) + '</div><div class="opt-t">' + esc(waited(multi ? g.oldest : r.since, now)) + '</div><div class="opt-btns">';
    if(!multi && g.done) h += '<button class="primary" onclick="opsLooksDoneClose(\'' + id + '\')">Close it</button><button class="ghost" onclick="opsLooksDoneNo(\'' + id + '\')">Not yet</button>';
    else {
      if(!multi && !r.owner) h += '<button class="ghost" onclick="opsTakeIt(\'' + id + '\')">Take it</button>';
      if(!multi && !openNow) h += '<span id="opcdn_' + id + '"><button class="ghost" onclick="opsClose(\'' + id + '\',\'opcdn_' + id + '\')">Done</button></span>';
      h += '<button class="' + (openNow ? 'ghost' : 'primary') + '" aria-expanded="' + openNow + '" onclick="OPB.toggle(\'' + (multi ? gid : id) + '\')">' + (openNow ? 'Close' : multi ? (n === 2 ? 'See both' : 'See all ' + n) : esc(doWord(it))) + '</button>';
    }
    h += '</div></div>';
    if(g.still && !openNow) h += '<div class="opc-ask" data-still="' + id + '"><b>Still needed?</b> ' + esc(stillText(it, r.since, now))
      + '<button class="ghost" onclick="OPB.stillYes(\'' + id + '\')">Yes, keep it</button><span id="opcst_' + id + '"><button class="ghost" onclick="opsClose(\'' + id + '\',\'opcst_' + id + '\')">No, close it</button></span></div>';
    if(openNow && multi) h += '<div class="opt-in">' + g.rows.map(x => laneRow(x, now) + (finalAsk(x.it) ? '<div class="opc-ask" data-still="' + esc(x.id) + '"><b>Still needed?</b> ' + esc(stillText(x.it, x.since, now))
      + '<button class="ghost" onclick="OPB.stillYes(\'' + esc(x.id) + '\')">Yes, keep it</button><span id="opcst_' + esc(x.id) + '"><button class="ghost" onclick="opsClose(\'' + esc(x.id) + '\',\'opcst_' + esc(x.id) + '\')">No, close it</button></span></div>' : '') + (looksDone(x.it) ? '<div class="opc-ask" style="background:#EEF8F1;color:#1F6E43;"><span class="opc-ld"><b>Looks done:</b> ' + esc(x.it.looks_done.why || '') + '</span>'
      + '<button class="primary" onclick="opsLooksDoneClose(\'' + esc(x.id) + '\')">Close it</button><button class="ghost" onclick="opsLooksDoneNo(\'' + esc(x.id) + '\')">Not yet</button></div>' : '')).join('') + '</div>';
    else if(openNow && typeof W.myWorkCard === 'function') h += '<div class="opl-card">' + W.myWorkCard(it, -1) + (W.CS ? W.CS.panel(it) : '') + (W.CT ? W.CT.thread(it) : '') + '</div>';
    return h;
  }
  /* Clients starting comes from the journey list, which loads on its own: draw again once it has arrived */
  function watchClients(){
    if(C.cjTimer) return;
    C.cjTimer = setInterval(() => {
      if(!(callsView() && MYWORK_ON_BOARD())){ clearInterval(C.cjTimer); C.cjTimer = null; return; }
      let n = -1; try{ const t = W.cjTableRows && W.cjTableRows(); n = (t && t.loaded ? 1000 : 0) + (W.cjStartingCount ? W.cjStartingCount() : 0) + (W.__cqRows ? 2000 : 0); }catch(e){}
      if(n !== C.cjSeen){ C.cjSeen = n; redraw(); }
    }, 2000);
  }
  function renderCalls(wrap){
    ['opbCss', 'opbLaneCss', 'opbTodayCss', 'opbCallsCss'].forEach((id, i) => { if(!document.getElementById(id)){ const t = document.createElement('div'); t.innerHTML = [CSS, LCSS, TCSS, CCSS][i]; document.head.appendChild(t.firstChild); } });
    const M = callsModel(), now = M.now, G = M.groups;
    helpBox(false);   /* the old "How this page works" box describes the lanes; the tabs say it here */
    if(S.open && !G.some(g => g.key === S.open) && !rows().some(r => r.id === S.open)) S.open = '';
    watchClients();
    let h = '';
    if(!callsOn(settings())) h += '<div class="card" style="padding:10px 14px;margin:0 0 12px;background:var(--amber-bg);color:var(--amber);font-size:13.5px;"><b>Calls board, practice.</b> Only you see it. '
      + 'It shows only what came from calls, new families, and clients starting care. Nothing was closed or changed: every other card is still on the board you had. '
      + '<button class="linklike" style="font:inherit;" onclick="OPB.callsTry(false)">Back to the board you had</button></div>';
    if(W.CT) h += W.CT.strip();
    const tab = (k, label, n) => '<button class="opc-tab' + (C.tab === k ? ' on' : '') + '" role="tab" aria-selected="' + (C.tab === k) + '" data-tab="' + k + '" onclick="OPB.callsTab(\'' + k + '\')">' + esc(label) + '<span class="n">' + n + '</span></button>';
    const go = (t, l) => '<button class="linklike" style="font:inherit;" onclick="switchTab(\'' + t + '\')">' + esc(l) + '</button>';
    h += '<div class="opc-tabs" role="tablist">' + tab('todo', 'Call to-dos', G.length) + tab('fam', 'New families', M.fam.length) + tab('clients', 'Clients starting', M.nClients)
      + '<span class="opc-go">' + go('teamline', 'Team Line') + ' · ' + go('teammeetings', 'Meetings') + ' · ' + go('calendar', 'Calendar') + '</span></div>';
    if(C.tab === 'todo'){
      /* rows whose newest card is more than a week old fold into one quiet line (never health, never Looks done) */
      const Gold = G.filter(g => oldRow(g, now)), Gnow = G.filter(g => !oldRow(g, now));
      const shown = C.more ? Gnow : Gnow.slice(0, C.CAP), rest = Gnow.length - shown.length, nDone = G.filter(g => g.done).length;
      h += '<div class="opt-card" id="opcTodo"><div class="opt-hd"><div><h3>Call to-dos</h3> <span>' + (G.length ? 'What we said we would do on a call, a text or a voicemail' + (nDone ? ' · ' + nDone + ' look done' : '') : 'Nothing waiting from calls') + '</span></div>'
        + '<small>' + esc(new Date(now).toLocaleDateString('en-US', { weekday:'long', month:'long', day:'numeric' })) + '</small></div>'
        + (Gnow.length ? shown.map(g => callRow(g, now)).join('') : '<div class="opt-none">' + (Gold.length ? 'Nothing from calls this week.' : 'Every call to-do is done. New ones show up here as the AI reads each call.') + '</div>')
        + (rest > 0 ? '<button class="opt-line more" aria-expanded="false" onclick="OPB.callsMore()"><span>Show ' + rest + ' more</span><span aria-hidden="true">▾</span></button>'
          : (C.more && Gnow.length > C.CAP ? '<button class="opt-line more" aria-expanded="true" onclick="OPB.callsMore()"><span>Show fewer</span><span aria-hidden="true">▴</span></button>' : ''))
        + (Gold.length ? '<button class="opt-line" data-list="older" aria-expanded="' + C.old + '" onclick="OPB.callsOld()"><span><b>' + Gold.length + '</b>Older call to-dos, more than a week old. Close what is done.</span><span aria-hidden="true">' + (C.old ? '▾' : '›') + '</span></button>'
          + (C.old ? '<div class="opt-in" id="opcOld">' + Gold.map(g => callRow(g, now)).join('') + '</div>' : '') : '') + '</div>';
    } else if(C.tab === 'fam'){
      h += '<div class="opt-card" id="opcFam"><div class="opt-hd"><div><h3>New families</h3> <span>Calls the AI read as a family asking about care. Make a lead, or say who it was.</span></div></div>'
        + (M.fam.length ? M.fam.map(r => laneRow(r, now)).join('') : '<div class="opt-none">No new family calls waiting.</div>') + '</div>';
    } else {
      let ch = ''; try{ ch = typeof W.cjStartingHtml === 'function' ? W.cjStartingHtml() : ''; }catch(e){ ch = ''; }
      h += '<div id="opcClients"><div class="opt-hd" style="padding:0 0 8px;"><div><h3 style="margin:0;font-size:17px;color:var(--navy);display:inline;">Clients starting care</h3> <span style="color:var(--text-muted);font-size:13px;">The same list as Clients, Starting care. Open a name for its next step.</span></div></div>'
        + (ch || '<div class="card" style="padding:16px 18px;color:var(--text-muted);">Reading who is starting care…</div>') + '</div>';
    }
    const foot = [];
    if(owner()) foot.push('Showing ' + (L.who === 'all' ? 'everyone\'s' : 'yours and nobody\'s') + ' · <button class="linklike" style="font:inherit;" onclick="OPB.lanesWho(\'' + (L.who === 'all' ? 'mine' : 'all') + '\')">' + (L.who === 'all' ? 'Show only mine and nobody\'s' : 'Show everyone') + '</button>');
    const TM = Object.keys(M.team).sort((a, b) => M.team[b] - M.team[a]);
    if(TM.length) foot.push('Team: ' + TM.map(e => esc(name(e)) + ' ' + M.team[e]).join(' · '));
    if(owner() && callsOn(settings())) foot.push('<button class="linklike" style="font:inherit;" onclick="OPB.callsTry(false)">See the board you had</button>');
    if(foot.length) h += '<div class="opl-foot">' + foot.join('<span aria-hidden="true">·</span>') + '</div>';
    wrap.innerHTML = h;
  }
  /* owners on any other layout: one line to try the calls board */
  const callsTryHtml = () => owner() && !callsView() ? '<div class="field-note" style="margin:0 0 10px;"><b>New:</b> the calls board. Only call to-dos, new families and clients starting care. '
    + '<button class="linklike" style="font:inherit;" onclick="OPB.callsTry(true)">Try the calls board</button> (only you see it)</div>' : '';
  function helpBox(show){ try{ const d = document.querySelector('#tab-mywork > .ht-tabhelp'); if(d) d.style.display = show ? '' : 'none'; }catch(e){} }
  function render(wrap){
    if(!wrap) return;
    if(callsView()) return renderCalls(wrap);
    helpBox(true);
    renderOther(wrap);
    if(callsTryHtml()) wrap.insertAdjacentHTML('afterbegin', callsTryHtml());
  }
  function renderOther(wrap){
    if(todayView()) return renderToday(wrap);
    if(lanesView()) return renderLanes(wrap);
    const now = Date.now(), all = rows(), shown = all.filter(r => pass(r));
    if(S.open && !all.some(r => r.id === S.open)) S.open = '';
    /* the style goes in <head> once; inside the board it was wiped by the next redraw (2026-11-05, her screenshot) */
    if(!document.getElementById('opbCss')){ const t = document.createElement('div'); t.innerHTML = CSS; document.head.appendChild(t.firstChild); }
    let h = '';
    if(!on()) h += '<div class="card" style="padding:10px 14px;margin:0 0 12px;background:var(--amber-bg);color:var(--amber);font-size:13.5px;"><b>Practice, switched off.</b> Only owners see this tab. Every other tab works as before. '
      + 'When the rows look right, turn on Operations Board on the Owners Hub Admin page.</div>';
    if(owner()) h += '<div class="field-note" style="margin:0 0 10px;"><b>New:</b> people waiting on us first, care today, routine work in batches, and open shifts for the week. '
      + '<button class="linklike" style="font:inherit;" onclick="OPB.lanesTry(true)">Try the new layout</button> (only you see it)</div>';
    if(W.CT) h += W.CT.strip();   /* card conversations (card-threads.js): For you on top */
    h += tiles(all) + menus(all) + cleanHtml(all);
    if(window.CFU && !(settings().cc_followups_live === true)) h += '<div class="field-note" style="margin:0 0 8px;">Calls and texts from Follow-ups join this board as rows once Follow-ups is turned on.</div>';
    h += '<div class="field-note" style="margin:0 0 6px;">' + shown.length + ' of ' + all.length + ' open'
      + (S.tile || S.f.when || S.f.who || S.f.need || S.f.owner !== 'start' ? ' · <button class="linklike" style="font:inherit;" onclick="OPB.reset()">Back to mine + care nobody has</button>' : '') + '</div>';
    h += '<div class="opb-wrap"><table class="opb"><thead><tr><th>Who</th><th>What came in</th><th>Need</th><th>Owner</th><th>When</th><th>Waiting</th><th>Do it</th><th>Move it</th><th>Done</th></tr></thead><tbody>'
      + (shown.length ? shown.map(r => rowHtml(r, now)).join('') : '<tr><td colspan="9" style="text-align:center;padding:22px;color:var(--text-muted);">Nothing here. Good.</td></tr>')
      + '</tbody></table></div>'
      + '<div class="field-note" style="margin-top:8px;"><b style="color:var(--red);">Red edge</b> care or safety · <b style="color:var(--amber);">Gold edge</b> today · Do it opens the card right here with all its buttons</div>'
      + olderHtml();
    wrap.innerHTML = h;
  }
  /* her ask 2026-11-05 "remove the busy stuff from the top": on the board, the strips above it hide (the tiles say the same);
     the morning note box shows from 5 pm Chicago time, and the tab row hides when the board is the only tab */
  const CALM = '<style id="opbCalm">#tab-mywork.opb-calm #todayStrip,#tab-mywork.opb-calm #dkDashLine,#tab-mywork.opb-calm #staffingView,'
    + '#tab-mywork.opb-calm.opb-day #ohPin details,#tab-mywork.opb-calm.opb-one #myWorkTabs{display:none!important}</style>';
  function calm(onBoard){
    const sec = document.getElementById('tab-mywork'); if(!sec) return;
    if(!document.getElementById('opbCalm')){ const t = document.createElement('div'); t.innerHTML = CALM; document.head.appendChild(t.firstChild); }
    const b = !!onBoard && visible();
    let hr = 12; try{ hr = Number(new Intl.DateTimeFormat('en-US', { timeZone:'America/Chicago', hour:'numeric', hourCycle:'h23' }).format(new Date())); }catch(e){}
    sec.classList.toggle('opb-calm', b);
    sec.classList.toggle('opb-day', b && hr >= 5 && hr < 17);
    sec.classList.toggle('opb-one', b && on() && !S.older);
  }
  function redraw(){ try{ if(typeof W.renderMyWork === 'function') W.renderMyWork(); }catch(e){} }

  /* ── hooks for index.html ── */
  /* the tab: first for owners in practice; with it on, the only tab unless someone opened an older view */
  function tabs(TABS){
    if(!visible()) return TABS;
    const t = ['board', on() ? 'Operations Board' : 'Operations Board (practice)'];
    if(on() && !S.older) return [t];
    return [t].concat(TABS);
  }
  /* with it on, open on the board once per page load */
  function start(){ if(on() && !S.started){ S.started = true; return 'board'; } return null; }
  /* her pick 1: the menu says Operations Board while it is on */
  function nameSync(){
    const label = on() ? 'Operations Board' : 'My Work';
    try{ /* CC_SUBTABS is a page-level const, not on window */ if(typeof CC_SUBTABS !== 'undefined' && CC_SUBTABS.myworkgrp && CC_SUBTABS.myworkgrp[0]) CC_SUBTABS.myworkgrp[0].l = label; }catch(e){}
    try{ const p = document.querySelector('.fpill[data-parent="myworkgrp"]'); if(p) [...p.childNodes].forEach(n => { if(n.nodeType === 3 && /\S/.test(n.nodeValue)) n.nodeValue = ' ' + label; }); }catch(e){}
    try{ const h = document.querySelector('#tab-mywork h2'); if(h) h.textContent = label; }catch(e){}
  }

  W.OPB = Object.assign({}, CORE, { on, visible, rows, count, render, tabs, start, nameSync, calm, state:S,
    tile:k => { S.tile = S.tile === k ? '' : k; redraw(); },
    set:(k, v) => { S.f[k] = v; save(); redraw(); },
    reset:() => { S.tile = ''; S.f = { when:'', who:'', need:'', owner:'start' }; save(); redraw(); },
    toggle:id => { S.open = S.open === id ? '' : id; redraw(); },
    approvals:() => { S.appr = true; const a = document.getElementById('myWorkApprovals'); if(a) a.style.display = ''; try{ W.renderApprovalsCc(); }catch(e){}
      const d = document.getElementById('approvalsDetails'); if(d) d.open = true; if(a) a.scrollIntoView({ behavior:'smooth', block:'start' }); },
    older:k => { S.older = true; try{ W.myWorkGo(k); }catch(e){} },
    cleanOpen:() => { S.clean = true; redraw(); }, cleanClose:() => { S.clean = false; redraw(); },
    cleanGo:async btn => {
      if(!owner() || !W.MWTidy){ alert('Only Samantha or Zachary can run the Board cleanup.'); return; }
      if(btn) btn.disabled = true;
      const ids = rows().filter(r => r.clean).map(r => r.id);
      const n = await W.MWTidy.clear(ids, 'Board cleanup');
      S.clean = false; try{ W.ccToast('Board cleanup cleared ' + n + ' card' + (n === 1 ? '' : 's') + '.'); }catch(e){}
      redraw();
    },
    undo:async () => { if(W.MWTidy) await W.MWTidy.undo(); redraw(); },
    /* the new layout */
    lanesView, laneModel, lanes:L,
    lanesTry:yes => { ls('opbLanes', yes ? '1' : '0'); S.open = ''; redraw(); },
    lanesWho:w => { L.who = w === 'all' ? 'all' : 'mine'; redraw(); },
    batch:k => { L.bopen = L.bopen === k ? '' : k; S.open = ''; redraw(); },
    oldToggle:() => { L.oldOpen = !L.oldOpen; redraw(); },
    /* Today first (2026-11-19) */
    todayView, todayModel, todayCount, today:T,
    todayTry:yes => { ls('opbToday', yes ? '1' : '0'); S.open = ''; redraw(); try{ W.ccRenderPulse(); }catch(e){} },
    todayFlip:k => { T[k] = !T[k]; if(k === 'lists' && !T.lists) L.bopen = ''; redraw(); },
    jump:id => { const e = document.getElementById(id); if(e) e.scrollIntoView({ behavior:'smooth', block:'start' }); },
    /* the calls board (2026-12-18) */
    callsView, callsModel, callsCount, calls:C,
    callsTry:yes => { ls('opbCalls', yes ? '1' : '0'); S.open = ''; redraw(); try{ W.ccRenderPulse(); }catch(e){} },
    callsTab:k => { C.tab = /^(todo|fam|clients)$/.test(k) ? k : 'todo'; S.open = ''; redraw(); },
    callsMore:() => { C.more = !C.more; redraw(); },
    callsOld:() => { C.old = !C.old; redraw(); },
    /* Still needed? Yes: kept, and asked again 3 days from now. Saved on the card with who said so. */
    stillYes:async id => {
      const it = (D().ops_items || []).find(x => x && x.id === id); if(!it) return;
      const why = finalAsk(it) ? 'Still needed (the call was answered after all, kept open)' : 'Still needed (asked after 3 days)';
      it.still_needed_at = new Date().toISOString();
      try{ if(typeof W.opsLog === 'function') W.opsLog(it, why); }catch(e){}
      try{ if(typeof W.persist === 'function') await W.persist('ops_items', it); }catch(e){ try{ W.ccToast('Could not save. Check your connection.'); }catch(_){} }
      redraw();
    } });
})(typeof window !== 'undefined' ? window : globalThis);
