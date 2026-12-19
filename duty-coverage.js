/* Team & Duty Coverage: the READ-ONLY settings page (window.TDC).

   2026-12-19, Samantha approved the Team & Duty Coverage design and said "begin with the read-only settings page".
   Her standing limit the same day: no live notification routing, escalation changes, employee deactivations or
   emergency fallback changes until separately reviewed and approved.

   So this file only READS. It never saves, never calls the Hub's save functions, never touches ops_settings, and never decides who
   gets a text. It shows today's people, seats, duty windows, absences and alert lists in one place, and lists in
   plain words what is missing, planned, out of date or falling back to an owner.

   ONE RULE, NOT A FOURTH COPY. Who holds an area at a moment comes from the Hub's own dutyHolder() and the
   fallback from routeSeatNow(), passed in as deps. This file has no coverage logic of its own, so it can never
   disagree with what the Hub does today. The pure part (build) is tested in tests/duty-coverage-test.js with
   stand-in deps. Missouri time throughout (America/Chicago), never the computer's own clock. */
(function(root){
  'use strict';
  var TZ = 'America/Chicago';
  var DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  var STEP = 15; /* minutes; every window in the Hub starts and ends on a quarter hour */

  var FMT = new Intl.DateTimeFormat('en-US', { timeZone: TZ, year:'numeric', month:'2-digit', day:'2-digit',
    hour:'2-digit', minute:'2-digit', hourCycle:'h23', weekday:'short' });
  function chiParts(d){
    var p = {}; FMT.formatToParts(d).forEach(function(x){ p[x.type] = x.value; });
    return { y:+p.year, m:+p.month, d:+p.day, h:(+p.hour)%24, mi:+p.minute, day:DAYS.indexOf(p.weekday) };
  }
  /* The real moment of a Missouri wall-clock time. Correct on both daylight saving nights: guess, then correct by
     however far the guess reads off in Missouri (twice, because the first correction can cross the change). */
  function chiToDate(y, m, d, h, mi){
    var want = Date.UTC(y, m-1, d, h, mi), t = want + 6*3600000;
    for(var i=0;i<2;i++){ var p = chiParts(new Date(t)); t += want - Date.UTC(p.y, p.m-1, p.d, p.h, p.mi); }
    return new Date(t);
  }
  /* routeSeatNow's "from" said the way she would say it */
  function fromText(f){
    var w = String(f||'');
    if(w === 'when nobody is scheduled') return 'set to cover when nobody is';
    if(w === 'In charge now') return 'goes to whoever is In charge';
    if(w === 'first on the alert list') return 'first name on the call-off alert list';
    return w || 'the fallback';
  }
  function lc(s){ return String(s||'').trim().toLowerCase(); }
  function clock(mins){
    mins = ((mins%1440)+1440)%1440;
    var h = Math.floor(mins/60), m = mins%60;
    if(h===12 && !m) return 'noon';
    if(h===0 && !m) return 'midnight';
    var ap = h<12 ? ' AM' : ' PM'; h = h%12 || 12;
    return h + (m ? ':' + (m<10?'0':'') + m : '') + ap;
  }
  function span(from, to){ return (from===0 && to===1440) ? 'all day' : clock(from) + ' to ' + clock(to); }
  function hhmm(s){ var m = /^(\d{1,2}):(\d{2})$/.exec(String(s||'')); return m ? (+m[1])*60 + (+m[2]) : null; }
  function daysText(days){
    if(!days || !days.length) return 'every day';
    var s = days.slice().sort(function(a,b){ return a-b; });
    if(s.join()==='1,2,3,4,5') return 'Mon to Fri';
    if(s.join()==='0,6') return 'Sat and Sun';
    if(s.join()==='0,1,2,3,4,5,6') return 'every day';
    var run = true; for(var i=1;i<s.length;i++) if(s[i]!==s[i-1]+1) run = false;
    if(run && s.length>2) return DAYS[s[0]] + ' to ' + DAYS[s[s.length-1]];
    return s.map(function(x){ return DAYS[x]; }).join(', ');
  }
  function dateText(iso){
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso||'')); if(!m) return String(iso||'');
    var mon = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+m[2]-1];
    return mon + ' ' + (+m[3]);
  }
  function whenText(w){
    if(w.recur) return daysText(w.recur.days) + ', ' + span(hhmm(w.recur.from)||0, hhmm(w.recur.to===('23:59')?'24:00':w.recur.to)||0);
    if(w.start && w.end){
      var a = chiParts(new Date(w.start)), b = chiParts(new Date(w.end));
      return 'once: ' + DAYS[a.day] + ' ' + dateText(new Date(w.start).toISOString()) + ' ' + clock(a.h*60+a.mi)
        + ' to ' + (a.y===b.y&&a.m===b.m&&a.d===b.d ? '' : DAYS[b.day] + ' ') + clock(b.h*60+b.mi);
    }
    return 'no hours set';
  }

  /* snap: { now, staff, profiles, positions, windows, settings, onCall, rolesByEmail, teamLine (array or null) }
     deps: { areas:[[code,label,...]], holder(area, when), fallback(area), name(email), roleLabel(role) } */
  function build(snap, deps){
    var now = snap.now || new Date();
    var S = snap.settings || {};
    var areas = (deps.areas || []).map(function(a){ return { code:a[0], label:a[1], note:a[2]||'' }; });
    var nameOf = function(e){ return (deps.name && deps.name(e)) || e || ''; };
    var issues = [];
    function issue(kind, text, area){ issues.push({ kind:kind, text:text, area:area||'' }); }

    /* ── Right now ── */
    var current = areas.map(function(a){
      var h = deps.holder(a.code, now);
      if(h && h.person) return { area:a.code, label:a.label, person:lc(h.person), name:nameOf(h.person),
        scheduled:true, backup:h.backup ? nameOf(h.backup) : '', conflict:h.conflict||0, why:'on the schedule' };
      var f = deps.fallback ? deps.fallback(a.code) : null;
      return { area:a.code, label:a.label, person:f&&f.person ? lc(f.person) : '', name:f&&f.person ? nameOf(f.person) : 'nobody',
        scheduled:false, backup:'', conflict:0, why:f ? ('nobody scheduled; ' + fromText(f.from)) : 'nobody scheduled' };
    });

    /* ── The next 7 Missouri days, in quarter hours ── */
    var t0 = chiParts(now), week = [], conflictsSeen = {};
    var open = {}; areas.forEach(function(a){ open[a.code] = 0; });
    for(var di=0; di<7; di++){
      var noon = chiToDate(t0.y, t0.m, t0.d, 12, 0); noon = new Date(noon.getTime() + di*86400000);
      var np = chiParts(noon), day = { date:np.y+'-'+(np.m<10?'0':'')+np.m+'-'+(np.d<10?'0':'')+np.d, dow:np.day, areas:[] };
      var start = chiToDate(np.y, np.m, np.d, 0, 0), next = chiParts(new Date(start.getTime() + 26*3600000));
      var end = chiToDate(next.y, next.m, next.d, 0, 0);
      areas.forEach(function(a){
        var segs = [], cur = null;
        for(var t = start.getTime(); t < end.getTime(); t += STEP*60000){
          var when = new Date(t), h = deps.holder(a.code, when), who = h && h.person ? lc(h.person) : '';
          if(h && h.conflict > 1){
            var ck = a.code + '|' + day.date;
            if(!conflictsSeen[ck]){ conflictsSeen[ck] = 1;
              issue('conflict', a.label + ' on ' + DAYS[day.dow] + ' ' + dateText(day.date) + ': ' + h.conflict
                + ' duty windows overlap, so the Hub picks one without asking. One should be marked primary.', a.code); }
          }
          var p = chiParts(when), m = p.h*60 + p.mi;
          if(!who) open[a.code] += STEP;
          if(cur && cur.who === who){ cur.to = m + STEP; continue; }
          cur = { who:who, name:who ? nameOf(who) : '', from:m, to:m + STEP };
          segs.push(cur);
        }
        segs.forEach(function(s){ if(s.to > 1440 || s.to === 0) s.to = 1440; s.text = span(s.from, s.to); });
        day.areas.push({ area:a.code, label:a.label, segs:segs });
      });
      week.push(day);
    }
    areas.forEach(function(a){
      var hrs = Math.round(open[a.code]/60);
      if(!hrs) return;
      var f = deps.fallback ? deps.fallback(a.code) : null;
      var core = ['operations','in_charge','staffing','owner_escalation','after_hours'].indexOf(a.code) > -1;
      if(!core) return;
      issue('gap', a.label + ': nobody is scheduled for ' + hrs + ' of the next 168 hours.'
        + (f && f.person ? ' Right now those hours go to ' + nameOf(f.person) + ' (' + fromText(f.from) + '), without anyone being asked.' : ''), a.code);
    });

    /* ── People ── */
    var staff = (snap.staff||[]).filter(function(s){ return s && s.email; });
    var profiles = snap.profiles||[], positions = snap.positions||[], windows = (snap.windows||[]).filter(function(w){ return w; });
    var roles = snap.rolesByEmail||{}, tl = snap.teamLine;
    var emails = {}, order = [];
    function add(e){ e = lc(e); if(e && !emails[e]){ emails[e] = 1; order.push(e); } }
    staff.forEach(function(s){ add(s.email); });
    profiles.forEach(function(p){ if(p.status !== 'inactive') add(p.id || p.person); });
    positions.forEach(function(p){ if(p.person) add(p.person); });
    windows.forEach(function(w){ if(w.active !== false && w.person) add(w.person); });
    var lists = [
      ['after_hours_alert_admins', 'After-hours texts'],
      ['coverage_alert_admins', 'Call-off and coverage texts'],
      ['morning_brief_recipients', 'Morning Brief email']];
    var todayIso = day0(now);
    function day0(d){ var p = chiParts(d); return p.y+'-'+(p.m<10?'0':'')+p.m+'-'+(p.d<10?'0':'')+p.d; }
    function winDesc(w){
      var pos = w.position ? positions.find(function(p){ return p.id === w.position; }) : null;
      var st = w.status === 'planned' || (pos && !(pos.status === 'filled' && pos.person)) ? 'planned' : 'live';
      return { area:w.area, label:(areas.find(function(a){ return a.code === w.area; })||{label:w.area}).label,
        when:whenText(w), status:st, backup:w.backup_person ? nameOf(w.backup_person) : '', id:w.id||'' };
    }
    var people = order.map(function(e){
      var s = staff.find(function(x){ return lc(x.email) === e; }) || null;
      var pr = profiles.find(function(x){ return lc(x.id||x.person) === e; }) || null;
      var r = roles[e] || [];
      var mine = windows.filter(function(w){ return w.active !== false && lc(w.person) === e; }).map(winDesc);
      var backs = windows.filter(function(w){ return w.active !== false && lc(w.backup_person) === e; }).map(function(w){
        var d = winDesc(w); d.holder = w.person ? nameOf(w.person) : 'a seat'; return d; });
      var seats = positions.filter(function(p){ return lc(p.person) === e; }).map(function(p){ return p.title; });
      var inTL = tl ? tl.some(function(x){ return lc(x.email) === e && x.active !== false; }) : null;
      var alerts = lists.filter(function(l){ return (Array.isArray(S[l[0]]) ? S[l[0]] : []).some(function(x){ return lc(x) === e; }); })
        .map(function(l){ return l[1]; });
      areas.forEach(function(a){ if(lc(S['duty_default_'+a.code]) === e) alerts.push('Takes ' + a.label + ' when nobody is scheduled'); });
      if(lc(S.leadership_backup) === e) alerts.push('Leadership backup');
      var out = null;
      if(s && s.out_until && String(s.out_until).slice(0,10) >= todayIso)
        out = { from:s.out_from ? String(s.out_from).slice(0,10) : '', until:String(s.out_until).slice(0,10), note:s.out_note||'' };
      var inactive = (s && s.active === false) || (pr && pr.status === 'inactive');
      return { email:e, name:nameOf(e) || (s&&s.name) || (pr&&pr.full_name) || e, title:(pr&&pr.title) || (s&&s.role) || '',
        onStaff:!!s, phone:!!(s && s.phone), inactive:!!inactive, start:s&&s.office_start||'',
        roles:r.map(function(x){ return deps.roleLabel ? deps.roleLabel(x) : x; }), owner:r.indexOf('owner_admin') > -1,
        seats:seats, windows:mine, backupFor:backs, teamLine:inTL, alerts:alerts, out:out };
    });

    people.forEach(function(p){
      if(p.inactive && (p.windows.length || p.alerts.length))
        issue('stale', p.name + ' is marked inactive but still holds ' + (p.windows.length ? 'duty windows' : 'an alert setting') + '.');
      if(!p.inactive && !p.owner && p.onStaff && !p.windows.some(function(w){ return w.status === 'live'; }))
        issue('missing', p.name + ' has no live duty hours, so no workflow knows when ' + (p.title ? 'this ' + p.title : 'they') + ' is working.');
      p.windows.filter(function(w){ return w.status === 'planned'; }).forEach(function(w){
        issue('planned', p.name + ': ' + w.label + ', ' + w.when + ' is planned, so it does not count yet.'); });
      if(!p.onStaff && !p.inactive && p.windows.length) issue('stale', p.name + ' holds duty windows but is not on the staff list (no phone on file for texts).');
      if(p.onStaff && !p.phone && !p.inactive) issue('missing', p.name + ' has no phone number on file, so texts cannot reach them.');
      if(tl && p.onStaff && !p.inactive && p.teamLine === false) issue('missing', p.name + ' is not a Team Line member yet.');
      if(p.out){
        var during = p.windows.filter(function(w){ return w.status === 'live'; });
        if(during.length) issue('absence', p.name + ' is marked out until ' + dateText(p.out.until)
          + ', but absences do not move duty, so ' + during.map(function(w){ return w.label; }).join(' and ') + ' still say ' + p.name.split(' ')[0] + '.');
      }
    });
    if(tl) tl.forEach(function(x){ if(x.active !== false && !emails[lc(x.email)]) issue('stale', (x.name||x.email) + ' is on Team Line but not on the staff list.'); });
    lists.forEach(function(l){ (Array.isArray(S[l[0]]) ? S[l[0]] : []).forEach(function(x){
      var p = people.find(function(q){ return q.email === lc(x); });
      if(!p) issue('stale', l[1] + ' go to ' + x + ', who is not on the staff list.');
      else if(p.inactive) issue('stale', l[1] + ' go to ' + p.name + ', who is marked inactive.');
    }); });

    /* ── Seats ── */
    var seats = positions.map(function(p){
      var ws = windows.filter(function(w){ return w.active !== false && w.position === p.id; }).map(winDesc);
      var filled = p.status === 'filled' && !!p.person;
      if(!filled && ws.length) issue('vacant', p.title + ' is ' + (p.status||'vacant') + ', so its ' + ws.length
        + ' duty window' + (ws.length > 1 ? 's do' : ' does') + ' not count (' + ws.map(function(w){ return w.label + ' ' + w.when; }).join('; ') + ').');
      return { id:p.id, title:p.title, status:filled ? 'filled' : (p.status||'vacant'), holder:p.person ? nameOf(p.person) : '', windows:ws };
    });

    /* ── The other on-call lists, which nothing above reads ── */
    var oncall = (snap.onCall||[]).filter(function(o){ return o && (!o.end_date || String(o.end_date) >= todayIso); })
      .map(function(o){ return { name:o.name || nameOf(o.email), from:o.start_date||'', to:o.end_date||'' }; });
    if(oncall.length) issue('stale', 'The old on-call list still names ' + oncall.map(function(o){ return o.name + (o.to ? ' through ' + dateText(o.to) : ''); }).join(', ')
      + '. The urgent-escalation job reads it when an item\'s owner has no phone.');

    var order2 = { gap:0, conflict:1, absence:2, vacant:3, missing:4, planned:5, stale:6 };
    issues.sort(function(a,b){ return order2[a.kind] - order2[b.kind]; });
    return { now:now, current:current, week:week, people:people, seats:seats, oncall:oncall, issues:issues,
      lists:lists.map(function(l){ return { label:l[1], names:(Array.isArray(S[l[0]]) ? S[l[0]] : []).map(nameOf) }; }) };
  }

  /* ── Drawing (browser only) ── */
  var KIND = { gap:['Nobody scheduled','#a8322d'], conflict:['Overlap','#a8322d'], absence:['Absence','#c98a2b'],
    vacant:['Vacant seat','#c98a2b'], missing:['Missing','#c98a2b'], planned:['Planned, not live','#55677a'], stale:['Out of date','#55677a'] };
  function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function html(m){
    var nowP = chiParts(m.now);
    var out = '<div class="tdc">'
      + '<p class="hint" style="margin:0 0 12px;"><b>Read only.</b> This page shows today\'s schedule exactly as the Hub uses it, in Missouri time. Nothing here changes who gets texts, calls or work. Editing comes next, once you have reviewed this.</p>';
    out += '<h4 class="tdc-h">Right now · ' + DAYS[nowP.day] + ' ' + clock(nowP.h*60+nowP.mi) + '</h4><div class="tdc-grid">';
    m.current.forEach(function(c){
      out += '<div class="tdc-card" style="border-left:4px solid ' + (c.scheduled ? '#1c6b3a' : '#a8322d') + '"><b>' + esc(c.label) + '</b><br>'
        + esc(c.name) + '<div class="tdc-sm">' + esc(c.why) + (c.backup ? ' · backup ' + esc(c.backup) : '') + '</div></div>';
    });
    out += '</div>';
    out += '<h4 class="tdc-h">Needs your review (' + m.issues.length + ')</h4>';
    out += m.issues.length ? '<div class="tdc-list">' + m.issues.map(function(i){ var k = KIND[i.kind];
      return '<div class="tdc-it" style="border-left:4px solid ' + k[1] + '"><span class="tdc-tag">' + k[0] + '</span> ' + esc(i.text) + '</div>'; }).join('') + '</div>'
      : '<p class="hint">Nothing to review.</p>';
    out += '<h4 class="tdc-h">The next 7 days</h4><div class="tdc-week">';
    m.week.forEach(function(d){
      out += '<div class="tdc-day"><b>' + DAYS[d.dow] + ' ' + dateText(d.date) + '</b>';
      d.areas.forEach(function(a){
        if(a.segs.length === 1 && !a.segs[0].who && ['field_response','advanced_care'].indexOf(a.area) > -1) return;
        out += '<div class="tdc-row"><span>' + esc(a.label) + '</span><span>' + a.segs.map(function(s){
          return s.who ? esc(s.text) + ' ' + esc(s.name) : '<em class="tdc-gap">' + esc(s.text) + ' nobody</em>'; }).join('<br>') + '</span></div>';
      });
      out += '</div>';
    });
    out += '</div><p class="tdc-sm">Field Response and Advanced Care are left out on days nobody holds them.</p>';
    out += '<h4 class="tdc-h">People (' + m.people.length + ')</h4><div class="tdc-grid">';
    m.people.forEach(function(p){
      out += '<div class="tdc-card' + (p.inactive ? ' tdc-off' : '') + '"><b>' + esc(p.name) + '</b>' + (p.inactive ? ' <span class="tdc-tag">inactive</span>' : '')
        + '<div class="tdc-sm">' + esc(p.title || 'No title') + (p.roles.length ? ' · Hub: ' + esc(p.roles.join(', ')) : ' · no Hub role') + '</div>'
        + line('Seats', p.seats.join('; ') || 'none')
        + line('Duty hours', p.windows.length ? p.windows.map(function(w){ return w.label + ', ' + w.when + (w.status === 'planned' ? ' (planned)' : '') + (w.backup ? ', backup ' + w.backup : ''); }).join('<br>') : 'none', true)
        + (p.backupFor.length ? line('Backup for', p.backupFor.map(function(w){ return w.holder + ': ' + w.label + ', ' + w.when; }).join('<br>'), true) : '')
        + line('Alerts', p.alerts.join('; ') || 'none')
        + line('Team Line', p.teamLine === null ? 'unknown' : p.teamLine ? 'member' : 'not a member')
        + line('Phone on file', p.phone ? 'yes' : 'no')
        + (p.out ? line('Out', (p.out.from ? dateText(p.out.from) + ' to ' : 'until ') + dateText(p.out.until) + (p.out.note ? '. ' + p.out.note : '')) : '')
        + '</div>';
    });
    out += '</div>';
    out += '<h4 class="tdc-h">Seats (' + m.seats.length + ')</h4><div class="tdc-grid">';
    m.seats.forEach(function(s){
      out += '<div class="tdc-card"><b>' + esc(s.title) + '</b><div class="tdc-sm">' + (s.status === 'filled' ? 'Held by ' + esc(s.holder) : esc(s.status)) + '</div>'
        + line('Duty hours', s.windows.length ? s.windows.map(function(w){ return w.label + ', ' + w.when; }).join('<br>') : 'none on the seat', true) + '</div>';
    });
    out += '</div>';
    out += '<h4 class="tdc-h">Who gets alerts today</h4><div class="tdc-list">' + m.lists.map(function(l){
      return '<div class="tdc-it"><b>' + esc(l.label) + ':</b> ' + esc(l.names.join(', ') || 'nobody set') + '</div>'; }).join('')
      + (m.oncall.length ? '<div class="tdc-it"><b>Old on-call list:</b> ' + esc(m.oncall.map(function(o){ return o.name + (o.to ? ' through ' + dateText(o.to) : ''); }).join(', ')) + '</div>' : '')
      + '<div class="tdc-it"><b>Wake-up calls:</b> set inside the wake-up service itself, not in the Hub.</div></div>';
    out += '<p class="tdc-sm" style="margin-top:12px;">Where these live today: duty hours and seats on the Team page; phones and absences on the staff list; alert lists in Settings below; Team Line members on Team Line. They come together here, and each old screen retires once editing here is approved.</p>';
    return out + '</div>';
    function line(k, v, raw){ return '<div class="tdc-ln"><span>' + k + '</span><span>' + (raw ? v.split('<br>').map(esc).join('<br>') : esc(v)) + '</span></div>'; }
  }
  var CSS = '.tdc-h{margin:18px 0 8px;font-size:15px;color:var(--navy,#0E3860)}.tdc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,250px),1fr));gap:10px}'
    + '.tdc-card{border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;background:#fff;font-size:13.5px;line-height:1.45}.tdc-off{opacity:.6}'
    + '.tdc-sm{font-size:12px;color:#55677a;margin-top:2px}.tdc-list{display:grid;gap:6px}.tdc-it{border:1px solid #e2e8f0;border-radius:8px;padding:8px 11px;background:#fff;font-size:13.5px;line-height:1.45}'
    + '.tdc-tag{display:inline-block;font-size:11px;font-weight:700;background:#f2f0e9;border-radius:6px;padding:1px 6px;margin-right:4px}'
    + '.tdc-week{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,270px),1fr));gap:10px}.tdc-day{border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;background:#fff;font-size:13px}'
    + '.tdc-row,.tdc-ln{display:grid;grid-template-columns:105px 1fr;gap:8px;padding:4px 0;border-top:1px solid #f1efe9}.tdc-ln{font-size:12.5px}.tdc-row span:first-child,.tdc-ln span:first-child{color:#55677a}'
    + '.tdc-gap{color:#a8322d;font-style:normal}';

  /* ctx carries the Hub's let/const globals (DATA, DUTY_AREAS, CC_ROLE_BY_EMAIL, sb), which a separate file cannot see. */
  function paint(box, ctx){
    ctx = ctx || {};
    box = box || (typeof document !== 'undefined' && document.getElementById('tdcBox'));
    if(!box) return;
    if(typeof document !== 'undefined' && !document.getElementById('tdcCss')){
      var st = document.createElement('style'); st.id = 'tdcCss'; st.textContent = CSS; document.head.appendChild(st); }
    var D = ctx.DATA || {};
    function draw(tl){
      try{
        var m = build({ now:new Date(), staff:D.coordinator_staff, profiles:D.role_profiles, positions:D.positions, windows:D.duty_windows,
          settings:D.ops_settings||{}, onCall:D.on_call_schedule, rolesByEmail:ctx.CC_ROLE_BY_EMAIL||{}, teamLine:tl },
          { areas:ctx.DUTY_AREAS, holder:root.dutyHolder, fallback:root.routeSeatNow, name:root.opsOwnerName, roleLabel:root.ccRoleLabel });
        box.innerHTML = html(m);
      }catch(e){ box.innerHTML = '<p class="hint">Could not draw this page: ' + esc(e.message) + '</p>'; }
    }
    draw(null);
    try{
      if(ctx.sb) ctx.sb.from('team_line_people').select('email,name,active').then(function(r){ if(!r.error) draw(r.data||[]); });
    }catch(e){}
  }

  var api = { build:build, html:html, paint:paint, css:CSS, chiToDate:chiToDate, chiParts:chiParts, whenText:whenText };
  if(typeof module !== 'undefined' && module.exports) module.exports = api;
  root.TDC = api;
})(typeof window !== 'undefined' ? window : globalThis);
