/* =============================================================================
   AXISCARE CALL FOLLOW-UPS ON MY WORK (Samantha 2026-12-01: "Yes, build it")
   The AxisCare Alerts calendar shows every call marked "needs a follow-up" (Axi Assist calls land there) and nobody
   was watching it: a Nov 24 call sat a week. This card reads the open ones live from AxisCare each time Today opens
   (nothing is copied: AxisCare stays the record) and shows who called, about what, and how long it has waited.
   Done marks the follow-up done IN AxisCare, so it also drops off the Alerts calendar and nobody clears it twice.
   Server: Staffing function axis-followups (list / done; office staff only).
   Switch: ops_settings.axis_followups_live. Off (preview): only owners see the card and Done is off.
   On: everyone sees it and Done works.
   ============================================================================= */
(function () {
  const E = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CAL = 'https://16485.axiscare.com/?alerts-calendar.php';
  const FRESH_MS = 2 * 60000;
  let V = null, at = 0, loading = false, msg = {}, busy = {};

  const live = () => !!((typeof DATA !== 'undefined' && DATA.ops_settings) || {}).axis_followups_live;
  const owner = () => (typeof CC_ROLES !== 'undefined' && Array.isArray(CC_ROLES) && CC_ROLES.includes('owner_admin'));
  const visible = () => live() || owner();
  const host = () => document.getElementById('todayAxisFollowups');

  async function callFn(body) {
    const { data: { session } } = await sb.auth.getSession();
    if (!session || !session.access_token) throw new Error('Sign in to the hub first.');
    const r = await fetch(CONFIG.supabase_url + '/functions/v1/axis-followups', { method: 'POST',
      headers: { Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const out = await r.json().catch(() => null);
    if (!r.ok || !out || out.error) throw new Error((out && out.error) || ('The server answered ' + r.status));
    return out;
  }

  const waited = (d) => d <= 0 ? 'today' : d === 1 ? '1 day waiting' : d + ' days waiting';
  function rowHtml(r) {
    const chip = '<span style="display:inline-block;margin-left:6px;padding:1px 8px;border-radius:999px;font-size:11.5px;font-weight:700;'
      + (r.old ? 'background:#FDE8E8;color:var(--red);' : 'background:#EEF2F7;color:var(--navy);') + '">' + E(waited(r.days_waiting)) + '</span>';
    const about = (r.about || []).map((g) => g.url
      ? '<a href="' + E(g.url) + '" target="_blank" rel="noopener">' + E(g.name) + '</a>' + (g.kind ? ' (' + E(g.kind.toLowerCase()) + ')' : '')
      : E(g.name) + (g.kind ? ' (' + E(g.kind.toLowerCase()) + ')' : '')).join(', ');
    const last = r.last_comment && r.last_comment.text
      ? '<div class="sub">Last note' + (r.last_comment.by ? ' from ' + E(r.last_comment.by) : '') + ': ' + E(r.last_comment.text) + '</div>' : '';
    const m = msg[r.id] ? '<div class="sub" style="color:' + (msg[r.id].bad ? 'var(--red)' : 'var(--teal)') + ';">' + E(msg[r.id].text) + '</div>' : '';
    const btn = live()
      ? '<button class="btn btn-secondary" style="padding:5px 12px;font-size:12.5px;" ' + (busy[r.id] ? 'disabled' : '') + ' onclick="event.stopPropagation();AXF.done(\'' + E(r.id) + '\')">' + (busy[r.id] ? 'Marking…' : 'Done') + '</button>'
      : '<span class="field-note" title="Turns on with the switch axis_followups_live">Done is off</span>';
    return '<div class="hero-row" style="cursor:default;"><div class="m"><b>' + E(r.caller) + '</b>' + (r.phone ? ' · ' + E(r.phone) : '') + chip
      + '<div class="sub">' + E(r.subject || 'No subject') + ' · ' + E(r.when) + '</div>'
      + (about ? '<div class="sub">About: ' + about + '</div>' : '')
      + (r.notes ? '<div class="sub">' + E(r.notes) + '</div>' : '') + last + m
      + '</div><div class="go">' + btn + '</div></div>';
  }

  function render() {
    const h = host(); if (!h) return;
    if (!visible()) { h.innerHTML = ''; return; }
    const pre = live() ? '' : '<div class="field-note" style="margin-bottom:6px;">Preview: only owners see this until it is turned on. Done is off, so nothing changes in AxisCare.</div>';
    const foot = '<div class="field-note" style="margin-top:6px;">Read live from AxisCare. <a href="' + CAL + '" target="_blank" rel="noopener">Open the Alerts calendar</a></div>';
    const card = (title, color, inner) => '<div class="hero-card" style="border-left-color:' + color + ';"><div class="hc-t">📞&nbsp; ' + E(title) + '</div>' + pre + inner + foot + '</div>';
    if (!V) { h.innerHTML = card('AxisCare call follow-ups', 'var(--navy)', '<div class="field-note">Checking AxisCare…</div>'); }
    else if (V.error) {
      h.innerHTML = card('AxisCare call follow-ups', 'var(--red)', '<div class="field-note" style="color:var(--red);">Could not read AxisCare: ' + E(V.error)
        + '. Open the Alerts calendar to check by hand. <button class="linklike" onclick="AXF.load(true)">Try again</button></div>');
    } else {
      const rows = V.rows || [], old = rows.filter((r) => r.old).length;
      const title = 'AxisCare call follow-ups (' + rows.length + ')' + (old ? ' · ' + old + ' waiting 2+ days' : '');
      const more = V.more ? '<div class="field-note" style="color:var(--amber);">AxisCare had more calls than the Hub reads at once. Check the Alerts calendar too.</div>' : '';
      h.innerHTML = card(title, old ? 'var(--red)' : 'var(--teal)', (rows.length ? rows.map(rowHtml).join('') : '<div class="field-note">No open call follow-ups in AxisCare. 👍</div>') + more);
    }
    if (!loading && (!V || Date.now() - at > FRESH_MS)) load();
  }

  async function load(force) {
    if (loading || !visible()) return;
    if (!force && V && Date.now() - at <= FRESH_MS) return;
    loading = true;
    try {
      const out = await callFn({ action: 'list' });
      V = out.outcome === 'ok' ? { rows: out.rows || [], more: !!out.more } : { error: out.detail || 'AxisCare did not answer' };
    } catch (e) { V = { error: String((e && e.message) || e) }; }
    finally { at = Date.now(); loading = false; }
    render();
  }

  async function done(id) {
    const r = ((V && V.rows) || []).find((x) => x.id === String(id)); if (!r || busy[id]) return;
    const ask = 'Mark the follow-up on ' + r.caller + "'s call done in AxisCare? It will come off the Alerts calendar too.";
    const yes = typeof ccConfirm === 'function' ? await ccConfirm(ask) : window.confirm(ask);
    if (!yes) return;
    busy[id] = true; delete msg[id]; render();
    let out;
    try { out = await callFn({ action: 'done', id: String(id) }); }
    catch (e) { out = { outcome: 'refused', detail: String((e && e.message) || e) }; }
    busy[id] = false;
    if (out.outcome === 'done' || out.outcome === 'already_done') {
      V.rows = V.rows.filter((x) => x.id !== String(id));
      if (typeof ccToast === 'function') ccToast(out.outcome === 'done' ? 'Marked done in AxisCare.' : 'Someone already marked it done in AxisCare.');
    } else {
      /* no silent failures: the row stays and says why */
      msg[id] = { bad: true, text: 'Not marked done: ' + (out.detail || out.outcome) };
    }
    render();
  }

  window.AXF = { render, load, done, _set: (v) => { V = v; at = Date.now(); } };
})();
