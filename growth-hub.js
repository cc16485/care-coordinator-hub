/* growth-hub.js · the Growth Scoreboard's place in the Hub (Samantha 2026-12-18: "Build it now").
   window.GSH:
     visible()   true when the Growth tab shows on the Operations Board strip: ops_settings.growth_scoreboard_live is on,
                 or the person is an owner (owners can look before it is switched on)
     onTab(tab)  'growth' opens growth.html inside the Hub; 'settings' fills the Growth settings section
   Settings (owners change them; everyone sees them):
     ops_settings.growth_scoreboard_live  the Growth tab, off by default
     ops_settings.lost_hours_alert_live   the Lost Hours alert for Krystal and Mary, off by default. The nightly growth-week job raises
                                          a drop once into app_data growth_lost_hours; the daily AxisCare check turns each
                                          into one AxisCare Task shared by Krystal and Mary (HER WORD 12-18: "Both of them")
     ops_settings.growth_goal             { start_week, start_hours, goal_hours, goal_week, basis: 'all' | 'hourly' }
   The rules are in growth-rules.js. Nothing here contacts anyone or touches AxisCare. */
(function () {
  'use strict';
  var GR = window.GrowthRules;
  function st() { try { return (typeof DATA !== 'undefined' && DATA && DATA.ops_settings) || {}; } catch (e) { return {}; } }
  function owner() { try { return typeof ccIsOwner === 'function' && ccIsOwner(); } catch (e) { return false; } }
  function esc(t) { var d = document.createElement('div'); d.textContent = t == null ? '' : String(t); return d.innerHTML; }
  function visible() { return st().growth_scoreboard_live === true || owner(); }

  function onTab(tab) {
    if (tab === 'growth' && typeof ccHubFrame === 'function') ccHubFrame(document.getElementById('growthFrame'), 'growth.html?in=hub');
    if (tab === 'settings') fill();
  }

  function fill() {
    var box = document.getElementById('gsSet'); if (!box || !GR) return;
    var s = st(), own = owner(), g = GR.goalOf(s);
    var on = s.growth_scoreboard_live === true, al = s.lost_hours_alert_live === true;
    var only = own ? '' : ' Only Samantha or Zachary can change this.';
    var row = function (id, isOn, onWords, offWords, btnOn, btnOff) {
      return '<div class="field-note" style="margin:6px 0 4px;">' + (isOn ? '<b style="color:#1E8449;">On.</b> ' + onWords : '<b style="color:#B7791F;">Off.</b> ' + offWords) + only + '</div>'
        + (own ? '<button class="secondary" id="' + id + '" style="margin:2px 0 12px;">' + (isOn ? btnOff : btnOn) + '</button>' : '');
    };
    var num = function (id, v, w) { return '<input id="' + id + '" value="' + esc(v) + '" ' + (own ? '' : 'disabled ') + 'style="width:' + (w || 110) + 'px;">'; };
    box.innerHTML =
      row('gsToggle', on, 'Everyone in the office sees the Growth tab on the Operations Board.', 'Only owners see the Growth tab.', 'Turn on the Growth Scoreboard', 'Turn off the Growth Scoreboard')
      + row('lhToggle', al, 'A client whose hours drop, pause or end is raised once, and the daily AxisCare check gives Krystal and Mary one shared AxisCare Task with the save step.', 'Drops still show on the Growth tab, but nothing is raised for Krystal and Mary.', 'Turn on the Lost Hours alert', 'Turn off the Lost Hours alert')
      + '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:6px 0;">'
      + '<label class="field-note" for="gsStartW">Start week (a Monday)</label>' + num('gsStartW', g.start_week, 130)
      + '<label class="field-note" for="gsStartH">hours that week</label>' + num('gsStartH', g.start_hours, 80)
      + '<label class="field-note" for="gsGoalH">Goal hours</label>' + num('gsGoalH', g.goal_hours, 80)
      + '<label class="field-note" for="gsGoalW">by the week of (a Monday)</label>' + num('gsGoalW', g.goal_week, 130)
      + '<label class="field-note" for="gsBasis">Count</label><select id="gsBasis" ' + (own ? '' : 'disabled') + ' style="width:auto;">'
      + '<option value="all"' + (g.basis === 'all' ? ' selected' : '') + '>Hourly hours plus live-in days at 14 hours</option>'
      + '<option value="hourly"' + (g.basis === 'hourly' ? ' selected' : '') + '>Hourly hours only</option></select>'
      + (own ? '<button class="ghost" id="gsSave">Save the goal</button>' : '') + '<span class="field-note" id="gsSaved"></span></div>'
      + '<div class="field-note">That is ' + (g.per_week >= 0 ? '+' : '') + g.per_week + ' hours a week. A live-in day counts as 14 hours toward the goal, not the 24 the caregiver is there, so the number is never more than what we bill. The week of Dec 7 was 464 hourly + 7 live-in days x 14 = 562.</div>';
    var t1 = document.getElementById('gsToggle'); if (t1) t1.onclick = function () { flip('growth_scoreboard_live', 'Growth Scoreboard', t1); };
    var t2 = document.getElementById('lhToggle'); if (t2) t2.onclick = function () { flip('lost_hours_alert_live', 'Lost Hours alert', t2); };
    var sv = document.getElementById('gsSave'); if (sv) sv.onclick = function () { saveGoal(sv); };
  }

  async function flip(key, words, btn) {
    if (!owner()) { alert('Only Samantha or Zachary can change this.'); return; }
    var on = !(st()[key] === true);
    var ask = typeof ccConfirm === 'function' ? ccConfirm : function (m) { return Promise.resolve(confirm(m)); };
    if (!(await ask((on ? 'Turn on the ' : 'Turn off the ') + words + '?'))) return;
    btn.disabled = true;
    var out = await tkMerge(function (m) { m[key] = on; if (on) m[key + '_since'] = new Date().toISOString(); return [words + ' ' + (on ? 'ON' : 'OFF')]; }, words);
    btn.disabled = false;
    var s = document.getElementById('gsSaved'); if (s && out && out.error) s.textContent = 'Could not save: ' + out.error.message;
    fill();
    try { if (typeof ccRenderSub2 === 'function' && typeof activeTab !== 'undefined') ccRenderSub2(activeTab); } catch (e) {}
  }

  async function saveGoal(btn) {
    if (!owner()) { alert('Only Samantha or Zachary can change this.'); return; }
    var v = function (id) { return String((document.getElementById(id) || {}).value || '').trim(); };
    var sw = v('gsStartW'), gw = v('gsGoalW'), sh = Number(v('gsStartH')), gh = Number(v('gsGoalH')), basis = v('gsBasis') === 'hourly' ? 'hourly' : 'all';
    var msg = document.getElementById('gsSaved');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(sw) || !/^\d{4}-\d{2}-\d{2}$/.test(gw) || GR.weekStart(sw) !== sw || GR.weekStart(gw) !== gw) { msg.textContent = 'Both weeks must be a Monday, written like 2026-12-07.'; return; }
    if (!(sh >= 0) || !(gh > 0) || gw <= sw) { msg.textContent = 'Hours must be numbers, and the goal week must come after the start week.'; return; }
    btn.disabled = true;
    var out = await tkMerge(function (m) { m.growth_goal = { start_week: sw, start_hours: sh, goal_hours: gh, goal_week: gw, basis: basis }; return ['growth goal ' + sh + ' to ' + gh + ' (' + basis + ')']; }, 'growth goal');
    btn.disabled = false;
    msg.textContent = out && out.error ? 'Could not save: ' + out.error.message : 'Saved.';
    fill();
  }

  window.GSH = { visible: visible, onTab: onTab, fill: fill };
})();
