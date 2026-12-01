/* times12.js · HER RULE 2026-12-01 (Samantha: "fix times to be not 13:00 or 16:00 it need to be normal central time zone ...
   that needs to be the rule throughout the hub"). Every time a person reads in the Hub is 12-hour with AM or PM.
   1. window.hm12('13:00') -> '1:00 PM' (also '13:00:00'); anything else comes back unchanged. Use it when drawing a time.
   2. A safety net: it watches what the Hub draws and rewrites any 24-hour time it finds in plain text.
      Only times that are clearly 24-hour change: a leading zero (08:00), 12 to 23 (13:00), or either end of a range whose
      other end is (10:00–14:00). A time already followed by AM or PM, a lone 10:30 or 11:30 a person typed, and anything in
      a box you type in, a script or a style are left alone. */
(function () {
  'use strict';
  function fmt(h, m) { return ((h % 12) || 12) + ':' + m + (h < 12 ? ' AM' : ' PM'); }
  window.hm12 = function (t) {
    const s = String(t == null ? '' : t).trim(), x = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (!x) return s;
    const h = +x[1];
    return h > 23 ? s : fmt(h, x[2]);
  };
  const T = '(\\d{1,2}):([0-5]\\d)(?::[0-5]\\d)?';
  const AFTER = '(?!\\d|:\\d|\\s?(?:[AaPp]\\.?[Mm]\\b|[AaPp]\\b))';
  const RANGE = new RegExp('(^|[^\\d:./])' + T + '(\\s?(?:–|—|-|to)\\s?)' + T + AFTER, 'g');
  const ONE = new RegExp('(^|[^\\d:./])' + T + AFTER, 'g');
  const sure = (hs) => { const h = +hs; return h <= 23 && ((hs.length === 2 && hs[0] === '0') || h >= 12); };
  function fix(text) {
    if (text.indexOf(':') < 0) return text;
    let out = text.replace(RANGE, (all, pre, h1, m1, mid, h2, m2) => {
      if (+h1 > 23 || +h2 > 23 || !(sure(h1) || sure(h2))) return all;
      return pre + fmt(+h1, m1) + (/to/.test(mid) ? ' to ' : '–') + fmt(+h2, m2);
    });
    out = out.replace(ONE, (all, pre, h, m) => (sure(h) ? pre + fmt(+h, m) : all));
    return out;
  }
  window.times12Fix = fix;
  const SKIP = /^(SCRIPT|STYLE|TEXTAREA|INPUT|SELECT|OPTION|CODE|PRE|NOSCRIPT)$/;
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { const v = root.nodeValue; if (v && v.indexOf(':') > -1) { const f = fix(v); if (f !== v) root.nodeValue = f; } return; }
    if (root.nodeType !== 1 || SKIP.test(root.nodeName) || root.isContentEditable) return;
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => {
      for (let p = n.parentNode; p && p !== root.parentNode; p = p.parentNode) { if (p.nodeType === 1 && (SKIP.test(p.nodeName) || p.isContentEditable)) return NodeFilter.FILTER_REJECT; }
      return n.nodeValue && n.nodeValue.indexOf(':') > -1 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP; } });
    const list = []; while (tw.nextNode()) list.push(tw.currentNode);
    list.forEach((n) => { const f = fix(n.nodeValue); if (f !== n.nodeValue) n.nodeValue = f; });
  }
  let pending = new Set(), timer = 0;
  function flush() { timer = 0; const l = [...pending]; pending = new Set(); l.forEach((n) => { if (n.isConnected) walk(n); }); }
  function start() {
    walk(document.body);
    new MutationObserver((ms) => {
      ms.forEach((m) => { if (m.type === 'characterData') pending.add(m.target); else m.addedNodes.forEach((n) => pending.add(n)); });
      if (!timer) timer = setTimeout(flush, 30);
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
