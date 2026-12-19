/* =====================================================================================================================
   RECRUIT & ONBOARD > ONGOING OPENINGS (2026-12-16, Krystal via Samantha: "the PRN team is doing great at picking up shifts in
   AxisCare, but it makes it hard for her to see what is actually open ongoing").
   THE RULE (Samantha 2026-12-17): PRN can pick up shifts only up to 21 days out (the AxisCare pick-up window), and "we have
   PRNs who are accepting ongoing shifts sometimes, so just because a prn is assigned doesnt mean they didnt pick the shift up
   ongoing". A shift someone took on for good is on the repeating schedule past day 21; a shift PRN only picks up week to week
   is still OPEN past day 21. So an ongoing opening = a regular weekly shift (same client, day and time in 2 or more weeks of
   the next 5 weeks) with nobody on ANY of its visits from day 22 to day 36 (2 weeks of each weekday past the window). Who is on it, PRN or not, does not decide anything.
   Checked against live AxisCare 2026-12-17: these are exactly the repeating schedule lines that say Unassigned (15 shifts,
   8 clients); one open week inside a covered shift (Office Changed Caregiver, a call-in) is left out.
   Each opening also says who is holding it in the next 3 weeks (PRN marked), so Krystal knows who is covering meanwhile.
   Reads AxisCare through axiscare-open-shifts mode 'ongoing' (office sign-in). Read only: shifts are filled in AxisCare.
   ===================================================================================================================== */
