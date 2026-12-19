/* =====================================================================================================================
   REFERRAL SOURCE SCORECARD (Samantha 2026-12-18, "Build it now": growth to 1,000 billed hours a week by June 2027).
   Behind ops_settings.referral_scorecard_live (off until she turns it on; an owner can preview it in their own browser).
   One card on Leads > Reports: per source, over the period picked at the top of Reports, how many leads, home visits
   booked, clients started, the weekly hours those clients bring, and (where spend is known) cost per lead and per start.
   - Nothing new is typed anywhere. The source is READ from what the Hub already holds:
       1. the partner picked on the lead (referral_org_id, or a typed name that matches a partner record). A Friends &
          Family record counts as word of mouth;
       2. a VA referral (the typed referrer names the VA, or the VA tracker has an authorization for a lead that did not
          come in through the website);
       3. the website form: the lead's web inquiry is matched to the website_events row sent at the same minute, which
          carries from= (google-ads..., fb, ig, google, direct) and the page;
       4. "How did they hear about us?" (heard_about);
       5. the typed "Referred by" words;
       6. the page named in the web form's own words;
       7. otherwise Unknown, shown with its size, never hidden.
   - Ad spend is a small owner-edited list in ops_settings.ad_spend: [{ month:'2026-12', channel:'google_ads'|'facebook'|
     'other', dollars:293 }]. A month is spread over its days, so a 30-day period gets its share.
   - Facebook and Instagram links carry the same marks for ads and for posts, so that row is "ads and posts".
   Pure parts are tested by tests/referral-scorecard-test.js; the card by tests/browser/referral_scorecard_look.py.
   ===================================================================================================================== */
