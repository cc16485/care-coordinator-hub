/* =====================================================================================================================
   DRIVER COMPLIANCE, the office half (Samantha 2026-10-13, her 7-point ask; spec launch/review/driver-compliance-spec.md).
   One card on a person's page: the caregiver page's Checks tab and the applicant page's Hiring tab, plus one line in the
   caregiver Overview's "Anything in the way of scheduling?" when they are not an Approved Driver.
   Everything comes from the server function driver-compliance (staff sign-in; the server decides who may do what and this
   page shows the server's own refusal words). Documents open only through the server's logged open (a five-minute link,
   every open written to the access log with your name); no storage address is ever drawn on the page.
     DRV.mount(el, key)       key = { caregiver_id, axiscare_id } | { offer_id } | { applicant_id } (resolved to its offer)
     DRV.gate(el, key)        the one Overview line (empty for an Approved Driver)
   Every action reads the record again and redraws. One card, never stacked layers (her rule).
   ===================================================================================================================== */
(function(){
  'use strict';
  const FN = 'driver-compliance';
  const esc = t => String(t == null ? '' : t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  const STATUS = {
    non_driver: ['Non-Driver', '#3A342C', '#F4F2ED'],
    pending:    ['Pending Verification', '#92400E', '#FEF3C7'],
    approved:   ['Approved Driver', '#15803D', '#DCFCE7'],
    suspended:  ['Suspended', '#B91C1C', '#FEE2E2'],
    none:       ['Not set up yet', '#6E6559', '#F4F2ED'],
  };
  const DOC_LABEL = { license_front:'License (front)', license_back:'License (back)', insurance:'Proof of auto insurance', mvr:'Driving record (MVR)', other:'Other document' };   /* the server's own labels; docs carry label too */
  const EVENT_WORD = { created:'Set up', agreement_signed:'Agreement signed', doc_uploaded:'Document uploaded', verified:'Verified', approved:'Approved to drive',
    suspended:'Suspended', non_driver:'Marked Non-Driver', driver_requested:'Asked to drive', reminder_sent:'Reminder sent', reminder_held:'Reminder held',
    reminder_refused:'Reminder not sent', expired:'Expired', note:'Note' };
  const VERIFY_WORD = { license:'license', insurance:'insurance', coverage:'coverage for transporting clients', mvr:'driving record' };
  const central = iso => { try{ return new Date(iso).toLocaleString('en-US', { timeZone:'America/Chicago', month:'short', day:'numeric', year:'numeric', hour:'numeric', minute:'2-digit' }); }catch(_){ return String(iso || ''); } };
  const day = d => { if(!d) return ''; try{ return new Date(String(d).slice(0,10) + 'T12:00:00').toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric' }); }catch(_){ return String(d); } };
  const todayCentral = () => { try{ return new Date().toLocaleDateString('en-CA', { timeZone:'America/Chicago' }); }catch(_){ return new Date().toISOString().slice(0,10); } };
  function daysLeft(d){
    if(!d) return null;
    const a = Date.parse(String(d).slice(0,10) + 'T12:00:00Z'), b = Date.parse(todayCentral() + 'T12:00:00Z');
    return isNaN(a) ? null : Math.round((a - b) / 864e5);
  }
  function leftWords(n){
    if(n == null) return '';
    if(n < 0) return '<b style="color:#B91C1C">expired ' + (-n) + ' day' + (n === -1 ? '' : 's') + ' ago</b>';
    if(n === 0) return '<b style="color:#B91C1C">expires today</b>';
    const c = n <= 7 ? '#B91C1C' : n <= 30 ? '#B45309' : '#6E6559';
    return '<span style="color:' + c + ';font-weight:' + (n <= 30 ? 700 : 400) + '">' + n + ' day' + (n === 1 ? '' : 's') + ' left</span>';
  }
  const keyStr = k => JSON.stringify(k || {});
  const idOf = k => { const o = {}; ['caregiver_id','axiscare_id','offer_id'].forEach(x => { if(k && k[x] != null && k[x] !== '') o[x] = String(k[x]); }); return o; };

  /* the server, through the Hub's own sign-in. Answers { ok, status, data, error } and never throws. */
  async function call(body){
    try{
      const r = await sb.functions.invoke(FN, { body });
      if(r.error){
        let j = null; try{ if(r.error.context && typeof r.error.context.json === 'function') j = await r.error.context.json(); }catch(_){}
        const status = (r.error.context && r.error.context.status) || 0;
        return { ok:false, status, data:j || {}, error:(j && j.error) || r.error.message || 'The driver compliance server did not answer.' };
      }
      if(!r.data || r.data.error) return { ok:false, status:200, data:r.data || {}, error:(r.data && r.data.error) || 'The driver compliance server did not answer.' };
      return { ok:true, status:200, data:r.data, error:'' };
    }catch(e){ return { ok:false, status:0, data:{}, error:'Could not reach the driver compliance server: ' + ((e && e.message) || 'no answer') }; }
  }

  /* an applicant's page knows the application, not the offer: the main profile's own read names the offer (and the Hub record) */
  const RESOLVED = {};
  async function resolve(k){
    if(!k || !k.applicant_id) return idOf(k);
    const ks = String(k.applicant_id);
    if(RESOLVED[ks]) return RESOLVED[ks];
    try{
      const r = await sb.functions.invoke('hire-profile', { body:{ action:'get', applicant_id:k.applicant_id } });
      const ids = (r && r.data && r.data.ids) || {};
      const o = {}; if(ids.offer_id) o.offer_id = String(ids.offer_id); if(ids.caregiver_id != null) o.caregiver_id = String(ids.caregiver_id);
      if(Object.keys(o).length) RESOLVED[ks] = o;
      return o;
    }catch(_){ return {}; }
  }

  /* one read per person, shared by the card and the Overview line */
  const CACHE = {};
  function read(ids, force){
    const ks = keyStr(ids);
    if(!force && CACHE[ks] && Date.now() - CACHE[ks].at < 60000) return CACHE[ks].p;
    const p = call(Object.assign({ action:'get' }, ids));
    CACHE[ks] = { at:Date.now(), p };
    return p;
  }
  function drop(ids){ delete CACHE[keyStr(ids)]; }

  /* ---- the card -------------------------------------------------------------------------------------------------- */
  const CARDS = {};   /* number -> { el, ids, k, form, msg, blockers, data }; a number is never reused, so a drawn button always finds its own card */
  let N = 0;
  function cardFor(el){ for(const n of Object.keys(CARDS)){ if(!CARDS[n].el.isConnected) delete CARDS[n]; } return Object.values(CARDS).find(c => c.el === el) || null; }
  function cardIdx(c){ return c.n; }
  async function mount(el, k, opt){
    if(!el) return;
    el.innerHTML = '<div class="field-note">Reading their driver record…</div>';
    const ids = await resolve(k);
    let c = cardFor(el);
    if(!c){ c = { el, n:++N }; CARDS[c.n] = c; }
    Object.assign(c, { k, ids, openDetail:null, form:null, msg:'', msgOk:false, blockers:null, roster:(opt && opt.roster) || c.roster || null });
    if(!Object.keys(ids).length){ el.innerHTML = '<div class="field-note">No offer or Hub record is connected to this person yet, so there is no driver record to show.</div>'; return; }
    await load(c);
  }
  async function load(c, force){
    const r = await read(c.ids, force);
    if(!c.el.isConnected) return;
    c.data = r; draw(c);
  }
  function pill(st){ const s = STATUS[st] || STATUS.none; return '<span class="tag-chip" style="background:' + s[2] + ';color:' + s[1] + ';font-weight:800">' + esc(s[0]) + '</span>'; }
  const kv = (k, v) => '<div style="display:flex;gap:8px;font-size:13.5px;padding:3px 0;border-bottom:1px dashed #EEE9DF"><span class="field-note" style="min-width:150px;flex:none">' + k + '</span><span style="min-width:0;flex:1">' + v + '</span></div>';
  const by = (at, who) => at ? '<span style="color:#15803D;font-weight:700">Verified</span> <span class="field-note">' + esc(day(at)) + (who ? ' by ' + esc(who) : '') + '</span>' : '<span style="color:#B45309;font-weight:700">Not verified</span>';
  function docBtns(c, docs, kinds){
    const list = (docs || []).filter(d => kinds.includes(d.kind) && !d.superseded_at).sort((a, z) => kinds.indexOf(a.kind) - kinds.indexOf(z.kind));   /* front before back */
    if(!list.length) return '<span class="field-note">none on file</span>';
    const i = cardIdx(c);
    return list.map(d => '<button type="button" class="ibtn" style="margin:0 4px 4px 0" data-doc="' + esc(d.id) + '" onclick="DRV.open(' + i + ',\'' + esc(d.id) + '\',this)">Open ' + esc(docWord(d)) + '</button>'
      + '<span class="field-note" style="margin-right:8px">' + (d.uploaded_at ? esc(day(d.uploaded_at)) : '') + (d.uploaded_by ? ' · ' + esc(d.uploaded_by === 'caregiver' ? 'from the caregiver' : d.uploaded_by) : '') + '</span>').join('');
  }
  /* the server's label ("License (front)") as a button word: "Open front", "Open proof of auto insurance" */
  function docWord(d){ const l = String(d.label || DOC_LABEL[d.kind] || d.kind); const m = l.match(/^License \((front|back)\)$/); return m ? m[1] : l.replace(/^[A-Z](?=[a-z])/, (x) => x.toLowerCase()); }
  /* ---- 2026-11-21 (Samantha): the Driving tab. "make it clear if this caregiver is an approved driver or NOT A DRIVER" ---- */
  function banner(st, d){
    const cleared = st === 'approved' && d && d.cleared_to_drive !== false;
    const B = cleared ? ['#15803D', '#DCFCE7', '#86EFAC', 'APPROVED DRIVER', 'May drive clients in their own car. License and insurance are verified and current.']
      : st === 'approved' ? ['#B91C1C', '#FEE2E2', '#FCA5A5', 'NOT CLEARED TO DRIVE', 'Approved before, but a license or insurance date has passed. Never schedule them to drive a client until new documents are verified.']
      : st === 'non_driver' ? ['#B91C1C', '#FEE2E2', '#FCA5A5', 'NOT A DRIVER', 'Never schedule them to drive a client, for errands, outings or appointments. They may work every non-driving visit.']
      : st === 'suspended' ? ['#B91C1C', '#FEE2E2', '#FCA5A5', 'NOT A DRIVER RIGHT NOW (SUSPENDED)', 'Never schedule them to drive a client until the office verifies new documents and approves again.']
      : st === 'pending' ? ['#92400E', '#FEF3C7', '#FCD34D', 'NOT A DRIVER YET (WAITING FOR THE OFFICE)', 'They want to drive, but nobody has approved them. Never schedule them to drive a client until they show here as Approved Driver.']
      : ['#B91C1C', '#FEE2E2', '#FCA5A5', 'NOT A DRIVER (NOT SET UP)', 'We have no driver record for them, so they may not drive a client. Finish this tab.'];
    return '<div class="drv-banner" style="border:2px solid ' + B[2] + ';background:' + B[1] + ';border-radius:12px;padding:12px 16px;margin-bottom:10px">'
      + '<div style="font-size:20px;font-weight:900;letter-spacing:.02em;color:' + B[0] + '">' + (cleared ? '✓ ' : '✕ ') + esc(B[3]) + '</div>'
      + '<div style="font-size:13.5px;margin-top:3px;color:#3A342C">' + esc(B[4]) + '</div>'
      + (cleared ? '' : '<div class="field-note" style="margin-top:4px">The Hub already keeps anyone who is not an Approved Driver off shifts that include transporting a client.</div>') + '</div>';
  }
  function leftHtml(c, d){
    const a = d && d.audit; if(!a) return '';
    if(a.done) return '<div style="background:#F0F7F4;border:1px solid #B7E0CB;border-radius:10px;padding:7px 12px;margin-bottom:10px;font-size:13.5px;color:#15803D"><b>✓ This tab is complete.</b>'
      + (a.confirmed ? ' <span class="field-note">Non-Driver checked with them ' + esc(a.confirmed.how) + (a.confirmed.by ? ' by ' + esc(a.confirmed.by) : '') + ', ' + esc(central(a.confirmed.at)) + '.</span>' : '') + '</div>';
    return '<div style="background:#FFF7ED;border:1px solid #FCD9A8;border-radius:10px;padding:7px 12px;margin-bottom:10px;font-size:13.5px"><b>Still to do on this tab:</b><ul style="margin:3px 0 0 18px;padding:0">'
      + (a.left || []).map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div>';
  }
  /* 2026-12-02 (Samantha, "Finish in AxisCare card"): the server puts their Driver or Non-Driver class, license date and a note
     into AxisCare by itself; AxisCare's API cannot change Transportation, the car insurance certification or the Driver
     message group, so this card lists those three with the links, and the office ticks each one after doing it. */
  const PUSH_WORD = { confirmed:'done', unchanged:'already right', practice:'practice only (switch off)', sent:'sent, not confirmed', refused:'did not go through', no_credentials:'did not go through', skipped:'skipped' };
  function finishHtml(c, d){
    const f = d && d.axis_finish; if(!f || !f.needed) return '';
    const i = cardIdx(c), last = d.axis_last, live = d.axis_live === true;
    const head = f.for === 'driver' ? 'Approved Driver' : f.for === 'non_driver' ? 'Non-Driver' : 'Suspended';
    let h = '<div style="border:1px solid ' + (f.left ? '#BFD4EA' : '#B7E0CB') + ';background:' + (f.left ? '#F5F9FD' : '#F0F7F4') + ';border-radius:10px;padding:8px 12px;margin-bottom:10px;font-size:13.5px">';
    h += '<div style="font-weight:800;color:var(--navy,#0D365F)">Finish in AxisCare' + (f.left ? ' · ' + f.left + ' left' : ' · ✓ done') + '</div>';
    if(last){
      const cw = PUSH_WORD[last.class] || last.class, nw = PUSH_WORD[last.note] || last.note;
      h += '<div class="field-note" style="margin:2px 0 6px">The Hub already set the class' + (last.moment === 'approved' ? ' and license date' : '') + ' in AxisCare: ' + esc(cw)
        + (last.note && last.note !== 'skipped' ? '; note: ' + esc(nw) : '') + ' (' + esc(central(last.at)) + ').'
        + (!live ? ' The AxisCare switch is off, so nothing was written yet.' : '') + '</div>';
    } else h += '<div class="field-note" style="margin:2px 0 6px">' + esc(head) + ': do these on AxisCare\'s own screens (the Hub cannot change them), then tick each one.</div>';
    if(!f.axiscare_id) h += '<div style="color:#B45309;font-size:13px;margin-bottom:4px">No AxisCare number on their Hub record, so the links to their AxisCare page are missing. Find them in AxisCare by name.</div>';
    h += f.steps.map(s => '<div style="display:flex;gap:8px;align-items:flex-start;padding:5px 0;border-top:1px solid #E3ECF5">'
      + '<input type="checkbox" ' + (s.done ? 'checked ' : '') + 'aria-label="' + esc(s.label) + ' done" style="margin-top:3px;width:18px;height:18px;flex:0 0 auto" onchange="DRV.finish(' + i + ',\'' + s.step + '\',this.checked,this)">'
      + '<div style="flex:1"><b>' + esc(s.label) + '</b>' + (s.link ? ' <a href="' + esc(s.link) + '" target="_blank" rel="noopener" style="font-weight:700">Open in AxisCare</a>' : '')
      + '<div style="font-size:12.5px;color:#4B5563">' + esc(s.how) + '</div>'
      + (s.done ? '<div class="field-note">Done' + (s.by ? ' by ' + esc(s.by) : '') + (s.at ? ', ' + esc(central(s.at)) : '') + '</div>' : '') + '</div></div>').join('');
    return h + '</div>';
  }
  async function finishTick(i, step, done, box){
    const c = cardAt(i); if(!c) return; const row = rowOf(c); if(!row) return;
    if(box) box.disabled = true;
    const r = await call({ action:'axis_finish', key:row.id, step, done:!!done });
    await after(c, r, done ? 'Ticked.' : 'Unticked.');
  }
  function nonDriverHtml(c, row, d, ev){
    const i = cardIdx(c), a = (d && d.audit) || {};
    const signed = row.agreement_form === 'non_driver' && row.agreement_signed_at;
    let h = '<div style="display:grid;gap:8px;margin-bottom:6px">';
    h += '<div style="border:1px solid var(--border,#e4e1d8);border-radius:10px;padding:9px 12px;font-size:13.5px"><b>Non-Driver Agreement:</b> '
      + (signed ? '<span style="color:#15803D;font-weight:700">✓ signed ' + esc(central(row.agreement_signed_at)) + '</span> '
          + (row.agreement_pdf ? '<button type="button" class="ibtn" style="margin-left:6px" onclick="DRV.open(' + i + ',\'agreement\',this)">Open the signed form</button>' : '')
        : '<span style="color:#B91C1C;font-weight:800">Not signed.</span> They must sign it. <button type="button" class="ibtn ibtn-strong" style="margin-left:6px" onclick="DRV.sendWhy(' + i + ',\'change\')">Send them the form to sign</button>')
      + '</div>';
    h += '<div style="border:1px solid var(--border,#e4e1d8);border-radius:10px;padding:9px 12px;font-size:13.5px"><b>Is Non-Driver right?</b> '
      + (a.confirmed ? '<span style="color:#15803D;font-weight:700">✓ Checked with them ' + esc(a.confirmed.how) + (a.confirmed.by ? ' by ' + esc(a.confirmed.by) : '') + ', ' + esc(central(a.confirmed.at)) + '.</span>'
        : '<span style="color:#B45309;font-weight:700">Not checked with them yet.</span> <span class="field-note">' + esc(row.status_reason || '') + '</span>')
      + '<div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">'
      + (a.confirmed ? '' : '<button type="button" class="ibtn ibtn-strong" onclick="DRV.form(' + i + ',\'confirm\')">They confirmed: they do not drive clients</button>')
      + '<button type="button" class="ibtn" onclick="DRV.sendWhy(' + i + ',\'change\')">They do drive: send them the driver link</button></div>'
      + '<div class="field-note" style="margin-top:4px">The driver link lets them upload their license and insurance and sign the driver agreement. They stay NOT A DRIVER until the office verifies and approves.</div>'
      + (c.form === 'confirm' ? confirmForm(c) : '') + '</div>';
    return h + '</div>';
  }
  function confirmForm(c){
    const i = cardIdx(c);
    return '<div class="drv-form" style="margin-top:8px;background:#FAF9F6;border:1px solid var(--border,#e4e1d8);border-radius:10px;padding:10px 12px">'
      + '<label style="display:block;font-size:12px;font-weight:700;color:#6E6559;margin:0 0 2px">How did you check?</label>'
      + '<select id="drvHow' + i + '" ' + inp + '><option value="">Choose…</option><option value="phone">By phone</option><option value="text">By text</option><option value="in_person">In person</option></select>'
      + '<label style="display:block;font-size:12px;font-weight:700;color:#6E6559;margin:6px 0 2px">Note (optional)</label><textarea id="drvNote' + i + '" rows="2" ' + inp + ' placeholder="e.g. no car right now"></textarea>'
      + '<div style="margin-top:8px;display:flex;gap:6px"><button type="button" class="ibtn ibtn-strong" onclick="DRV.confirm(' + i + ',this)">Record it</button><button type="button" class="ibtn" onclick="DRV.form(' + i + ',\'\')">Cancel</button></div></div>';
  }
  /* the pictures on the page: each one through the server's logged open (your name, every look); kept for four minutes */
  const LOOK = {};
  function quickLook(c, docs){
    const kinds = [['license_front', 'License, front'], ['license_back', 'License, back'], ['insurance', 'Auto insurance']];
    const i = cardIdx(c);
    const cell = ([k, label]) => {
      const dd = (docs || []).find(x => x.kind === k && !x.superseded_at);
      const inner = dd ? '<div class="drv-look" data-doc="' + esc(dd.id) + '" data-ct="' + esc(dd.content_type || '') + '" style="height:170px;display:flex;align-items:center;justify-content:center;background:#F4F2ED;border-radius:8px;overflow:hidden"><span class="field-note">Loading…</span></div>'
          + '<div class="field-note" style="margin-top:3px">' + (/^GoHighLevel/.test(String(dd.uploaded_by || '')) ? 'from GoHighLevel (pre-hire)' + (dd.expires ? ', it says expires ' + esc(day(dd.expires)) : '') : dd.uploaded_at ? 'uploaded ' + esc(day(dd.uploaded_at)) : '') + (dd.verified_at ? ' · <span style="color:#15803D;font-weight:700">verified</span>' : ' · <span style="color:#B45309;font-weight:700">not verified</span>') + '</div>'
        : '<div style="height:170px;display:flex;align-items:center;justify-content:center;background:#FEF2F2;border:1px dashed #FCA5A5;border-radius:8px;color:#B91C1C;font-weight:700;font-size:13px;text-align:center;padding:8px">Not on file</div>';
      return '<div style="min-width:0"><div style="font-size:12.5px;font-weight:800;color:var(--navy,#0D365F);margin-bottom:4px">' + label + '</div>' + inner + '</div>';
    };
    const any = (docs || []).some(x => ['license_front','license_back','insurance'].includes(x.kind) && !x.superseded_at);
    const all3 = ['license_front','license_back','insurance'].every(k => (docs || []).some(x => x.kind === k && !x.superseded_at));
    setTimeout(() => fillLooks(c), 0);
    return '<div style="font-size:13.5px;font-weight:800;margin:2px 0 6px">Pre-hire license and insurance <span class="field-note" style="font-weight:400">(tap a picture to see it full size; every look is logged with your name)</span></div>'
      + '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px">' + kinds.map(cell).join('') + '</div>'
      + '<div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">' + (all3 || !c.ids.caregiver_id ? '' : ghlBtn(c))
      + (any ? '' : '<button type="button" class="ibtn" onclick="DRV.sendWhy(' + i + ',\'documents\')">Send them the link to add their photos</button>') + '</div>';
  }
  /* only when the tab is showing: a look is logged with your name, so opening a profile must not count as looking */
  async function fillLooks(c){
    if(!c.el.isConnected || c.el.offsetParent === null) return;
    const boxes = Array.from(c.el.querySelectorAll('.drv-look'));
    for(const b of boxes){
      const id = b.dataset.doc, ct = String(b.dataset.ct || '').toLowerCase();
      /* the file is read once through its five-minute logged link and shown from memory (a blob: address), so no storage
         address is ever written into the page; kept for this page visit */
      let u = LOOK[id] ? LOOK[id].blob : '';
      if(!u){
        const r = await call({ action:'open', doc_id:id, reason:'quick look on the Driving tab' });
        const link = r.ok && r.data && r.data.url || '';
        if(link){ try{ const f = await fetch(link); if(f.ok){ u = URL.createObjectURL(await f.blob()); LOOK[id] = { blob:u }; } }catch(_){} }
        if(!u){ if(b.isConnected) b.innerHTML = '<span style="color:#B91C1C;font-size:12.5px;padding:6px;text-align:center">Could not show it: ' + esc(r.ok ? 'the file did not load' : (r.error || 'no link')) + '</span>'; continue; }
      }
      if(!b.isConnected) return;
      const a = '<a href="' + esc(u) + '" target="_blank" rel="noopener" style="display:flex;width:100%;height:100%;align-items:center;justify-content:center">';
      if(ct === 'application/pdf') b.innerHTML = '<div style="width:100%;height:100%;position:relative"><iframe src="' + esc(u) + '#toolbar=0&view=FitH" title="document" style="width:100%;height:100%;border:0"></iframe><a href="' + esc(u) + '" target="_blank" rel="noopener" style="position:absolute;right:6px;bottom:6px;background:#fff;border:1px solid #ddd;border-radius:6px;padding:2px 8px;font-size:12px">Open full size</a></div>';
      else if(ct === 'image/heic') b.innerHTML = a + '<span class="ibtn">iPhone photo: tap to open it</span></a>';
      else b.innerHTML = a + '<img src="' + esc(u) + '" alt="document" style="max-width:100%;max-height:100%;object-fit:contain"></a>';
    }
  }
  async function confirmIt(i, btn){
    const c = cardAt(i); if(!c) return; const row = rowOf(c); if(!row) return;
    const how = val('drvHow' + i), note = val('drvNote' + i);
    if(!how){ c.msg = 'Please choose how you checked with them.'; c.msgOk = false; draw(c); return; }
    busy(btn, true); const r = await call({ action:'confirm', key:row.id, how, note }); busy(btn, false);
    await after(c, r, 'Recorded: they confirmed they do not drive clients.');
  }
  function sendWhy(i, why){ const c = cardAt(i); if(!c) return; c.form = 'send_link'; c.openDetail = true; c.msg = ''; draw(c); const s = document.getElementById('drvWhy' + i); if(s){ s.value = why; s.scrollIntoView({ behavior:'smooth', block:'center' }); } }

  /* ---- everyone: "make sure all active caregivers have that tab fully completed" -------------------------------- */
  async function auditOpen(){
    let m = document.getElementById('drvAuditModal');
    if(!m){ m = document.createElement('div'); m.id = 'drvAuditModal'; m.style.cssText = 'position:fixed;inset:0;background:rgba(13,54,95,.35);z-index:9999;display:flex;align-items:flex-start;justify-content:center;padding:4vh 12px;overflow:auto';
      m.onclick = e => { if(e.target === m) m.remove(); }; document.body.appendChild(m); }
    m.innerHTML = '<div style="background:#fff;border-radius:14px;max-width:860px;width:100%;padding:16px 18px;box-shadow:0 10px 40px rgba(0,0,0,.2)"><div class="field-note">Reading every active caregiver…</div></div>';
    const r = await call({ action:'audit' });
    const box = m.firstChild;
    if(!r.ok){ box.innerHTML = '<div style="color:#B91C1C">Could not read the list: ' + esc(r.error) + '</div><button class="ibtn" onclick="document.getElementById(\'drvAuditModal\').remove()">Close</button>'; return; }
    const k = r.data.counts || {}, rows = r.data.rows || [];
    const word = x => x.status === 'approved' ? (x.done ? '<b style="color:#15803D">Approved Driver</b>' : '<b style="color:#B91C1C">Not cleared</b>') : x.status === 'non_driver' ? '<b style="color:#B91C1C">NOT A DRIVER</b>'
      : x.status === 'pending' ? '<b style="color:#92400E">Waiting for the office</b>' : x.status === 'suspended' ? '<b style="color:#B91C1C">Suspended</b>' : '<b style="color:#6E6559">Not set up</b>';
    box.innerHTML = '<div style="display:flex;align-items:center;gap:8px"><div style="font-size:17px;font-weight:900;color:var(--navy,#0D365F);flex:1">Driving check: every active caregiver</div><button class="ibtn" onclick="document.getElementById(\'drvAuditModal\').remove()">Close</button></div>'
      + '<div class="field-note" style="margin-top:4px">' + (r.data.source === 'axiscare' ? 'Everyone Active in AxisCare right now, read from AxisCare as this list opened.' : esc(r.data.note || 'From the Hub copy of AxisCare.')) + '</div>'
      + '<div style="font-size:13.5px;margin:6px 0 10px"><b>' + (k.done || 0) + ' of ' + (k.active || 0) + '</b> complete. ' + (k.approved || 0) + ' Approved Driver, ' + (k.non_driver || 0) + ' Non-Driver, ' + (k.pending || 0) + ' waiting for the office, ' + (k.none || 0) + ' not set up.</div>'
      + '<table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr style="text-align:left;color:#6E6559;font-size:12px"><th style="padding:4px 6px">Caregiver</th><th style="padding:4px 6px">Driving</th><th style="padding:4px 6px">Still to do</th></tr></thead><tbody>'
      + rows.map(x => '<tr style="border-top:1px solid #EEE9DF;vertical-align:top"><td style="padding:6px">' + (x.axiscare_id && typeof openCaregiverProfile === 'function'
          ? '<a href="javascript:void(0)" onclick="document.getElementById(\'drvAuditModal\').remove();openCaregiverProfile(\'' + esc(x.axiscare_id) + '\',\'driving\')">' + esc(x.name) + '</a>' : esc(x.name)) + '</td>'
        + '<td style="padding:6px;white-space:nowrap">' + word(x) + '</td>'
        + '<td style="padding:6px">' + (x.done ? '<span style="color:#15803D">✓ complete</span>' : (x.left || []).map(esc).join('<br>')) + '</td></tr>').join('') + '</tbody></table>';
  }

  function draw(c){
    const el = c.el, r = c.data || {}, i = cardIdx(c);
    if(!r.ok){
      el.innerHTML = '<div style="color:#B91C1C;font-size:13.5px">Could not read the driver record: ' + esc(r.error) + '</div>'
        + '<button type="button" class="ibtn" style="margin-top:6px" onclick="DRV.reload(' + i + ')">Try again</button>';
      return;
    }
    const p = r.data || {}, row = p.row || null, docs = p.docs || [], ev = p.events || [], d = p.derived || {};
    let h = '';
    if(!row){
      /* Existing drivers today: nothing is assumed. Office-typed roster dates are shown as just that. */
      const g = p.roster_dates || c.roster || {};
      h += banner('none', null);
      h += '<div style="background:#FFF7ED;border:1px solid #FCD9A8;border-radius:10px;padding:8px 12px;margin:8px 0;font-size:13.5px"><b>To finish this tab:</b> ask them whether they will drive clients in their own car.'
        + '<ul style="margin:4px 0 0 18px;padding:0"><li><b>Yes:</b> press Set up driver compliance, then send them their secure link for license and insurance photos and the driver agreement.</li>'
        + '<li><b>No:</b> press Set up as Non-Driver, then send them their secure link to sign the Non-Driver Agreement.</li></ul>'
        + (c.ids.caregiver_id ? '<div style="margin-top:6px">Hired before the Hub? Their pre-hire license and insurance may be on their GoHighLevel contact. ' + ghlBtn(c) + '</div>' : '') + '</div>';
      if(g.dl_expires || g.auto_ins_expires) h += '<div class="field-note" style="margin:4px 0 8px">On the roster, typed by the office and not verified here: '
        + [g.dl_expires ? 'license expires ' + esc(day(g.dl_expires)) : '', g.auto_ins_expires ? 'insurance expires ' + esc(day(g.auto_ins_expires)) : ''].filter(Boolean).join(', ') + '.</div>';
      if(c.ids.caregiver_id){
        h += '<button type="button" class="ibtn ibtn-strong" style="margin:0 6px 6px 0" onclick="DRV.act(' + i + ',\'setup\',this)">Set up driver compliance</button>'
          + '<button type="button" class="ibtn" style="margin:0 6px 6px 0" onclick="DRV.form(' + i + ',\'setup_nd\')">Set up as Non-Driver</button>'
          + '<div class="field-note">Set up starts them at Pending Verification; nothing counts until the office verifies and approves.</div>';
        h += formHtml(c, {}, {});
      } else h += '<div class="field-note">Their record starts from their Step 1 answer, or from the Hub roster once they are on it.</div>';
      h += msgHtml(c);
      h += auditLink();
      el.innerHTML = h; return;
    }
    const st = row.status || 'none';
    h += banner(st, d);
    h += leftHtml(c, d);
    h += finishHtml(c, d);
    if(st === 'non_driver') h += nonDriverHtml(c, row, d, ev);
    else h += quickLook(c, docs);
    if(c.openDetail == null) c.openDetail = st !== 'non_driver';   /* a Non-Driver's record is the agreement above; a driver's checks and buttons stay in view */
    h += '<details' + (c.openDetail ? ' open' : '') + ' ontoggle="DRV.detail(' + i + ',this.open)" style="margin-top:12px"><summary style="cursor:pointer;font-size:13.5px;font-weight:800;color:var(--navy,#0D365F)">The full driver record, checks and buttons</summary><div style="margin-top:8px">';
    h += '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:4px">' + pill(st)
      + (row.status_reason ? '<span style="font-size:13px">' + esc(row.status_reason) + '</span>' : '')
      + (row.status_at ? '<span class="field-note">since ' + esc(central(row.status_at)) + '</span>' : '') + '</div>';
    if(st !== 'approved') h += '<div class="field-note" style="margin-bottom:6px">Not eligible for shifts that include transporting a client.' + (st === 'non_driver' ? ' They may work every non-driving assignment.' : '') + '</div>';
    /* the record */
    const agreeWord = row.agreement_form === 'non_driver' ? 'Non-Driver Agreement' : row.agreement_form === 'vehicle' ? 'Driver/Vehicle Insurance & Transportation Standards Agreement' : '';
    h += kv('Signed agreement', row.agreement_signed_at
      ? esc(agreeWord) + ' <span class="field-note">signed ' + esc(central(row.agreement_signed_at)) + (row.agreement_version ? ', version ' + esc(row.agreement_version) : '') + '</span> '
        + (row.agreement_pdf ? '<button type="button" class="ibtn" onclick="DRV.open(' + i + ',\'agreement\',this)">Open the signed agreement</button>' : '<span class="field-note">(no PDF on file)</span>')
      : '<span style="color:#B45309;font-weight:700">Not signed yet</span>');
    if(st !== 'non_driver' || row.license_expires || row.insurance_expires || docs.length){
      h += kv('Driver\'s license', docBtns(c, docs, ['license_front','license_back']));
      h += kv('License expires', row.license_expires ? esc(day(row.license_expires)) + ' · ' + leftWords(daysLeft(row.license_expires)) + (row.license_state ? ' <span class="field-note">(' + esc(row.license_state) + ')</span>' : '') + '<br>' + by(row.license_verified_at, row.license_verified_by) : '<span class="field-note">not given</span>');
      h += kv('Auto insurance', docBtns(c, docs, ['insurance']));
      h += kv('Insurance expires', row.insurance_expires ? esc(day(row.insurance_expires)) + ' · ' + leftWords(daysLeft(row.insurance_expires)) + '<br>' + by(row.insurance_verified_at, row.insurance_verified_by) : '<span class="field-note">not given</span>');
      h += kv('Insurer', row.insurer ? esc(row.insurer) : '<span class="field-note">not given</span>');
      h += kv('Coverage for transporting clients', by(row.coverage_verified_at, row.coverage_verified_by) + (row.coverage_note ? ' <span class="field-note">· ' + esc(row.coverage_note) + '</span>' : ''));
      h += kv('Driving record', (row.mvr_verified_at ? (row.mvr_result ? '<b>' + esc(mvrWord(row.mvr_result)) + '</b> · ' : '') + by(row.mvr_verified_at, row.mvr_verified_by) : '<span style="color:#B45309;font-weight:700">Not checked yet</span>')
        + (docs.some(x => x.kind === 'mvr' && !x.superseded_at) ? '<div style="margin-top:4px">' + docBtns(c, docs, ['mvr']) + '</div>' : ''));
      const other = docs.filter(x => x.kind === 'other' && !x.superseded_at);
      if(other.length) h += kv('Other documents', docBtns(c, docs, ['other']));
    }
    h += kv('Approved to drive', row.approved_at ? esc(central(row.approved_at)) + (row.approved_by ? ' by <b>' + esc(row.approved_by) + '</b>' : '') : '<span class="field-note">not approved</span>');
    /* missing and renewals, from the server's own reading */
    const miss = d.missing || [], ren = d.renewals || [];
    if(miss.length) h += '<div style="margin-top:8px;background:#FFF7ED;border:1px solid #FCD9A8;border-radius:8px;padding:6px 10px;font-size:13px"><b>Missing:</b> ' + miss.map(x => esc(typeof x === 'string' ? x : (x.what || x.label || ''))).join('; ') + '</div>';
    if(ren.length) h += '<div style="margin-top:6px;font-size:13px"><b>Upcoming renewals:</b> ' + ren.map(x => esc(x.label || x.what || '') + ' ' + esc(day(x.expires)) + ' (' + leftWords(x.days_left != null ? Number(x.days_left) : daysLeft(x.expires)) + ')').join('; ') + '</div>';
    /* actions */
    const b = (act, label, strong) => '<button type="button" class="ibtn' + (strong ? ' ibtn-strong' : '') + '" style="margin:0 6px 6px 0" onclick="DRV.form(' + i + ',\'' + act + '\')">' + label + '</button>';
    h += '<div style="margin-top:10px;padding-top:8px;border-top:1px solid #EEE9DF">'
      + b('verify:license', 'Verify license') + b('verify:insurance', 'Verify insurance') + b('verify:coverage', 'Verify coverage') + b('verify:mvr', 'Verify driving record')
      /* 2026-11-05 (Samantha): the dark button only once the server says they can be approved; until then it looks like the others */
      + (st !== 'approved' ? b('approve', 'Approve driver', d.can_approve !== false) : '')
      + (st !== 'suspended' && st !== 'non_driver' ? b('suspend', 'Suspend') : '')
      + (st !== 'non_driver' ? b('non_driver', 'Mark Non-Driver') : '')
      + b('send_link', 'Send the caregiver their secure link') + '</div>';
    if(st !== 'approved' && d.can_approve === false && (d.approve_blockers || []).length && c.form !== 'approve')
      h += '<div class="field-note" style="margin-top:2px">Before approval: ' + d.approve_blockers.map(esc).join('; ') + '.</div>';
    h += formHtml(c, row, d);
    h += '</div></details>';
    h += msgHtml(c);
    /* the full history, collapsed */
    h += '<details style="margin-top:10px"><summary style="cursor:pointer;font-size:13px;font-weight:700;color:var(--navy,#0D365F)">Full history (' + ev.length + ')</summary>'
      + (ev.length ? '<table style="width:100%;border-collapse:collapse;font-size:12.5px;margin-top:6px"><tbody>' + ev.slice().sort((a, z) => String(z.at).localeCompare(String(a.at))).map(x =>
          '<tr style="border-bottom:1px solid #F4F2ED"><td style="padding:3px 6px;white-space:nowrap;color:#6E6559;vertical-align:top">' + esc(central(x.at)) + '</td>'
          + '<td style="padding:3px 6px;vertical-align:top;font-weight:700">' + esc(EVENT_WORD[x.kind] || x.kind) + '</td>'
          + '<td style="padding:3px 6px;vertical-align:top">' + esc(eventDetail(x)) + '</td>'
          + '<td style="padding:3px 6px;vertical-align:top;color:#6E6559;white-space:nowrap">' + esc(x.by_name || '') + '</td></tr>').join('') + '</tbody></table>'
        : '<div class="field-note" style="margin-top:4px">Nothing yet.</div>') + '</details>';
    h += auditLink();
    el.innerHTML = h;
  }
  /* 2026-11-21 (her ask): copy the pre-hire license and insurance from their GoHighLevel contact; nothing is verified by it */
  const ghlBtn = (c) => '<button type="button" class="ibtn" onclick="DRV.ghl(' + cardIdx(c) + ',this)">Copy their license and insurance from GoHighLevel</button>';
  const KIND_WORD = { license_front:'license front', license_back:'license back', insurance:'insurance' };
  async function ghlPull(i, btn){
    const c = cardAt(i); if(!c || !c.ids.caregiver_id) return;
    busy(btn, true); const r = await call({ action:'ghl_pull', caregiver_id:c.ids.caregiver_id }); busy(btn, false);
    if(!r.ok){ c.msg = 'Not copied: ' + r.error; c.msgOk = false; c.blockers = null; draw(c); return; }
    const d = r.data || {}, ok = (d.copied || []).filter(x => x.ok).map(x => KIND_WORD[x.kind] || x.kind), no = (d.copied || []).filter(x => !x.ok);
    const words = d.state === 'not found in GoHighLevel' ? 'Their GoHighLevel contact was not found (looked up by phone, then email).'
      : d.state === 'no license or insurance in GoHighLevel' ? 'Their GoHighLevel contact has no license or insurance uploaded.'
      : d.state === 'already on file' ? 'Everything GoHighLevel has is already here.'
      : (ok.length ? 'Copied from GoHighLevel: ' + ok.join(', ') + '.' + (d.created ? ' They are now Pending Verification: verify the documents, then approve.' : ' Nothing is verified by copying.') : '')
        + (no.length ? ' Not copied: ' + no.map(x => (KIND_WORD[x.kind] || x.kind) + ' (' + x.why + ')').join(', ') + '.' : '');
    await after(c, { ok:true }, words, !ok.length && !/already/.test(d.state || ''));
  }
  const auditLink = () => '<div style="margin-top:12px;padding-top:8px;border-top:1px solid #EEE9DF"><button type="button" class="ibtn" onclick="DRV.audit()">Driving check: see every active caregiver</button></div>';
  function mvrWord(v){ return v === 'acceptable' ? 'Acceptable' : v === 'not_acceptable' ? 'Not acceptable' : String(v || ''); }
  function eventDetail(x){
    const d = x.detail || {};
    if(typeof d === 'string') return d;
    const parts = [];
    if(d.what) parts.push(VERIFY_WORD[d.what] || d.what);
    if(d.kind) parts.push(DOC_LABEL[d.kind] || d.kind);
    if(d.form) parts.push(d.form === 'non_driver' ? 'Non-Driver Agreement' : d.form === 'vehicle' ? 'Driver/Vehicle Agreement' : d.form);
    if(d.expires) parts.push('expires ' + day(d.expires));
    if(d.result) parts.push(mvrWord(d.result));
    if(d.reason) parts.push(d.reason);
    if(d.note) parts.push(d.note);
    if(d.link_sent) parts.push('secure link: ' + (d.link_sent === 'sent' ? 'sent' : d.link_sent === 'practice' ? 'practice, nothing sent' : 'not sent') + (d.why ? ' (' + d.why + ')' : ''));
    else if(d.why) parts.push(d.why);
    if(d.from) parts.push(d.from);
    if(d.axiscare_push){ const p = d.axiscare_push; parts.push('AxisCare: class ' + (PUSH_WORD[p.class && p.class.outcome] || (p.class && p.class.outcome) || '') + (p.note && p.note.outcome && p.note.outcome !== 'skipped' ? ', note ' + (PUSH_WORD[p.note.outcome] || p.note.outcome) : '') + (p.live ? '' : ' (switch off)') + (p.class && p.class.detail ? ' · ' + p.class.detail : '')); }
    if(d.axis_finish) parts.push('Finish in AxisCare: ' + ({ transport:'Transportation', insurance:'car insurance date', group:'Driver group' }[d.axis_finish] || d.axis_finish) + (d.done === false ? ' unticked' : ' done'));
    if(d.confirmed === 'non_driver') parts.push('Non-Driver checked with them' + (d.how ? ' ' + ({ phone:'by phone', text:'by text', in_person:'in person' }[d.how] || d.how) : ''));
    return parts.join(' · ');
  }
  function msgHtml(c){
    if(!c.msg && !(c.blockers && c.blockers.length)) return '';
    const col = c.msgOk ? '#15803D' : '#B91C1C', bg = c.msgOk ? '#F0F7F4' : '#FEF2F2';
    return '<div class="drv-msg" style="margin-top:8px;background:' + bg + ';color:' + col + ';border-radius:8px;padding:7px 10px;font-size:13px">' + esc(c.msg)
      + (c.blockers && c.blockers.length ? '<ul style="margin:4px 0 0 18px;padding:0">' + c.blockers.map(x => '<li>' + esc(typeof x === 'string' ? x : (x.what || x.label || JSON.stringify(x))) + '</li>').join('') + '</ul>' : '') + '</div>';
  }
  const inp = 'style="font:inherit;font-size:13px;padding:5px 8px;border:1px solid var(--border,#e4e1d8);border-radius:6px;width:100%;box-sizing:border-box"';
  function formHtml(c, row, d){
    if(!c.form) return '';
    const i = cardIdx(c), f = c.form;
    const box = (title, inner, go, goLabel) => '<div class="drv-form" style="margin-top:8px;background:#FAF9F6;border:1px solid var(--border,#e4e1d8);border-radius:10px;padding:10px 12px">'
      + '<div style="font-weight:800;color:var(--navy,#0D365F);font-size:13.5px;margin-bottom:6px">' + title + '</div>' + inner
      + '<div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="ibtn ibtn-strong" id="drvGo' + i + '" onclick="' + go + '">' + goLabel + '</button><button type="button" class="ibtn" onclick="DRV.form(' + i + ',\'\')">Cancel</button></div></div>';
    const lab = t => '<label style="display:block;font-size:12px;font-weight:700;color:#6E6559;margin:6px 0 2px">' + t + '</label>';
    if(f.indexOf('verify:') === 0){
      const what = f.slice(7);
      let inner = '';
      if(what === 'license') inner += lab('License expiration date (as printed on the card)') + '<input type="date" id="drvExp' + i + '" ' + inp + ' value="' + esc(row.license_expires || docExp(c, 'license_front') || '') + '">';
      if(what === 'insurance') inner += lab('Policy expiration date') + '<input type="date" id="drvExp' + i + '" ' + inp + ' value="' + esc(row.insurance_expires || docExp(c, 'insurance') || '') + '">'
        + lab('Insurance company') + '<input type="text" id="drvIns' + i + '" ' + inp + ' value="' + esc(row.insurer || '') + '">';
      if(what === 'mvr'){
        inner += lab('Result') + '<select id="drvRes' + i + '" ' + inp + '><option value="">Choose…</option><option value="acceptable">Acceptable</option><option value="not_acceptable">Not acceptable</option></select>';
        inner += lab('The driving record itself (optional): a PDF or photo, kept private') + '<input type="file" id="drvFile' + i + '" accept="image/*,application/pdf" style="font-size:13px">';
      }
      inner += lab(what === 'coverage' ? 'What you checked (the policy allows transporting clients during paid caregiving, limits)' : 'Note (optional)') + '<textarea id="drvNote' + i + '" rows="2" ' + inp + '></textarea>';
      return box('Verify ' + esc(VERIFY_WORD[what]), inner, 'DRV.verify(' + i + ',\'' + what + '\',this)', 'Record as verified');
    }
    if(f === 'approve'){
      const bl = d.approve_blockers || [];
      const inner = (d.can_approve === false && bl.length
        ? '<div style="color:#B91C1C;font-size:13px"><b>Not ready to approve.</b> The server lists:</div><ul style="margin:4px 0 0 18px;padding:0;font-size:13px">' + bl.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>'
        : d.may_approve === false ? '<div style="font-size:13px">Only a person on the Admin page\'s Approve drivers list (or an owner) may approve. The server will refuse this for you.</div>'
        : '<div style="font-size:13px">Approve <b>' + esc(row.name || 'this caregiver') + '</b> to drive clients? Only the people on the Approve drivers list may do this; the server checks.</div>');
      return box('Approve driver', inner, 'DRV.act(' + i + ',\'approve\',this)', 'Approve driver');
    }
    if(f === 'suspend') return box('Suspend driving', lab('Reason (required)') + '<textarea id="drvNote' + i + '" rows="2" ' + inp + ' placeholder="e.g. license suspended, insurance lapsed"></textarea>', 'DRV.act(' + i + ',\'suspend\',this)', 'Suspend');
    if(f === 'non_driver') return box('Mark Non-Driver', lab('Reason (required)') + '<textarea id="drvNote' + i + '" rows="2" ' + inp + ' placeholder="e.g. they told us they no longer drive"></textarea>', 'DRV.act(' + i + ',\'non_driver\',this)', 'Mark Non-Driver');
    if(f === 'send_link') return box('Send the caregiver their secure link',
      lab('Why') + '<select id="drvWhy' + i + '" ' + inp + '><option value="renewal">To upload a renewed license or insurance</option><option value="documents">To add their license photos and proof of insurance</option><option value="change">To change their driving status or sign the driver agreement</option></select>'
      + '<div class="field-note" style="margin-top:6px">One text and one email with their private link, inside sending hours, to their own number and email. Opt-outs are respected. While the sending switch is off, nothing is sent and the link is shown here for you to pass on.</div>',
      'DRV.act(' + i + ',\'send_link\',this)', 'Send the link');
    if(f === 'setup_nd') return box('Set up as Non-Driver', lab('Reason (required)') + '<textarea id="drvNote' + i + '" rows="2" ' + inp + ' placeholder="e.g. told us they do not drive"></textarea>', 'DRV.act(' + i + ',\'setup_nd\',this)', 'Set up as Non-Driver');
    return '';
  }
  /* the date a copied document carries (GoHighLevel's own field), offered in the verify form; the office checks it against the card */
  const docExp = (c, kind) => { const d = ((c.data && c.data.data && c.data.data.docs) || []).find(x => x.kind === kind && !x.superseded_at && x.expires); return d ? String(d.expires).slice(0, 10) : ''; };
  function cardAt(i){ const c = CARDS[i]; return c && c.el.isConnected ? c : null; }
  function setForm(i, f){ const c = cardAt(i); if(!c) return; c.form = f || null; c.msg = ''; c.blockers = null; if(f && f !== 'confirm' && f !== 'setup_nd') c.openDetail = true; draw(c); }
  const val = id => { const e = document.getElementById(id); return e ? String(e.value || '').trim() : ''; };
  async function after(c, r, okWords, bad){
    if(r.ok){ c.form = null; c.msg = okWords; c.msgOk = !bad; c.blockers = null; }
    else { c.msg = r.error; c.msgOk = false; const bl = r.data && r.data.blockers; c.blockers = Array.isArray(bl) ? bl : null; }
    drop(c.ids); await load(c, true);
    refreshGates(c.ids);
  }
  function busy(btn, on){ if(btn){ btn.disabled = on; if(on){ btn.dataset.t = btn.textContent; btn.textContent = 'Working…'; } else if(btn.dataset.t) btn.textContent = btn.dataset.t; } }
  const rowOf = (c) => (c.data && c.data.data && c.data.data.row) || null;
  /* every action after get names the record by its id (key = row.id); setup names the roster caregiver */
  async function act(i, action, btn){
    const c = cardAt(i); if(!c) return;
    const row = rowOf(c);
    let body;
    if(action === 'setup' || action === 'setup_nd'){
      body = { action:'setup', caregiver_id:c.ids.caregiver_id };
      if(action === 'setup_nd'){ const reason = val('drvNote' + i); if(!reason){ c.msg = 'Please give the reason.'; c.msgOk = false; draw(c); return; } body.as = 'non_driver'; body.reason = reason; }
    } else {
      if(!row){ c.msg = 'Driver compliance is not set up for them yet.'; c.msgOk = false; draw(c); return; }
      body = { action, key:row.id };
    }
    if(action === 'suspend' || action === 'non_driver'){
      const reason = val('drvNote' + i);
      if(!reason){ c.msg = 'Please give the reason.'; c.msgOk = false; draw(c); return; }
      body.reason = reason;
    }
    if(action === 'send_link'){
      body.why = val('drvWhy' + i) || 'renewal';
      if(!(await ccConfirm('Send ' + ((row && row.name) || 'the caregiver') + ' their secure driver link now, by text and email?'))) return;
    }
    busy(btn, true);
    const r = await call(body);
    busy(btn, false);
    if(action === 'send_link' && r.ok) return after(c, r, sendWords(r.data), r.data.state === 'failed');
    const ax = r.ok && r.data && r.data.axis, axw = ax && ax.class ? ' AxisCare: ' + (PUSH_WORD[ax.class.outcome] || ax.class.outcome) + (ax.class.detail && ax.class.outcome !== 'confirmed' && ax.class.outcome !== 'unchanged' ? ' (' + ax.class.detail + ')' : '') + '.' : '';
    const words0 = { setup:'Set up at Pending Verification. Nothing counts until the office verifies the documents and approves.', setup_nd:'Set up as Non-Driver.', approve:'Approved to drive clients.', suspend:'Driving suspended.', non_driver:'Marked Non-Driver.' }[action] || 'Done.';
    const words = words0 + axw;
    await after(c, r, words);
  }
  /* send_link answers { state: sent | practice | failed, texted, emailed, not_sent[], link (practice only) } */
  function sendWords(d){
    d = d || {};
    if(d.state === 'sent') return 'Sent' + (d.texted && d.emailed ? ' by text and email.' : d.texted ? ' by text.' : ' by email.') + ((d.not_sent || []).length ? ' Not sent: ' + d.not_sent.join('; ') + '.' : '');
    if(d.state === 'practice') return 'Practice: nothing was sent (' + (d.why || 'sending is off') + ').' + (d.link ? ' Their link, to pass on yourself: ' + d.link : '');
    return 'Not sent: ' + ((d.not_sent || []).join('; ') || 'no reason given') + '.';
  }
  const CT_BY_EXT = { jpg:'image/jpeg', jpeg:'image/jpeg', png:'image/png', heic:'image/heic', heif:'image/heic', webp:'image/webp', pdf:'application/pdf' };
  const ctOf = (file) => { const t = String(file.type || '').toLowerCase(); if(t === 'image/jpg') return 'image/jpeg'; if(t === 'image/heif') return 'image/heic'; return t || CT_BY_EXT[(String(file.name || '').split('.').pop() || '').toLowerCase()] || ''; };
  /* verify: an optional staff upload of the proof first (MVR), through the server's signed upload, then the stamp */
  async function verify(i, what, btn){
    const c = cardAt(i); if(!c) return;
    const row = rowOf(c); if(!row) return;
    const body = { action:'verify', key:row.id, what };
    const exp = val('drvExp' + i), note = val('drvNote' + i), res = val('drvRes' + i), ins = val('drvIns' + i);
    if((what === 'license' || what === 'insurance') && !exp){ c.msg = 'Please enter the expiration date you checked.'; c.msgOk = false; draw(c); return; }
    if(what === 'mvr' && !res){ c.msg = 'Please choose the driving record result.'; c.msgOk = false; draw(c); return; }
    if(exp) body.expires = exp; if(note) body.note = note; if(res) body.result = res; if(what === 'insurance' && ins) body.insurer = ins;
    const fileEl = document.getElementById('drvFile' + i), file = fileEl && fileEl.files && fileEl.files[0];
    busy(btn, true);
    if(file){
      const up = await uploadProof(row.id, 'mvr', file);
      if(!up.ok){ busy(btn, false); c.msg = up.error; c.msgOk = false; c.blockers = null; draw(c); return; }
    }
    const r = await call(body);
    busy(btn, false);
    await after(c, r, 'The ' + VERIFY_WORD[what] + ' is recorded as verified, with your name and the time.');
  }
  /* upload_url { key, kind, content_type } -> { path, token, url }; the file PUT to url; record { key, kind, path, content_type } */
  async function uploadProof(key, kind, file){
    if(file.size > 15 * 1024 * 1024) return { ok:false, error:'That file is over 15 MB. Please choose a smaller one.' };
    const ct = ctOf(file);
    const u = await call({ action:'upload_url', key, kind, content_type:ct });
    if(!u.ok) return { ok:false, error:u.error };
    if(!u.data.url || !u.data.path) return { ok:false, error:'The upload could not start: the server gave no upload address.' };
    try{
      const put = await fetch(u.data.url, { method:'PUT', headers:{ 'Content-Type':ct, 'x-upsert':'false' }, body:file });
      if(!put.ok) return { ok:false, error:'The upload did not finish (' + put.status + '). Please try again.' };
    }catch(e){ return { ok:false, error:'The upload did not finish. Check the connection and try again.' }; }
    const rec = await call({ action:'record', key, kind, path:u.data.path, content_type:ct });
    return rec.ok ? { ok:true } : { ok:false, error:rec.error };
  }
  /* documents open only through the server: open { doc_id } or { key, what: 'agreement' } -> { url } (logged with your name) */
  async function open(i, docId, btn){
    const c = cardAt(i); if(!c) return;
    const row = rowOf(c);
    const w = window.open('', '_blank');
    if(w) try{ w.document.write('<p style="font-family:sans-serif">Opening the document…</p>'); }catch(_){}
    busy(btn, true);
    const body = docId === 'agreement' ? { action:'open', key:row && row.id, what:'agreement' } : { action:'open', doc_id:docId };
    const r = await call(body);
    busy(btn, false);
    const url = r.ok && r.data && r.data.url;
    if(url){ if(w) w.location = url; else window.open(url, '_blank'); c.msg = ''; draw(c); return; }
    if(w) try{ w.close(); }catch(_){}
    c.msg = 'Not opened: ' + (r.error || 'the server gave no link.'); c.msgOk = false; c.blockers = null; draw(c);
  }

  /* ---- the Overview line --------------------------------------------------------------------------------------- */
  const GATES = [];
  async function gate(el, k){
    if(!el) return;
    for(let j = GATES.length - 1; j >= 0; j--) if(GATES[j].el === el || !GATES[j].el.isConnected) GATES.splice(j, 1);
    const ids = await resolve(k); if(!Object.keys(ids).length){ el.innerHTML = ''; return; }
    const g = { el, ids }; GATES.push(g);
    await gateDraw(g);
  }
  async function gateDraw(g){
    const r = await read(g.ids);
    if(!g.el.isConnected) return;
    if(!r.ok){ g.el.innerHTML = '<div class="field-note" style="margin-bottom:.4rem">Driver status could not be read: ' + esc(r.error) + '</div>'; return; }
    const row = r.data && r.data.row, st = row ? row.status : 'none';
    if(st === 'approved'){ g.el.innerHTML = ''; return; }
    const why = st === 'none' ? 'no driver compliance record yet' : st === 'non_driver' ? 'non-driving assignments only' : st === 'pending' ? 'documents waiting for the office to verify' : (row.status_reason || 'driving paused');
    g.el.innerHTML = '<div style="background:#FBF6EA;border:1px solid #ECD9AE;border-radius:9px;padding:.45rem .7rem;margin-bottom:.5rem;font-size:.8rem">'
      + '<b>Driving clients:</b> ' + pill(st) + ' <span>' + esc(why) + '.</span> <span class="field-note">Not eligible for transport shifts.</span>'
      + (typeof cgdSection === 'function' ? ' <a href="javascript:void(0)" onclick="cgdSection(\'driving\')">Open the Driving tab</a>' : '') + '</div>';
  }
  function refreshGates(ids){ const ks = keyStr(ids); GATES.forEach(g => { if(g.el.isConnected && keyStr(g.ids) === ks) gateDraw(g); }); }

  /* the hooks the person pages call */
  function mountCaregiver(c, g){
    const k = {}; if(g && g.id != null) k.caregiver_id = String(g.id); if(c && c.id != null) k.axiscare_id = String(c.id);
    const roster = g ? { dl_expires:g.dl_expires || null, auto_ins_expires:g.auto_ins_expires || null } : null;
    mount(document.getElementById('cgdDrv'), k, { roster });
    gate(document.getElementById('cgdDrvGate'), k);
  }
  function shown(){ Object.values(CARDS).forEach(c => { if(c.el.isConnected && c.el.querySelector('.drv-look span.field-note')) fillLooks(c); }); }
  window.DRV = { shown, finish:finishTick, ghl:ghlPull, mount, gate, mountCaregiver, open, act, verify, form:setForm, confirm:confirmIt, sendWhy, audit:auditOpen,
    detail:(i, on) => { const c = cardAt(i); if(c) c.openDetail = !!on; }, reload:(i) => { const c = cardAt(i); if(c){ drop(c.ids); load(c, true); } },
    _call:call, _status:STATUS, daysLeft };
})();