(function(root){
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
  const get = n => { try{ return (0, eval)(n); }catch(e){ return undefined; } };
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], ORDER = [1, 2, 3, 4, 5, 6, 0];
  const FN = 'https://rdqujxiycycwhskyvrwa.supabase.co/functions/v1/axiscare-open-shifts';
  const ST = { data:null, at:0, loading:false, err:'', census:false, prnIds:null };

  const dayOf = d => new Date(String(d) + 'T00:00:00Z').getUTCDay();
  const dayMs = d => Date.parse(String(d) + 'T00:00:00Z');
  const r1 = n => Math.round(n * 10) / 10;
  function band(h24){ const h = Number(String(h24 || '').slice(0, 2)); return !Number.isFinite(h) ? '' : h < 5 ? 'overnight' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : h < 22 ? 'evening' : 'overnight'; }
  /* "Mon, Tue, Wed, Thu, Fri" reads as "Mon to Fri"; days in a row join with "to" */
  function dayList(dows){
    const xs = ORDER.filter(d => dows.includes(d)); if(!xs.length) return '';
    const idx = xs.map(d => ORDER.indexOf(d)), runs = [];
    let a = 0; for(let i = 1; i <= idx.length; i++) if(i === idx.length || idx[i] !== idx[i - 1] + 1){ runs.push([a, i - 1]); a = i; }
    return runs.map(([s, e]) => e - s >= 2 ? DOW[xs[s]] + ' to ' + DOW[xs[e]] : xs.slice(s, e + 1).map(d => DOW[d]).join(', ')).join(', ');
  }

  /* the model: pure, so the test can feed it made-up visits. today = the first day read (YYYY-MM-DD). */
  const WINDOW = 21;
  function model(visits, prnIds, today){
    const prn = prnIds instanceof Set ? prnIds : new Set((prnIds || []).map(String));
    const vs = (visits || []).filter(v => v && v.date && v.client_id);
    const t0 = today ? dayMs(today) : (vs.length ? Math.min(...vs.map(v => dayMs(v.date))) : 0);
    const far = v => dayMs(v.date) - t0 >= WINDOW * 864e5;   /* day 22 on (today is day 1) */
    const slots = new Map();
    for(const v of vs){
      const key = [v.client_id, dayOf(v.date), v.start24 || '', v.end24 || ''].join('|');
      let s = slots.get(key);
      if(!s){ s = { client_id:String(v.client_id), client:v.client || ('Client #' + v.client_id), dow:dayOf(v.date), start:v.start || '', end:v.end || '', start24:v.start24 || '', end24:v.end24 || '',
        hours:Number(v.hours) || 0, weeks:new Set(), far:0, farOpen:0, open:0, near:[], dates:[] }; slots.set(key, s); }
      s.weeks.add(Math.floor((dayMs(v.date) - t0) / (7 * 864e5)));
      s.dates.push(v.date);
      if(!v.caregiver_id) s.open++;
      if(far(v)){ s.far++; if(!v.caregiver_id) s.farOpen++; }
      else s.near.push(v.caregiver_id ? { name:v.caregiver || ('Caregiver #' + v.caregiver_id), prn:prn.has(String(v.caregiver_id)) } : null);
    }
    const all = [...slots.values()];
    /* every visit of the shift from day 22 on is open, and there are at least 2 of them (we read 5 weeks so each weekday
       falls twice past day 21): one open week (a one-time swap, a call-in) is not an opening */
    const openings = all.filter(s => s.far >= 2 && s.farOpen === s.far && s.weeks.size >= 2);
    const once = all.filter(s => s.weeks.size < 2 && s.open > 0);
    const fi = r => Math.min(...r.dows.map(d => ORDER.indexOf(d)));
    function rows(list){
      const by = new Map();
      for(const s of list){ const k = [s.client_id, s.start24, s.end24].join('|');
        let r = by.get(k); if(!r){ r = { client_id:s.client_id, client:s.client, start:s.start, end:s.end, start24:s.start24, hours:s.hours, dows:[], near:[], dates:[], band:band(s.start24) }; by.set(k, r); }
        r.dows.push(s.dow); r.near.push(...s.near); r.dates.push(...s.dates); }
      return [...by.values()].map(r => {
        const names = {}; let nobody = 0;
        r.near.forEach(x => { if(!x) nobody++; else { const k = x.name + (x.prn ? ' (PRN)' : ''); names[k] = (names[k] || 0) + 1; } });
        const held = Object.values(names).reduce((a, b) => a + b, 0);
        return Object.assign(r, { days:dayList(r.dows), perWeek:r1(r.hours * r.dows.length), names, nobody, held,
          status:!r.near.length ? 'none' : !nobody ? 'held' : !held ? 'open' : 'mixed' });
      }).sort((a, b) => fi(a) - fi(b) || String(a.start24).localeCompare(String(b.start24)));
    }
    const needRows = rows(openings), onceRows = rows(once);
    const clients = new Map();
    for(const r of needRows){ let c = clients.get(r.client_id); if(!c){ c = { client_id:r.client_id, client:r.client, rows:[], perWeek:0 }; clients.set(r.client_id, c); } c.rows.push(r); c.perWeek = r1(c.perWeek + r.perWeek); }
    const sum = f => r1(needRows.filter(f).reduce((t, r) => t + r.perWeek, 0));
    const when = {};
    for(const r of needRows) for(const d of r.dows){ const k = r.band; when[k] = when[k] || {}; when[k][d] = r1((when[k][d] || 0) + r.hours); }
    return { clients:[...clients.values()].sort((a, b) => b.perWeek - a.perWeek || a.client.localeCompare(b.client)), needRows, onceRows,
      totals:{ perWeek:sum(() => true), held:sum(r => r.status === 'held'), gaps:sum(r => r.status === 'open' || r.status === 'mixed'), shifts:needRows.reduce((t, r) => t + r.dows.length, 0), clients:clients.size },
      when, visits:vs.length, farVisits:vs.filter(far).length };
  }

  /* who is PRN: an AxisCare class with PRN in it, or on the Hub's PRN Teams list with an AxisCare id */
  async function prnIdsNow(){
    const ids = new Set(); let census = false;
    /* 12-17: the census read failed once on a live load and PRN tags quietly fell back to PRN Teams only: try twice */
    for(let tryN = 0; tryN < 2 && !census; tryN++){
      try{ const c = await get('cgdCensus')(); if(!c || !Array.isArray(c.caregivers)) throw new Error('no census');
        c.caregivers.forEach(g => { if((g.classes || []).some(x => /\bprn\b/i.test(String(x)))) ids.add(String(g.id)); }); census = true; }
      catch(e){ if(!tryN) await new Promise(r => setTimeout(r, 4000)); } }
    try{ const T = typeof get('prnLoad') === 'function' ? await get('prnLoad')() : get('PRN_T');
      ((T && T.tracks) || []).forEach(t => { if(t && t.track === 'prn_team' && t.axiscare_caregiver_id) ids.add(String(t.axiscare_caregiver_id)); }); }catch(e){}
    return { ids, census };
  }
  async function load(force){
    const box = document.getElementById('ronBox'); if(!box) return;
    if(ST.loading) return;
    if(!force && ST.data && Date.now() - ST.at < 10 * 60 * 1000){ draw(); return; }
    ST.loading = true; ST.err = ''; draw();
    try{
      const tok = typeof get('trainHubTok') === 'function' ? await get('trainHubTok')() : '';
      const anon = get('TRAINING_HUB_ANON') || '';
      /* 12-17: one after the other, not together: both read AxisCare, and the burst made AxisCare refuse the class read */
      const r = await fetch(FN, { method:'POST', headers:{ 'x-hub-token':tok, apikey:anon, Authorization:'Bearer ' + anon, 'Content-Type':'application/json' }, body:JSON.stringify({ mode:'ongoing', days:35 }) }).then(x => x.json());
      const p = await prnIdsNow();
      if(!r || r.error) throw new Error((r && r.error) || 'no answer');
      if(!Array.isArray(r.visits)) throw new Error('The AxisCare reader is not updated yet (no visit list came back).');
      ST.data = r; ST.prnIds = p.ids; ST.census = p.census; ST.at = Date.now();
    }catch(e){ ST.err = e.message || String(e); }
    ST.loading = false; draw();
  }

  const BAND_T = { morning:'mornings', afternoon:'afternoons', evening:'evenings', overnight:'overnights' };
  function hireFor(when){
    return ['morning', 'afternoon', 'evening', 'overnight'].filter(b => when[b]).map(b => {
      const ds = Object.keys(when[b]).map(Number), h = r1(ds.reduce((t, d) => t + when[b][d], 0));
      return '<span class="ron-hf"><b>' + esc(dayList(ds)) + '</b> ' + BAND_T[b] + ' <em>' + h + ' h</em></span>'; }).join('');
  }
  function who(r){
    if(r.status === 'none') return '<span class="ron-names">Not on the schedule in the next 3 weeks</span>';
    const names = Object.keys(r.names).sort((a, b) => r.names[b] - r.names[a]);
    const lab = r.status === 'held' ? '<span class="ron-st ron-prn">Covered next 3 weeks</span>' : r.status === 'open' ? '<span class="ron-st ron-open">Nobody next 3 weeks</span>' : '<span class="ron-st ron-mix">Gaps next 3 weeks</span>';
    return lab + '<span class="ron-names">' + names.map(n => esc(n) + (r.names[n] > 1 ? ' ×' + r.names[n] : '')).join(', ') + (r.nobody && r.held ? (names.length ? ', ' : '') + 'nobody ×' + r.nobody : '') + '</span>';
  }
  function rowHTML(r, showClient){
    return '<tr>' + (showClient ? '<td>' + esc(r.client) + '</td>' : '') + '<td><b>' + esc(r.days) + '</b></td><td>' + esc(r.start) + ' to ' + esc(r.end) + '</td><td class="ron-n">' + r.perWeek + ' h</td><td>' + who(r) + '</td></tr>';
  }
  function draw(){
    const box = document.getElementById('ronBox'); if(!box) return;
    /* 2026-12-18: the Capacity board above shares this read (capacity-board.js) */
    try{ if(root.CAP) setTimeout(() => root.CAP.draw(), 0); }catch(e){}
    const head = '<div class="ron-top"><div><b class="ron-h">Ongoing openings</b><div class="field-note">Regular weekly shifts with nobody on them in both weeks past day 21 (past the 21 days PRN can pick up). In AxisCare these are repeating schedule lines that say Unassigned, so nobody has them for good: these are the hours to hire for. When a caregiver takes one for good, put them on the repeating schedule in AxisCare and it leaves this list.</div></div>'
      + '<span style="flex:1"></span><button class="ghost" onclick="RON.load(true)"' + (ST.loading ? ' disabled' : '') + '>' + (ST.loading ? 'Reading AxisCare…' : '↻ Refresh') + '</button></div>';
    if(ST.err){ box.innerHTML = head + '<div class="ckd-msg ckd-err">Could not read AxisCare: ' + esc(ST.err) + ' <a href="javascript:void(0)" onclick="RON.load(true)">Try again</a></div>'; return; }
    if(!ST.data){ box.innerHTML = head + '<div class="field-note" style="padding:10px 2px">Reading the next 5 weeks from AxisCare…</div>'; return; }
    const M = model(ST.data.visits, ST.prnIds, String(ST.data.window || '').slice(0, 10)), t = M.totals;
    const warn = [];
    const t0d = String(ST.data.window || '').slice(0, 10);
    const farMissing = (ST.data.incomplete_dates || []).filter(d => t0d && dayMs(d) - dayMs(t0d) >= WINDOW * 864e5);
    if(farMissing.length) warn.push('NOT COMPLETE: AxisCare did not answer for ' + farMissing.length + ' day' + (farMissing.length === 1 ? '' : 's') + ' past day 21, so openings may be missing from this list. Press Refresh to read AxisCare again.');
    else if((ST.data.incomplete_dates || []).length) warn.push('AxisCare did not answer for ' + ST.data.incomplete_dates.length + ' day' + (ST.data.incomplete_dates.length === 1 ? '' : 's') + ' (' + ST.data.incomplete_dates.join(', ') + '), so a shift on ' + (ST.data.incomplete_dates.length === 1 ? 'it' : 'them') + ' may be missing.');
    if(!ST.census) warn.push('AxisCare classes could not be read, so (PRN) marks come from the PRN Teams list only and may miss someone. The openings themselves are not affected. Press Refresh.');
    if(M.visits && !M.farVisits) warn.push('AxisCare has no visits on the schedule past day 21 yet, so no opening can show. The repeating schedules may not run that far ahead.');
    const tiles = '<div class="ron-tiles"><div class="ron-t"><b>' + t.perWeek + ' h</b><span>a week to hire for</span></div>'
      + '<div class="ron-t"><b>' + t.shifts + '</b><span>shifts a week, ' + t.clients + ' client' + (t.clients === 1 ? '' : 's') + '</span></div>'
      + '<div class="ron-t ron-t-prn"><b>' + t.held + ' h</b><span>covered the next 3 weeks meanwhile</span></div>'
      + '<div class="ron-t ron-t-open"><b>' + t.gaps + ' h</b><span>with gaps in the next 3 weeks too</span></div></div>';
    const hf = M.needRows.length ? '<div class="ron-hfl"><span class="ron-hfk">Hire for</span>' + hireFor(M.when) + '</div>' : '';
    const list = M.clients.length ? M.clients.map(c => '<div class="ron-c"><div class="ron-ch"><b>' + esc(c.client) + '</b><span>' + c.perWeek + ' h a week</span></div>'
        + '<table class="ron-tb"><tbody>' + c.rows.map(r => rowHTML(r, false)).join('') + '</tbody></table></div>').join('')
      : farMissing.length ? '<div class="ckd-msg ckd-err">Could not read enough of AxisCare to say whether anything is open. Press Refresh.</div>'
      : '<div class="ron-ok">Every regular weekly shift has someone on it past day 21. No ongoing openings.</div>';
    const once = M.onceRows.length ? '<details class="ron-once"><summary>One-time open shifts (' + M.onceRows.length + ')</summary><div class="field-note">Open, but seen only once in the next 5 weeks, so not a regular opening.</div>'
      + '<table class="ron-tb"><tbody>' + M.onceRows.sort((a, b) => String(a.dates[0]).localeCompare(String(b.dates[0]))).map(r => '<tr><td>' + esc(r.client) + '</td><td><b>' + esc(fmtDate(r.dates[0])) + '</b></td><td>' + esc(r.start) + ' to ' + esc(r.end) + '</td><td class="ron-n">' + r.hours + ' h</td><td>' + who(r) + '</td></tr>').join('') + '</tbody></table></details>' : '';
    box.innerHTML = head + warn.map(w => '<div class="ckd-msg ' + (/^NOT COMPLETE/.test(w) ? 'ckd-err' : 'ckd-soft') + '">' + esc(w) + '</div>').join('') + tiles + hf + list + once
      + '<div class="field-note ron-note">An opening = the same client, day and time every week, with nobody on it in both weeks past day 21. A shift someone took on for good (PRN included) is on the repeating schedule, so it is not listed; one open week (a swap or call-in) is not listed either. (PRN) = the PRN class in AxisCare or on PRN Teams. Updated ' + esc(new Date(ST.at).toLocaleTimeString('en-US', { hour:'numeric', minute:'2-digit', timeZone:'America/Chicago' })) + ' Central.</div>';
  }
  function fmtDate(d){ try{ return new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday:'short', month:'short', day:'numeric', timeZone:'UTC' }); }catch(e){ return d; } }

  if(typeof document !== 'undefined' && !document.getElementById('ronCss')){
    const st = document.createElement('style'); st.id = 'ronCss';
    st.textContent = '.ron-top{display:flex;align-items:flex-start;gap:10px;margin-bottom:12px}.ron-h{font-size:15px;color:var(--navy)}'
      + '.ron-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:6px 0 12px}.ron-t{background:#fff;border:1px solid var(--border);border-radius:10px;padding:10px 12px}'
      + '.ron-t b{display:block;font-size:22px;color:var(--navy)}.ron-t span{font-size:12.5px;color:var(--text-muted)}.ron-t-prn b{color:#6D28D9}.ron-t-open b{color:#B42318}'
      + '.ron-hfl{display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center;margin:0 0 12px}.ron-hfk{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--text-muted);font-weight:700}'
      + '.ron-hf{background:var(--bg);border:1px solid var(--border);border-radius:999px;padding:3px 10px;font-size:12.5px}.ron-hf em{font-style:normal;color:var(--text-muted)}'
      + '.ron-c{background:#fff;border:1px solid var(--border);border-radius:10px;padding:10px 12px;margin-bottom:10px}.ron-ch{display:flex;justify-content:space-between;gap:8px;margin-bottom:6px}.ron-ch b{color:var(--navy)}.ron-ch span{font-size:12.5px;color:var(--text-muted);font-weight:600}'
      + '.ron-tb{width:100%;border-collapse:collapse;font-size:13px;table-layout:fixed}.ron-c .ron-tb td:nth-child(1){width:130px}.ron-c .ron-tb td:nth-child(2){width:180px}.ron-c .ron-tb td:nth-child(3){width:64px}.ron-once .ron-tb td:nth-child(1){width:150px}.ron-once .ron-tb td:nth-child(2){width:110px}.ron-once .ron-tb td:nth-child(3){width:180px}.ron-once .ron-tb td:nth-child(4){width:52px}.ron-tb td{padding:5px 6px;border-top:1px solid var(--border);vertical-align:top}.ron-n{white-space:nowrap;text-align:right}'
      + '.ron-st{display:inline-block;font-size:11.5px;font-weight:700;border-radius:999px;padding:1px 8px;margin-right:6px}.ron-prn{background:#EDE9FE;color:#5B21B6}.ron-open{background:#FEE4E2;color:#B42318}.ron-mix{background:#FEF0C7;color:#93370D}'
      + '.ron-names{font-size:12.5px;color:var(--text-muted)}.ron-ok{background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;padding:10px 12px;color:#166534;font-size:13.5px}'
      + '.ron-once{margin-top:12px}.ron-once summary{cursor:pointer;font-weight:600;color:var(--navy);font-size:13.5px}.ron-note{margin-top:12px}'
      + '@media(max-width:640px){.ron-tb{table-layout:auto}.ron-c .ron-tb td{width:auto!important}.ron-once .ron-tb td:nth-child(4){display:none}}';
    document.head.appendChild(st);
  }
  root.RON = { load, draw, model, dayList, _st:ST };
})(typeof window !== 'undefined' ? window : globalThis);