(function (root) {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const T = s => String(s == null ? '' : s).trim();

  /* ── the switch (owners may preview it in their own browser) ── */
  const PREVIEW_KEY = 'cc_ref_scorecard_preview';
  function liveOn(settings) { return !!(settings && settings.referral_scorecard_live === true); }
  function previewOn() { try { return !!root.localStorage && root.localStorage.getItem(PREVIEW_KEY) === '1'; } catch (e) { return false; } }
  function setPreview(on) { try { if (on) root.localStorage.setItem(PREVIEW_KEY, '1'); else root.localStorage.removeItem(PREVIEW_KEY); } catch (e) {} }
  function showing(settings, isOwner) { return liveOn(settings) || (!!isOwner && previewOn()); }

  /* ── the groups, in the order the card lists them ── */
  const GROUPS = [
    ['partner', 'Referral partners'],
    ['word', 'Word of mouth'],
    ['va', 'VA'],
    ['google_ads', 'Google Ads'],
    ['facebook', 'Facebook / Instagram (ads and posts)'],
    ['web', 'Website, by page'],
    ['other', 'Other (flyer, event, YouTube, something else)'],
    ['unknown', 'Unknown'],
  ];
  const GROUP_NAME = Object.fromEntries(GROUPS);
  const SPEND_CHANNELS = [['google_ads', 'Google Ads'], ['facebook', 'Facebook / Instagram ads'], ['other', 'Other paid (print, events, listings)']];
  const SPEND_NAME = Object.fromEntries(SPEND_CHANNELS);
  const SUBTYPE = { hospital: 'Hospital', snf_rehab: 'Rehab / skilled nursing', case_manager: 'Case manager', community: 'Community', apfm: 'A Place for Mom', other: 'Other professional' };

  /* ── website: from= and the page ── */
  function fromChannel(from) {
    const f = T(from).toLowerCase();
    if (!f) return { group: 'web', via: 'not known' };
    if (/^google-ads/.test(f) || /^(gads|adwords)/.test(f)) return { group: 'google_ads', via: 'Google Ads' };
    if (/^(fb|facebook|ig|instagram|an|meta)$/.test(f) || /(^|-)(fb|ig|facebook|instagram|meta)(-|$)/.test(f)) return { group: 'facebook', via: 'Facebook / Instagram' };
    if (/^(yt|youtube)(-|$)/.test(f) || /-yt$/.test(f)) return { group: 'other', via: 'YouTube' };
    if (f === 'google' || f === 'other_search' || f === 'bing') return { group: 'web', via: 'Google or another search' };
    if (/chatgpt|perplexity|claude|gemini|copilot/.test(f)) return { group: 'web', via: 'an AI search (' + f.replace(/com$/, '') + ')' };
    if (f === 'direct') return { group: 'web', via: 'typed the address or a bookmark' };
    if (f === 'other_site') return { group: 'web', via: 'a link on another site' };
    return { group: 'web', via: f };
  }
  const PAGES = { '/': 'Home page', '/contact': 'Contact page', '/veterans': 'Veterans page', '/pricing': 'Pricing page', '/free-assessment': 'Free assessment page',
    '/early-support-visits': 'Early Support Visits page', '/family-academy': 'Family Academy', '/referral-partners.html': 'Referral partners page' };
  function pageName(path) {
    let p = T(path).split('?')[0].replace(/\/index\.html$/, '/'); if (!p) return '';
    if (p.length > 1) p = p.replace(/\/$/, '');
    if (PAGES[p]) return PAGES[p];
    if (/^\/hartwell/.test(p)) return 'Hartwell (live-in) page';
    const last = p.split('/').filter(Boolean).pop() || p;
    const w = last.replace(/\.html?$/, '').replace(/[-_]+/g, ' ');
    return w.charAt(0).toUpperCase() + w.slice(1) + ' page';
  }
  /* the web form's own words: "Asked for a call from the Pricing page", "From the Veterans page", "Asked from the Free Assessment page" */
  function pageFromWords(s) {
    const m = /from the (website )?(.{2,40}?) page/i.exec(T(s)); if (!m) return '';
    const n = m[2].trim(); if (/^home$/i.test(n)) return 'Home page';
    return n.charAt(0).toUpperCase() + n.slice(1) + ' page';
  }
  function webInquiry(l) { return ((l && l.contact_events) || []).find(e => e && e.channel === 'web' && e.outcome === 'inquiry') || null; }

  /* Match each web lead to the website_events "lead_submitted" row sent at the same time (within 5 minutes, nearest, each
     row used once). Returns { leadId: { from, path } }. */
  function matchWeb(leads, events, windowMin) {
    const win = (windowMin || 5) * 60000, used = new Set(), out = {};
    const evs = (events || []).filter(e => e && e.created_at).map((e, i) => ({ i, t: Date.parse(e.created_at), from: (e.props && e.props.from) || '', path: e.path || '' }));
    const ws = (leads || []).map(l => ({ l, w: webInquiry(l) })).filter(x => x.w && x.w.at).map(x => ({ id: x.l.id, t: Date.parse(x.w.at) })).sort((a, b) => a.t - b.t);
    ws.forEach(w => {
      let best = null;
      evs.forEach(e => { if (used.has(e.i)) return; const d = Math.abs(e.t - w.t); if (d <= win && (!best || d < best.d)) best = { e, d }; });
      if (best) { used.add(best.e.i); out[w.id] = { from: best.e.from, path: best.e.path }; }
    });
    return out;
  }

  /* ── which partner record a lead names ── */
  const norm = x => T(x).toLowerCase().replace(/[^a-z0-9]/g, '');
  function orgOf(l, orgs) {
    orgs = orgs || [];
    let o = l.referral_org_id ? orgs.find(x => x && x.id === l.referral_org_id) : null;
    if (!o) { const t = norm(l.referral_source_name); if (t.length >= 4) o = orgs.find(x => { const n = norm(x && x.name); return n.length >= 4 && (t.includes(n) || n.includes(t)); }); }
    return o || null;
  }

  const VA_RX = /\b(va|v\.a\.)\b|veterans affairs|\bvamc\b|community care network|\btriwest\b|\boptum serve\b/i;

  /* What a person told us: "How did they hear about us?" and the typed "Referred by" words. null when neither says anything. */
  function toldUs(l, web) {
    const name = T(l.referral_source_name), src = T(l.source), ha = T(l.heard_about), sub = T(l.referral_subtype);
    if (ha === 'friend') return { group: 'word', detail: name || 'Friend or family (not named)' };
    if (ha === 'professional') return { group: 'partner', detail: name || 'Professional (not named)', category: SUBTYPE[sub] || 'Not on the partner list' };
    if (ha === 'facebook') return { group: 'facebook', detail: 'Said Facebook', via: 'what they told us' };
    if (ha === 'google') return { group: 'web', detail: web ? (pageFromWords(web.ref) || 'Website form') : 'Google search, then called', via: 'Google search' };
    if (ha === 'youtube') return { group: 'other', detail: 'YouTube' };
    if (ha === 'print') return { group: 'other', detail: 'Flyer, sign or event' };
    if (name) {
      if (/facebook|\bfb\b|instagram/i.test(name)) return { group: 'facebook', detail: 'Said Facebook', via: 'what they told us' };
      if (/google|online|internet|search|website/i.test(name)) return { group: 'web', detail: 'Found us online', via: 'what they told us' };
      if (/friend|neighbo|family|church|former client|word of mouth|relative/i.test(name)) return { group: 'word', detail: name };
      if (src === 'Referral' || sub || ha === 'professional') return { group: 'partner', detail: name, category: SUBTYPE[sub] || 'Not on the partner list' };
      return { group: 'other', detail: name };
    }
    if (ha === 'other') return { group: 'other', detail: 'Something else' };
    if (sub) return { group: 'partner', detail: 'Professional (not named)', category: SUBTYPE[sub] || 'Other professional' };
    return null;
  }

  /* One lead -> { group, detail, category, via }. */
  function classify(l, ctx) {
    ctx = ctx || {};
    const name = T(l.referral_source_name), src = T(l.source), web = webInquiry(l);
    const o = orgOf(l, ctx.orgs);
    if (o) {
      if (/friends?\s*&?\s*(and\s*)?family/i.test(T(o.type))) return { group: 'word', detail: o.name, category: 'Friends & family' };
      return { group: 'partner', detail: o.name, category: T(o.type) || 'Partner' };
    }
    if (VA_RX.test(name) || /^va$/i.test(src) || (ctx.vaIds && ctx.vaIds.has(l.id) && !web)) return { group: 'va', detail: 'VA Community Care', category: 'VA' };
    /* what a person told us beats a website visit that does not say where it came from; a Google Ads or Facebook /
       Instagram click still wins, since that is the money question */
    const told = toldUs(l, web);
    const m = ctx.web && ctx.web[l.id];
    if (m) {
      const ch = fromChannel(m.from), page = pageName(m.path) || pageFromWords(web && web.ref) || 'Website form';
      if (ch.group === 'google_ads' || ch.group === 'facebook') return { group: ch.group, detail: page, via: ch.via };
      if (told && told.group !== 'web') return told;
      if (ch.group === 'other') return { group: 'other', detail: ch.via, via: page };
      return { group: 'web', detail: page, via: ch.via };
    }
    if (told && !(web && told.group === 'web')) return told;
    if (web || src === 'Website') return { group: 'web', detail: pageFromWords(web && web.ref) || pageFromWords(l.interest_notes) || 'Website form', via: told ? told.via : 'not known' };
    const door = src === 'Phone' || src === 'Inbound Call' ? 'Called us, never asked' : src === 'Referral' ? 'Referral, nobody named' : src ? src + ', nothing more recorded' : 'Nothing recorded';
    return { group: 'unknown', detail: door };
  }

  /* ── what happened to them ── */
  function booked(l) {
    return !!(l.assessment_at || ['Assessment Scheduled', 'Converted'].includes(l.status) || l.soc || T(l.axiscare_client_id));
  }
  function started(l) { return l.status === 'Converted' || !!T(l.axiscare_client_id); }
  function askedHours(l) { const n = Number(String(l.number_of_hours || '').replace(/[^0-9.]/g, '')); return n > 0 && n < 169 ? n : 0; }

  /* ── spend: a month's dollars spread over its days ── */
  const DAY = 86400000;
  function spendFor(list, channel, fromIso, toIso) {
    const a = Date.parse(fromIso), b = Date.parse(toIso); let sum = 0, any = false;
    (list || []).forEach(r => {
      if (!r || r.channel !== channel || !/^\d{4}-\d{2}$/.test(T(r.month))) return;
      const d = Number(r.dollars); if (!(d >= 0)) return;
      const y = +r.month.slice(0, 4), mo = +r.month.slice(5, 7) - 1;
      const ms = Date.UTC(y, mo, 1), me = Date.UTC(y, mo + 1, 1);
      const ov = Math.max(0, Math.min(me, b) - Math.max(ms, a));
      if (ov > 0) { sum += d * ov / (me - ms); any = true; }
    });
    return any ? Math.round(sum * 100) / 100 : null;
  }

  /* ── the scorecard ──
     leads: already the period's leads (spam left out). ctx: { orgs, web, vaIds, hoursOf(l) -> { h, how:'schedule'|'plan'|'asked' } }.
     period: { from, to } ISO. spend: ops_settings.ad_spend. */
  function build(leads, ctx, period, spend) {
    ctx = ctx || {}; const isBooked = ctx.booked || booked, isStarted = ctx.started || started;
    const hoursOf = ctx.hoursOf || (l => { const h = askedHours(l); return h ? { h, how: 'asked' } : null; });
    const g = {};
    GROUPS.forEach(([k, label]) => { g[k] = { key: k, label, n: 0, booked: 0, started: 0, hours: 0, asked: false, kids: {} }; });
    (leads || []).forEach(l => {
      const c = classify(l, ctx), row = g[c.group];
      const kidKey = c.detail + '|' + (c.category || '');
      const kid = row.kids[kidKey] = row.kids[kidKey] || { detail: c.detail, category: c.category || '', vias: {}, n: 0, booked: 0, started: 0, hours: 0, asked: false };
      if (c.via) kid.vias[c.via] = (kid.vias[c.via] || 0) + 1;
      [row, kid].forEach(r => {
        r.n++; if (isBooked(l)) r.booked++;
        if (isStarted(l)) { r.started++; const h = hoursOf(l); if (h && h.h) { r.hours += h.h; if (h.how !== 'schedule') r.asked = true; } }
      });
    });
    const rows = GROUPS.map(([k]) => g[k]).map(r => {
      const kids = Object.values(r.kids).sort((a, b) => b.started - a.started || b.hours - a.hours || b.n - a.n || a.detail.localeCompare(b.detail));
      const sp = period && SPEND_NAME[r.key] ? spendFor(spend, r.key, period.from, period.to) : null;
      return Object.assign(r, { kids, hours: Math.round(r.hours * 10) / 10, spend: sp,
        cpl: sp != null && r.n ? Math.round(sp / r.n) : null, cps: sp != null && r.started ? Math.round(sp / r.started) : null });
    });
    const total = rows.reduce((t, r) => { t.n += r.n; t.booked += r.booked; t.started += r.started; t.hours += r.hours; if (r.spend) t.spend += r.spend; return t; }, { n: 0, booked: 0, started: 0, hours: 0, spend: 0 });
    total.hours = Math.round(total.hours * 10) / 10;
    const unk = rows.find(r => r.key === 'unknown');
    const known = total.n - unk.n;
    return { rows: rows.filter(r => r.n || r.spend), total, known, unknown: unk.n, knownPct: total.n ? Math.round(known / total.n * 100) : null, rank: rank(rows) };
  }

  /* Best: sources that started clients, most weekly hours first (up to 2). Weakest: known sources with money spent or at
     least 3 leads that started nobody, most money first, then most leads (up to 2). Unknown is never ranked. */
  function rank(rows) {
    const live = (rows || []).filter(r => r.key !== 'unknown' && (r.n || r.spend));
    const top = live.filter(r => r.started > 0).sort((a, b) => b.hours - a.hours || b.started - a.started || (b.booked / (b.n || 1)) - (a.booked / (a.n || 1))).slice(0, 2).map(r => r.key);
    const bottom = live.filter(r => !top.includes(r.key) && r.started === 0 && ((r.spend || 0) > 0 || r.n >= 3))
      .sort((a, b) => (b.spend || 0) - (a.spend || 0) || b.n - a.n).slice(0, 2).map(r => r.key);
    return { top, bottom };
  }

  /* ── drawing ── */
  const money = v => v == null ? '<span class="field-note">not entered</span>' : '$' + Math.round(v).toLocaleString('en-US');
  const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '';
  function hoursCell(r) {
    if (!r.started) return '<span class="field-note">0</span>';
    if (!r.hours) return '<span class="field-note">not known</span>';
    return '<b>' + r.hours + '</b>' + (r.asked ? '<span title="At least one client has no AxisCare schedule yet, so the hours they asked for are used">*</span>' : '');
  }
  function why(r) {
    if (r.key === 'unknown') return '';
    const bits = [r.started + ' client' + (r.started === 1 ? '' : 's') + ' started'];
    if (r.hours) bits.push(r.hours + ' hours a week');
    if (r.spend) bits.push('$' + Math.round(r.spend).toLocaleString('en-US') + ' spent');
    else bits.push(r.n + ' lead' + (r.n === 1 ? '' : 's'));
    return bits.join(', ');
  }
  function render(model, opts) {
    opts = opts || {}; const open = opts.open || {};
    if (!model || !model.total.n && !model.rows.length) return '<div class="field-note">No leads in this period.</div>';
    const top = model.rank.top, bottom = model.rank.bottom;
    const byKey = Object.fromEntries(model.rows.map(r => [r.key, r]));
    const kp = model.knownPct;
    let h = '<div class="rsc">';
    /* the headline: how much we know */
    h += '<div class="rsc-known"><div class="rsc-known-words"><b>We know where ' + model.known + ' of ' + model.total.n + ' leads came from (' + (kp == null ? 0 : kp) + '%).</b> '
      + (model.unknown ? '<span class="rsc-unk">' + model.unknown + ' unknown.</span> Asking "How did you hear about us?" on the first call, and picking the partner on the lead, closes this gap.' : 'Every lead in this period has a source.')
      + '</div><div class="rsc-bar" role="img" aria-label="' + (kp || 0) + '% known"><span style="width:' + (kp || 0) + '%"></span></div></div>';
    /* best and weakest at a glance */
    const chip = (k, cls, word) => byKey[k] ? '<div class="rsc-chip ' + cls + '"><span class="rsc-chip-w">' + word + '</span> <b>' + esc(byKey[k].label) + '</b> <span>' + esc(why(byKey[k])) + '</span></div>' : '';
    if (top.length || bottom.length) h += '<div class="rsc-chips">' + top.map(k => chip(k, 'rsc-best', 'Best')).join('') + bottom.map(k => chip(k, 'rsc-weak', 'Weakest')).join('') + '</div>';
    /* the table */
    const th = ['Source', 'Leads', 'Home visits booked', 'Clients started', 'Weekly hours', 'Spend', 'Cost per lead', 'Cost per start'];
    h += '<div style="overflow-x:auto;"><table class="rsc-t"><thead><tr>' + th.map(x => '<th>' + x + '</th>').join('') + '</tr></thead><tbody>';
    model.rows.forEach(r => {
      const cls = top.includes(r.key) ? 'rsc-best' : bottom.includes(r.key) ? 'rsc-weak' : r.key === 'unknown' ? 'rsc-unknown' : '';
      const isOpen = !!open[r.key], hasKids = r.kids.length > 0, paid = !!SPEND_NAME[r.key];
      h += '<tr class="rsc-g ' + cls + '" data-g="' + r.key + '"><td>' + (hasKids ? '<button class="linklike rsc-tog" aria-expanded="' + isOpen + '" onclick="RefScore.toggle(\'' + r.key + '\')">' + (isOpen ? '▾' : '▸') + '</button> ' : '')
        + '<b>' + esc(r.label) + '</b>' + (top.includes(r.key) ? ' <span class="rsc-tag rsc-tag-best">Best</span>' : bottom.includes(r.key) ? ' <span class="rsc-tag rsc-tag-weak">Weakest</span>' : '') + '</td>'
        + '<td><b>' + r.n + '</b>' + (model.total.n ? ' <span class="field-note">' + pct(r.n, model.total.n) + '</span>' : '') + '</td>'
        + '<td><b>' + r.booked + '</b>' + (r.n ? ' <span class="field-note">' + pct(r.booked, r.n) + '</span>' : '') + '</td>'
        + '<td><b>' + r.started + '</b>' + (r.booked ? ' <span class="field-note">' + pct(r.started, r.booked) + ' of visits</span>' : '') + '</td>'
        + '<td>' + hoursCell(r) + '</td>'
        + '<td>' + (paid ? money(r.spend) : '') + '</td>'
        + '<td>' + (paid && r.spend != null ? (r.n ? money(r.cpl) : '<span class="rsc-no">no leads</span>') : '') + '</td>'
        + '<td>' + (paid && r.spend != null ? (r.started ? money(r.cps) : '<span class="rsc-no">no starts</span>') : '') + '</td></tr>';
      if (isOpen) r.kids.forEach(k => {
        /* how they reached the page: only worth saying for the website and Other (ads rows already say it) */
        const vias = ['web', 'other'].includes(r.key) ? Object.keys(k.vias) : [];
        const vw = x => x === 'not known' ? 'how they found the site is not known' : (r.key === 'web' ? 'via ' : 'on the ') + x;
        const v = vias.length ? ' <span class="field-note">· ' + esc(vias.map(x => vw(x) + (vias.length > 1 ? ' (' + k.vias[x] + ')' : '')).join(', ')) + '</span>' : '';
        h += '<tr class="rsc-kid" data-kid="' + r.key + '"><td>' + esc(k.detail) + (k.category && r.key === 'partner' ? ' <span class="rsc-cat">' + esc(k.category) + '</span>' : '') + v + '</td>'
          + '<td>' + k.n + '</td><td>' + k.booked + '</td><td>' + k.started + '</td><td>' + hoursCell(k) + '</td><td></td><td></td><td></td></tr>';
      });
    });
    const t = model.total;
    h += '<tr class="rsc-total"><td><b>All sources</b></td><td><b>' + t.n + '</b></td><td><b>' + t.booked + '</b> <span class="field-note">' + pct(t.booked, t.n) + '</span></td><td><b>' + t.started + '</b></td><td><b>' + (t.hours || 0) + '</b></td><td>' + (t.spend ? money(t.spend) : '') + '</td><td></td><td></td></tr>';
    h += '</tbody></table></div>';
    h += '<div class="field-note" style="margin-top:8px;">Families who first got in touch in this period, and what has happened to them since. <b>Home visits booked</b>: ever booked or done. <b>Clients started</b>: became a client. '
      + '<b>Weekly hours</b>: their regular AxisCare schedule today' + (model.rows.some(r => r.asked) ? ' (* where there is no schedule yet, the hours they asked for)' : '') + '. '
      + 'Website leads are matched to the website visit that sent the form, so Google Ads and Facebook show the page they landed on. Facebook and Instagram links look the same for ads and posts. '
      + 'Spend comes from the list in Settings &gt; Growth sources, spread over each month\'s days. Spam never counts. Click a source to see each partner, page or name.</div>';
    return h + '</div>';
  }

  const CSS = '.rsc-known{display:flex;gap:14px;align-items:center;flex-wrap:wrap;background:var(--bg,#f7f5f0);border-radius:10px;padding:10px 12px;margin-bottom:10px;}'
    + '.rsc-known-words{flex:1 1 360px;font-size:13.5px;}.rsc-unk{color:#B45309;font-weight:700;}'
    + '.rsc-bar{flex:0 0 180px;height:10px;border-radius:999px;background:#F3D9B1;overflow:hidden;}.rsc-bar span{display:block;height:100%;background:#2F6FB0;}'
    + '.rsc-chips{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;}.rsc-chip{border-radius:10px;padding:7px 11px;font-size:13px;}'
    + '.rsc-chip.rsc-best{background:#E7F4EC;border:1px solid #A9D8B8;color:#14532D;}.rsc-chip.rsc-weak{background:#FDECEA;border:1px solid #F5C2BC;color:#8A1F17;}'
    + '.rsc-chip-w{font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.05em;}'
    + '.rsc-t{width:100%;border-collapse:collapse;font-size:13.5px;min-width:820px;}.rsc-t th{text-align:left;padding:7px 10px;font-size:11px;color:var(--text-muted);text-transform:uppercase;letter-spacing:.05em;background:var(--bg,#f7f5f0);}'
    + '.rsc-t td{padding:7px 10px;border-top:1px solid var(--border,#e6e1d6);font-variant-numeric:tabular-nums;}'
    + '.rsc-g.rsc-best td:first-child{box-shadow:inset 4px 0 0 #1E8449;}.rsc-g.rsc-weak td:first-child{box-shadow:inset 4px 0 0 #C0392B;}.rsc-g.rsc-unknown td:first-child{box-shadow:inset 4px 0 0 #D69E2E;}'
    + '.rsc-g.rsc-best{background:#F3FAF5;}.rsc-g.rsc-weak{background:#FEF6F5;}.rsc-g.rsc-unknown{background:#FFFAF0;}'
    + '.rsc-kid td{font-size:12.5px;color:var(--text,#333);padding-left:10px;}.rsc-kid td:first-child{padding-left:34px;}'
    + '.rsc-tag{font-size:10.5px;font-weight:800;border-radius:999px;padding:1px 8px;text-transform:uppercase;letter-spacing:.04em;}.rsc-tag-best{background:#1E8449;color:#fff;}.rsc-tag-weak{background:#C0392B;color:#fff;}'
    + '.rsc-cat{font-size:11px;background:#E4EDF6;color:#2F6FB0;border-radius:999px;padding:1px 7px;}.rsc-no{color:#C0392B;font-weight:700;font-size:12.5px;}'
    + '.rsc-total td{background:var(--bg,#f7f5f0);}.rsc-tog{font-size:13px;padding:0 2px;}'
    + '.rsc-spend-row{display:flex;gap:8px;align-items:center;margin:4px 0;flex-wrap:wrap;}.rsc-spend-row input,.rsc-spend-row select{width:auto;margin:0;}';

  /* ── the page glue (the Hub's own globals; nothing here runs in the node tests) ── */
  /* the page's own globals (DATA, sb and CONFIG are script constants, not on window) */
  const G = n => { try { return Function('return typeof ' + n + ' !== "undefined" ? ' + n + ' : undefined')(); } catch (e) { return undefined; } };
  const S = { open: {}, web: {}, webAt: 0, webFor: '', hours: {}, hoursBusy: false, model: null };
  function css() { if (root.document && !root.document.getElementById('rscCss')) { const st = root.document.createElement('style'); st.id = 'rscCss'; st.textContent = CSS; root.document.head.appendChild(st); } }
  function on() { const D = G('DATA') || {}; return showing(D.ops_settings || {}, typeof G('ccIsOwner') === 'function' && G('ccIsOwner')()); }

  async function loadWeb(fromIso) {
    const key = fromIso.slice(0, 10);
    if (S.webFor === key && Date.now() - S.webAt < 300000) return;
    S.webFor = key; S.webAt = Date.now();
    try {
      const since = new Date(Date.parse(fromIso) - DAY).toISOString(), rows = [];
      for (let off = 0; off < 5000; off += 1000) {
        const r = await G('sb').from('website_events').select('created_at,path,props').eq('event', 'lead_submitted').gte('created_at', since).order('created_at', { ascending: true }).range(off, off + 999);
        const d = (r && r.data) || []; rows.push(...d); if (d.length < 1000) break;
      }
      S.events = rows;
    } catch (e) { S.events = S.events || []; }
  }
  function planHours(l) {
    const D = G('DATA') || {}; const as = (D.care_assessments || []).filter(a => a && a.lead_id === l.id).map(a => a.id);
    const p = (D.care_plans || []).find(p => p && as.includes(p.assessment_id) && Number(p.recommended_hours_per_week) > 0);
    return p ? Number(p.recommended_hours_per_week) : 0;
  }
  function hoursOf(l) {
    const ax = T(l.axiscare_client_id), hit = ax && S.hours[ax];
    if (hit && hit.h) return { h: hit.h, how: 'schedule' };
    const p = planHours(l); if (p) return { h: p, how: 'plan' };
    const a = askedHours(l); return a ? { h: a, how: 'asked' } : null;
  }
  /* the AxisCare regular schedule, through the same client-glance read the client card uses (5 minutes cached) */
  async function loadHours(leads) {
    if (S.hoursBusy) return;
    const need = leads.filter(l => started(l) && /^\d{1,9}$/.test(T(l.axiscare_client_id)) && !S.hours[T(l.axiscare_client_id)]).map(l => T(l.axiscare_client_id));
    if (!need.length) return;
    S.hoursBusy = true;
    try {
      const sess = await G('sb').auth.getSession(), tok = sess && sess.data && sess.data.session && sess.data.session.access_token;
      if (tok) for (const ax of [...new Set(need)].slice(0, 40)) {
        try {
          const r = await fetch(G('CONFIG').supabase_url + '/functions/v1/client-glance', { method: 'POST',
            headers: { Authorization: 'Bearer ' + tok, apikey: G('CONFIG').supabase_anon_key, 'Content-Type': 'application/json' }, body: JSON.stringify({ axiscare_client_id: ax }) });
          const d = await r.json().catch(() => null);
          S.hours[ax] = { h: d && d.schedule && Number(d.schedule.weekly_hours) || 0 };
        } catch (e) { S.hours[ax] = { h: 0 }; }
      }
    } finally { S.hoursBusy = false; }
    draw();
  }
  function periodLeads() {
    const sel = root.document.getElementById('reportRange'); const days = parseInt(sel ? sel.value : '90', 10) || 90;
    const to = new Date().toISOString(), from = new Date(Date.now() - days * DAY).toISOString();
    const all = typeof G('leadsCounted') === 'function' ? G('leadsCounted')() : ((G('DATA') || {}).leads || []);
    const first = all.map(l => l.created_at).filter(Boolean).sort()[0] || from;
    return { leads: all.filter(l => (l.created_at || '') >= from), period: { from: days > 3650 ? first : from, to } };
  }
  function draw() {
    const box = root.document && root.document.getElementById('repScorecard'), card = root.document && root.document.getElementById('repScorecardCard');
    if (!box || !card) return;
    if (!on()) { card.style.display = 'none'; return; }
    card.style.display = ''; css();
    const D = G('DATA') || {}, P = periodLeads();
    const vaIds = new Set(((D.leads) || []).filter(l => Array.isArray(l.va_auths) && l.va_auths.length).map(l => l.id));
    const ctx = { orgs: D.referral_orgs || [], web: matchWeb(P.leads, S.events || []), vaIds, hoursOf,
      booked: typeof G('repBooked') === 'function' ? (l => G('repBooked')(l)) : booked };
    S.model = build(P.leads, ctx, P.period, (D.ops_settings || {}).ad_spend || []);
    box.innerHTML = render(S.model, { open: S.open })
      + (!liveOn(D.ops_settings || {}) ? '<div class="field-note" style="margin-top:6px;color:#B7791F;">Preview: only you see this card until the scorecard is turned on in Settings &gt; Growth sources.</div>' : '');
  }
  async function refresh() {
    if (!root.document || !root.document.getElementById('repScorecard')) return;
    if (!on()) { draw(); return; }
    const P = periodLeads();
    draw();
    await loadWeb(P.period.from); draw();
    loadHours(P.leads);
  }
  function toggle(k) { S.open[k] = !S.open[k]; draw(); }

  /* ── Settings > Growth sources: the switch and the ad spend list (owners only) ── */
  function settingsFill() {
    const d = root.document; if (!d) return; const now = d.getElementById('rscSetNow'); if (!now) return;
    const D = G('DATA') || {}, st = D.ops_settings || {}, owner = typeof G('ccIsOwner') === 'function' && G('ccIsOwner')(), live = liveOn(st);
    now.innerHTML = (live ? '<b style="color:#1E8449;">On.</b> Leads &gt; Reports shows the referral source scorecard to everyone.'
      : '<b style="color:#B7791F;">Off.</b> Leads &gt; Reports is as it was' + (previewOn() ? ', except for you (preview, this browser).' : '.')) + (owner ? '' : ' Only Samantha or Zachary can change this.');
    const b = d.getElementById('rscToggleBtn'), pv = d.getElementById('rscPreviewBtn');
    if (b) { b.textContent = live ? 'Turn off the scorecard' : 'Turn on the scorecard for everyone'; b.style.display = owner ? '' : 'none'; }
    if (pv) { pv.textContent = previewOn() ? 'Stop previewing the scorecard' : 'Preview the scorecard (only me)'; pv.style.display = owner && !live ? '' : 'none'; }
    const list = d.getElementById('rscSpendList'); if (!list) return;
    const rows = (Array.isArray(st.ad_spend) ? st.ad_spend : []).slice().sort((a, b) => String(b.month).localeCompare(String(a.month)));
    S.spendDraft = rows.map(r => ({ month: r.month, channel: r.channel, dollars: r.dollars }));
    drawSpend(owner);
  }
  function drawSpend(owner) {
    const d = root.document, list = d.getElementById('rscSpendList'); if (!list) return;
    if (owner === undefined) owner = G('ccIsOwner')();
    const opts = sel => SPEND_CHANNELS.map(([k, n]) => '<option value="' + k + '"' + (k === sel ? ' selected' : '') + '>' + n + '</option>').join('');
    list.innerHTML = (S.spendDraft.length ? '' : '<div class="field-note">No spend entered yet. Without it the scorecard shows leads and starts, and no cost per lead.</div>')
      + S.spendDraft.map((r, i) => '<div class="rsc-spend-row"><input type="month" value="' + esc(r.month) + '" ' + (owner ? '' : 'disabled ') + 'onchange="RefScore.spendEdit(' + i + ',\'month\',this.value)">'
        + '<select ' + (owner ? '' : 'disabled ') + 'onchange="RefScore.spendEdit(' + i + ',\'channel\',this.value)">' + opts(r.channel) + '</select>'
        + '<span>$</span><input type="number" min="0" step="1" style="width:110px;" value="' + esc(r.dollars) + '" ' + (owner ? '' : 'disabled ') + 'onchange="RefScore.spendEdit(' + i + ',\'dollars\',this.value)">'
        + (owner ? '<button class="linklike" onclick="RefScore.spendRemove(' + i + ')">Remove</button>' : '') + '</div>').join('');
    const add = d.getElementById('rscSpendAdd'), sv = d.getElementById('rscSpendSave');
    if (add) add.style.display = owner ? '' : 'none'; if (sv) sv.style.display = owner ? '' : 'none';
  }
  function spendEdit(i, k, v) { if (S.spendDraft[i]) S.spendDraft[i][k] = k === 'dollars' ? v : T(v); }
  function spendRemove(i) { S.spendDraft.splice(i, 1); drawSpend(); }
  function spendAdd() { const m = new Date().toISOString().slice(0, 7); S.spendDraft.unshift({ month: m, channel: 'google_ads', dollars: '' }); drawSpend(); }
  /* the list as it will be saved, or an error in her words */
  function cleanSpend(rows) {
    const out = [];
    for (const r of rows || []) {
      const m = T(r.month), c = T(r.channel), raw = T(r.dollars);
      if (!m && !raw) continue;
      if (!/^\d{4}-\d{2}$/.test(m)) return { error: 'Each line needs a month.' };
      if (!SPEND_NAME[c]) return { error: 'Pick where the money went on each line.' };
      const n = Number(raw.replace(/[$,]/g, '')); if (!(n >= 0) || raw === '') return { error: 'Dollars must be a number (0 or more).' };
      if (out.some(x => x.month === m && x.channel === c)) return { error: SPEND_NAME[c] + ' has two lines for ' + m + '. Put the month\'s total on one line.' };
      out.push({ month: m, channel: c, dollars: Math.round(n * 100) / 100 });
    }
    return { rows: out.sort((a, b) => a.month.localeCompare(b.month) || a.channel.localeCompare(b.channel)) };
  }
  async function spendSave(btn) {
    const sv = root.document.getElementById('rscSpendSaved');
    if (!G('ccIsOwner')()) { alert('Only Samantha or Zachary can change ad spend.'); return; }
    const c = cleanSpend(S.spendDraft); if (c.error) { if (sv) sv.textContent = c.error; return; }
    if (btn) btn.disabled = true;
    const out = await G('tkMerge')(m => { const was = JSON.stringify(m.ad_spend || []); if (was === JSON.stringify(c.rows)) return []; m.ad_spend = c.rows; return ['ad spend (' + c.rows.length + ' line' + (c.rows.length === 1 ? '' : 's') + ')']; }, 'Growth sources');
    if (btn) btn.disabled = false;
    if (sv) sv.textContent = out.error ? 'Could not save: ' + out.error.message : out.changed.length ? 'Saved.' : 'Nothing changed.';
    settingsFill(); refresh();
  }
  async function toggleLive(btn) {
    if (!G('ccIsOwner')()) { alert('Only Samantha or Zachary can turn the scorecard on or off.'); return; }
    const want = !liveOn((G('DATA') || {}).ops_settings || {});
    const ok = await G('ccConfirm')(want ? 'Turn on the referral source scorecard?\n\nEveryone sees it on Leads > Reports: leads, home visits, clients started, weekly hours and cost per source. Nothing is sent to anyone.'
      : 'Turn off the referral source scorecard? Nothing on the leads changes.');
    if (!ok) return;
    if (btn) btn.disabled = true;
    const out = await G('tkMerge')(m => { m.referral_scorecard_live = want; if (want && !m.referral_scorecard_live_since) m.referral_scorecard_live_since = new Date().toISOString(); return ['Referral source scorecard ' + (want ? 'ON' : 'OFF')]; }, 'Referral source scorecard');
    if (btn) btn.disabled = false;
    const sv = root.document.getElementById('rscSaved'); if (sv) sv.textContent = out.error ? 'Could not save: ' + out.error.message : (want ? 'On.' : 'Off.');
    settingsFill(); refresh();
  }
  function togglePreview() { setPreview(!previewOn()); settingsFill(); refresh(); }

  const api = { GROUPS, SPEND_CHANNELS, liveOn, previewOn, setPreview, showing, fromChannel, pageName, pageFromWords, matchWeb, orgOf, toldUs, classify, booked, started,
    askedHours, spendFor, build, rank, render, cleanSpend, refresh, draw, toggle, settingsFill, spendEdit, spendRemove, spendAdd, spendSave, toggleLive, togglePreview, _state: S };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.RefScore = api;
})(typeof window !== 'undefined' ? window : globalThis);
