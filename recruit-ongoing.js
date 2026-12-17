/* =====================================================================================================================
   RECRUIT > ONGOING OPENINGS (2026-12-16, Krystal via Samantha: "the PRN team is doing great at picking up shifts in
   AxisCare, but it makes it hard for her to see what is actually open ongoing").
   Once a PRN Team member picks up a shift in AxisCare it no longer looks open, so a regular weekly shift that only PRN keeps
   covering hides. This view reads the next 4 weeks of AxisCare visits (axiscare-open-shifts, mode 'ongoing', office sign-in)
   and finds the regular weekly shifts (same client, same day, same time, in 2 or more weeks) that no regular caregiver holds:
   PRN is covering them, or nobody is. Those are the hours to hire for.
     · PRN = an AxisCare class with PRN in it (PRN TEAM - CNA, PRN TEAM - CAREGIVER), or on the Hub's PRN Teams list
     · a shift a regular caregiver holds in any of the weeks is left out (PRN covering a call-off is not an opening)
     · a shift seen only once in the 4 weeks is listed apart, as one-time
   Read only: nothing is sent, saved or changed. Shifts are still filled in AxisCare (her rule 2026-12-04).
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

  /* the model: pure, so the test can feed it made-up visits */
  function model(visits, prnIds){
    const prn = prnIds instanceof Set ? prnIds : new Set((prnIds || []).map(String));
    const vs = (visits || []).filter(v => v && v.date && v.client_id);
    const first = vs.length ? Math.min(...vs.map(v => dayMs(v.date))) : 0;
    const slots = new Map();
    for(const v of vs){
      const kind = !v.caregiver_id ? 'open' : prn.has(String(v.caregiver_id)) ? 'prn' : 'reg';
      const dow = dayOf(v.date), key = [v.client_id, dow, v.start24 || '', v.end24 || ''].join('|');
      let s = slots.get(key);
      if(!s){ s = { key, client_id:String(v.client_id), client:v.client || ('Client #' + v.client_id), dow, start:v.start || '', end:v.end || '', start24:v.start24 || '', end24:v.end24 || '',
        hours:Number(v.hours) || 0, weeks:new Set(), open:0, prn:0, reg:0, prnNames:{}, regNames:{}, dates:[] }; slots.set(key, s); }
      s.weeks.add(Math.floor((dayMs(v.date) - first) / (7 * 864e5)));
      s[kind]++; s.dates.push(v.date);
      if(kind === 'prn') s.prnNames[v.caregiver] = (s.prnNames[v.caregiver] || 0) + 1;
      if(kind === 'reg') s.regNames[v.caregiver] = (s.regNames[v.caregiver] || 0) + 1;
    }
    const all = [...slots.values()];
    const status = s => s.prn && !s.open ? 'prn' : s.open && !s.prn ? 'open' : 'mixed';
    const needs = all.filter(s => !s.reg && s.weeks.size >= 2).map(s => Object.assign(s, { status:status(s) }));
    const once = all.filter(s => !s.reg && s.weeks.size < 2).map(s => Object.assign(s, { status:status(s) }));
    /* one line per client and time: the days that share it */
    const fi = r => Math.min(...r.dows.map(d => ORDER.indexOf(d)));
    function rows(list){
      const by = new Map();
      for(const s of list){ const k = [s.client_id, s.start24, s.end24, s.status].join('|');
        let r = by.get(k); if(!r){ r = { client_id:s.client_id, client:s.client, start:s.start, end:s.end, start24:s.start24, hours:s.hours, status:s.status, dows:[], prnNames:{}, dates:[], band:band(s.start24) }; by.set(k, r); }
        r.dows.push(s.dow); r.dates.push(...s.dates); Object.keys(s.prnNames).forEach(n => { r.prnNames[n] = (r.prnNames[n] || 0) + s.prnNames[n]; }); }
      return [...by.values()].map(r => Object.assign(r, { days:dayList(r.dows), perWeek:r1(r.hours * r.dows.length) }))
        .sort((a, b) => fi(a) - fi(b) || String(a.start24).localeCompare(String(b.start24)));
    }
    const needRows = rows(needs), onceRows = rows(once);
    const clients = new Map();
    for(const r of needRows){ let c = clients.get(r.client_id); if(!c){ c = { client_id:r.client_id, client:r.client, rows:[], perWeek:0 }; clients.set(r.client_id, c); } c.rows.push(r); c.perWeek = r1(c.perWeek + r.perWeek); }
    const sum = f => r1(needRows.filter(f).reduce((t, r) => t + r.perWeek, 0));
    /* when the hours fall: day x band, for the "hire for" line */
    const when = {};
    for(const r of needRows) for(const d of r.dows){ const k = r.band; when[k] = when[k] || {}; when[k][d] = r1((when[k][d] || 0) + r.hours); }
    return { clients:[...clients.values()].sort((a, b) => b.perWeek - a.perWeek || a.client.localeCompare(b.client)), needRows, onceRows,
      totals:{ perWeek:sum(() => true), prn:sum(r => r.status === 'prn'), open:sum(r => r.status !== 'prn'), shifts:needRows.reduce((t, r) => t + r.dows.length, 0), clients:clients.size },
      when, visits:vs.length };
  }

  /* who is PRN: an AxisCare class with PRN in it, or on the Hub's PRN Teams list with an AxisCare id */
  async function prnIdsNow(){
    const ids = new Set(); let census = false;
    try{ const c = await get('cgdCensus')(); ((c && c.caregivers) || []).forEach(g => { if((g.classes || []).some(x => /\bprn\b/i.test(String(x)))) ids.add(String(g.id)); }); census = true; }catch(e){}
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
      const [r, p] = await Promise.all([
        fetch(FN, { method:'POST', headers:{ 'x-hub-token':tok, apikey:anon, Authorization:'Bearer ' + anon, 'Content-Type':'application/json' }, body:JSON.stringify({ mode:'ongoing', days:28 }) }).then(x => x.json()),
        prnIdsNow() ]);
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
    if(r.status === 'open') return '<span class="ron-st ron-open">Nobody</span>';
    const names = Object.keys(r.prnNames).sort((a, b) => r.prnNames[b] - r.prnNames[a]);
    return '<span class="ron-st ' + (r.status === 'prn' ? 'ron-prn' : 'ron-mix') + '">' + (r.status === 'prn' ? 'PRN covering' : 'PRN some weeks, nobody others') + '</span>'
      + '<span class="ron-names">' + names.map(esc).join(', ') + '</span>';
  }
  function rowHTML(r, showClient){
    return '<tr>' + (showClient ? '<td>' + esc(r.client) + '</td>' : '') + '<td><b>' + esc(r.days) + '</b></td><td>' + esc(r.start) + ' to ' + esc(r.end) + '</td><td class="ron-n">' + r.perWeek + ' h</td><td>' + who(r) + '</td></tr>';
  }
  function draw(){
    const box = document.getElementById('ronBox'); if(!box) return;
    const head = '<div class="ron-top"><div><b class="ron-h">Ongoing openings</b><div class="field-note">Regular weekly shifts in the next 4 weeks that no regular caregiver holds: PRN is covering them, or nobody is. These are the hours to hire for. Read from AxisCare; fill shifts there.</div></div>'
      + '<span style="flex:1"></span><button class="ghost" onclick="RON.load(true)"' + (ST.loading ? ' disabled' : '') + '>' + (ST.loading ? 'Reading AxisCare…' : '↻ Refresh') + '</button></div>';
    if(ST.err){ box.innerHTML = head + '<div class="ckd-msg ckd-err">Could not read AxisCare: ' + esc(ST.err) + ' <a href="javascript:void(0)" onclick="RON.load(true)">Try again</a></div>'; return; }
    if(!ST.data){ box.innerHTML = head + '<div class="field-note" style="padding:10px 2px">Reading the next 4 weeks from AxisCare…</div>'; return; }
    const M = model(ST.data.visits, ST.prnIds), t = M.totals;
    const warn = [];
    if((ST.data.incomplete_dates || []).length) warn.push('AxisCare did not answer for ' + ST.data.incomplete_dates.length + ' day' + (ST.data.incomplete_dates.length === 1 ? '' : 's') + ' (' + ST.data.incomplete_dates.join(', ') + '), so a shift on ' + (ST.data.incomplete_dates.length === 1 ? 'it' : 'them') + ' may be missing.');
    if(!ST.census) warn.push('The AxisCare caregiver list did not load, so PRN is read from the PRN Teams list only. Someone with the PRN class in AxisCare but not on PRN Teams shows as a regular caregiver here.');
    const tiles = '<div class="ron-tiles"><div class="ron-t"><b>' + t.perWeek + ' h</b><span>a week to hire for</span></div>'
      + '<div class="ron-t"><b>' + t.shifts + '</b><span>shifts a week, ' + t.clients + ' client' + (t.clients === 1 ? '' : 's') + '</span></div>'
      + '<div class="ron-t ron-t-prn"><b>' + t.prn + ' h</b><span>PRN covering every week</span></div>'
      + '<div class="ron-t ron-t-open"><b>' + t.open + ' h</b><span>nobody on it some or all weeks</span></div></div>';
    const hf = M.needRows.length ? '<div class="ron-hfl"><span class="ron-hfk">Hire for</span>' + hireFor(M.when) + '</div>' : '';
    const list = M.clients.length ? M.clients.map(c => '<div class="ron-c"><div class="ron-ch"><b>' + esc(c.client) + '</b><span>' + c.perWeek + ' h a week</span></div>'
        + '<table class="ron-tb"><tbody>' + c.rows.map(r => rowHTML(r, false)).join('') + '</tbody></table></div>').join('')
      : '<div class="ron-ok">Every regular weekly shift in the next 4 weeks has a regular caregiver. PRN is only covering call-offs and one-time shifts.</div>';
    const once = M.onceRows.length ? '<details class="ron-once"><summary>One-time shifts PRN or nobody has (' + M.onceRows.length + ')</summary><div class="field-note">Seen only once in the next 4 weeks, so not a regular opening.</div>'
      + '<table class="ron-tb"><tbody>' + M.onceRows.sort((a, b) => String(a.dates[0]).localeCompare(String(b.dates[0]))).map(r => '<tr><td>' + esc(r.client) + '</td><td><b>' + esc(fmtDate(r.dates[0])) + '</b></td><td>' + esc(r.start) + ' to ' + esc(r.end) + '</td><td class="ron-n">' + r.hours + ' h</td><td>' + who(r) + '</td></tr>').join('') + '</tbody></table></details>' : '';
    box.innerHTML = head + warn.map(w => '<div class="ckd-msg ckd-soft">' + esc(w) + '</div>').join('') + tiles + hf + list + once
      + '<div class="field-note ron-note">A regular weekly shift = the same client, day and time in 2 or more of the next 4 weeks. Left out: any shift a regular caregiver holds in one of the weeks (PRN covering a call-off). PRN = the PRN class in AxisCare or on Recruit &gt; PRN Teams. Updated ' + esc(new Date(ST.at).toLocaleTimeString('en-US', { hour:'numeric', minute:'2-digit', timeZone:'America/Chicago' })) + ' Central.</div>';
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
