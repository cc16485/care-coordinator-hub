/* TEAM LINE rules (Samantha 2026-12-18): the pieces of teamline.html that can be checked without a browser.
   window.TLR in the page, module.exports in node (tests/team-line-test.js). */
(function (root) {
  'use strict';

  /* How urgent. Her three levels: FYI waits quietly; Answer today texts a person who has not opened it; Urgent texts
     right away, and calls the wake-up phones if nobody has pressed "I've got it". */
  var URGENCY = [
    ['fyi', 'FYI', 'No text. They see it next time they open Team Line.'],
    ['today', 'Answer today', 'If they have not opened it in 10 minutes, they get a text (7 AM to 8 PM).'],
    ['urgent', 'Urgent now', 'They get a text right away. If nobody presses "I\'ve got it" in 5 minutes, the wake-up phones ring.']
  ];
  var EMOJI = ['👍', '❤️', '😂', '🙏', '✅', '👀'];

  function urgencyLabel(u) { for (var i = 0; i < URGENCY.length; i++) if (URGENCY[i][0] === u) return URGENCY[i][1]; return 'FYI'; }

  /* 12-hour Central time (her rule): "2:05 PM" today, "Yesterday 2:05 PM", "Dec 16, 2:05 PM" */
  function central(iso) {
    var d = new Date(iso);
    var p = {}; try {
      new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' })
        .formatToParts(d).forEach(function (x) { p[x.type] = x.value; });
    } catch (e) { return ''; }
    return p.year + '-' + p.month + '-' + p.day;
  }
  function when(iso, nowIso) {
    if (!iso) return '';
    var d = new Date(iso), now = nowIso ? new Date(nowIso) : new Date();
    var t = d.toLocaleString('en-US', { timeZone: 'America/Chicago', hour: 'numeric', minute: '2-digit' });
    var day = central(iso), today = central(now.toISOString()), yest = central(new Date(now.getTime() - 864e5).toISOString());
    if (day === today) return t;
    if (day === yest) return 'Yesterday ' + t;
    return d.toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric' }) + ', ' + t;
  }

  function first(name, email) {
    var n = String(name || '').trim().split(/\s+/)[0];
    if (n) return n;
    var e = String(email || '').split('@')[0].split(/[._]/)[0];
    return e ? e.charAt(0).toUpperCase() + e.slice(1) : 'Someone';
  }

  /* Is this conversation unread for me? Its newest message from someone else is newer than when I last opened it. */
  function unread(msgs, readAt, me) {
    var r = readAt ? Date.parse(readAt) : 0, n = 0;
    (msgs || []).forEach(function (m) { if (m && m.author !== me && Date.parse(m.created_at) > r) n++; });
    return n;
  }

  /* "Seen by" for my newest message: everyone else in the conversation who opened it after it was sent. */
  function seenBy(msg, reads, me) {
    if (!msg) return [];
    var at = Date.parse(msg.created_at);
    return (reads || []).filter(function (r) { return r.person !== me && r.person !== msg.author && Date.parse(r.read_at) >= at; })
      .map(function (r) { return r.person; });
  }

  /* Reactions grouped for one message: [{emoji, people:[emails], mine}] in the fixed emoji order. */
  function reactionsFor(messageId, all, me) {
    var by = {};
    (all || []).forEach(function (r) { if (r.message_id === messageId) (by[r.emoji] = by[r.emoji] || []).push(r.person); });
    return EMOJI.filter(function (e) { return by[e]; }).map(function (e) { return { emoji: e, people: by[e], mine: by[e].indexOf(me) >= 0 }; });
  }

  /* ---------- Procedures that may already answer a question ----------
     Before a question goes to a person, the page shows the Procedures whose words match it best, so the answer
     can come from the Procedure first. Words that say nothing ("the", "what") are left out. */
  var STOP = ('a an and are as at be but by can could did do does for from get got has have how i if in into is it its ' +
    'just me my need no not of on or our please should so that the their them then there they this to up us was we ' +
    'what when where which who why will with would you your about any anyone does done hey hi know let like make ok okay ' +
    'question quick really still sure tell thanks thank want yes').split(' ');
  var STOPSET = {}; STOP.forEach(function (w) { STOPSET[w] = 1; });
  function words(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/)
      .filter(function (w) { return w.length > 2 && !STOPSET[w]; })
      .map(function (w) { return w.replace(/(ing|ed|es|s)$/, '') || w; });
  }
  function sopText(s) {
    var steps = Array.isArray(s.steps) ? s.steps.join(' ') : String(s.steps || '');
    return { title: words(s.title), rest: words([s.when, s.moment, s.done_when, s.escalate_if, steps, s.body].join(' ')) };
  }
  /* sops: the Hub's sop_library rows. Drafts and retired ones never show. Returns up to `max` [{id, title, score}]. */
  function matchSops(text, sops, max) {
    var q = words(text);
    if (q.length < 2) return [];
    var uniq = {}; q.forEach(function (w) { uniq[w] = 1; }); q = Object.keys(uniq);
    var out = [];
    (sops || []).forEach(function (s) {
      if (!s || !s.id || !s.title || s.status === 'draft' || s.status === 'retired' || s.retired_at) return;
      var t = sopText(s), tset = {}, rset = {};
      t.title.forEach(function (w) { tset[w] = 1; }); t.rest.forEach(function (w) { rset[w] = 1; });
      var score = 0, hits = 0;
      q.forEach(function (w) { if (tset[w]) { score += 3; hits++; } else if (rset[w]) { score += 1; hits++; } });
      if (hits >= 2 && score >= 4) out.push({ id: s.id, title: s.title, score: score });
    });
    out.sort(function (a, b) { return b.score - a.score || String(a.title).localeCompare(String(b.title)); });
    return out.slice(0, max || 3);
  }
  /* search box in "Attach a Procedure": every word typed must appear somewhere in it */
  function searchSops(text, sops) {
    var q = String(text || '').toLowerCase().split(/\s+/).filter(Boolean);
    return (sops || []).filter(function (s) {
      if (!s || !s.id || !s.title || s.status === 'draft' || s.status === 'retired' || s.retired_at) return false;
      var hay = [s.title, s.when, s.moment, Array.isArray(s.steps) ? s.steps.join(' ') : ''].join(' ').toLowerCase();
      return q.every(function (w) { return hay.indexOf(w) >= 0; });
    }).sort(function (a, b) { return String(a.title).localeCompare(String(b.title)); });
  }

  /* links in a message become tappable; everything else is shown as typed (escaped first) */

  /* PHONES (12-18): what the "Put Team Line on your phone" box shows for this device.
     d = { ios, standalone, push (PushManager + service worker exist), permission ('default'|'granted'|'denied'), subscribed }
     'add_first'  iPhone or iPad in Safari: notifications only work after Add to Home Screen and opening it from there
     'turn_on'    can turn them on with one tap        'on'  already on for this device
     'blocked'    the person said no before: turn it back on in the phone's Settings
     'none'       this browser cannot show notifications */
  function phoneState(d) {
    d = d || {};
    if (d.ios && !d.standalone) return 'add_first';
    if (!d.push) return 'none';
    if (d.permission === 'denied') return 'blocked';
    if (d.permission === 'granted' && d.subscribed) return 'on';
    return 'turn_on';
  }
  /* the key the page subscribes with: base64url to bytes */
  function keyBytes(b64) {
    var s = String(b64 || '').replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
    var bin = (typeof atob === 'function' ? atob(s) : Buffer.from(s, 'base64').toString('binary')), o = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) o[i] = bin.charCodeAt(i);
    return o;
  }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function linkify(t) {
    return esc(t).replace(/\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)\]'"]/g, function (u) {
      return '<a href="' + u + '" target="_blank" rel="noopener">' + u + '</a>';
    }).replace(/\n/g, '<br>');
  }

  var api = { URGENCY: URGENCY, EMOJI: EMOJI, urgencyLabel: urgencyLabel, when: when, first: first, unread: unread,
    seenBy: seenBy, reactionsFor: reactionsFor, matchSops: matchSops, searchSops: searchSops, words: words, esc: esc, linkify: linkify, phoneState: phoneState, keyBytes: keyBytes };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TLR = api;
})(this);
