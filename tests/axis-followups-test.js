/* node tests/axis-followups-test.js
   AxisCare call follow-ups on Today (Samantha, 2026-12-01: "Yes, build it"). The real axis-followups.js with a fake page and
   a fake server (the shape the Staffing function axis-followups answers). Proves: switch off = owners only, marked Preview,
   Done off; switch on = everyone, Done asks first, Cancel sends nothing, Done sends only the id and removes the row; a
   refused Done keeps the row and says why (no silent failures); a read error is shown in red; the 2+ day flag; the
   AxisCare calendar link; index.html loads it and draws it on Today; no em dashes. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const code = fs.readFileSync(path.join(ROOT, 'axis-followups.js'), 'utf8');
let pass = 0, fail = 0;
const ck = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 500))); };
const tick = () => new Promise((r) => setTimeout(r, 5));

const ROWS = [
  { id: '11', caller: 'Unknown caller', phone: '', subject: 'Axi Assist: no transcript provided', notes: '', when: 'Nov 23, 8:30 PM Central', days_waiting: 8, old: true, about: [], last_comment: null },
  { id: '12', caller: 'Mary Example', phone: '(417) 555-0123', subject: 'Axi Assist: appointment request', notes: 'Needs a ride', when: 'Nov 24, 10:05 AM Central', days_waiting: 7, old: true,
    about: [{ name: 'Example, Mary', kind: 'Client', url: 'https://16485.axiscare.com?customers-profile.php&id=9' }], last_comment: { text: 'Follow up call made', by: 'Krystal' } },
  { id: '13', caller: 'Today <b>caller</b>', phone: '', subject: 'Question', notes: '', when: 'Dec 1, 8:00 AM Central', days_waiting: 0, old: false, about: [], last_comment: null },
];

function world({ live = false, roles = ['owner_admin'], list, doneAns = { outcome: 'done' }, answer = true } = {}) {
  const els = {}, sent = [], asked = [], toasts = [];
  const el = (id) => els[id] || (els[id] = { id, innerHTML: '' });
  const W = {};
  const ctx = {
    window: W, DATA: { ops_settings: { axis_followups_live: live } }, CC_ROLES: roles, CONFIG: { supabase_url: 'https://x.supabase.co' },
    sb: { auth: { getSession: async () => ({ data: { session: { access_token: 'tok' } } }) } },
    fetch: async (url, opt) => { const b = JSON.parse(opt.body); sent.push({ url, b, auth: opt.headers.Authorization });
      const out = b.action === 'list' ? (list || { outcome: 'ok', live, rows: JSON.parse(JSON.stringify(ROWS)), more: false }) : doneAns;
      return { ok: true, status: 200, json: async () => out }; },
    ccConfirm: async (t) => { asked.push(t); return answer; }, ccToast: (t) => toasts.push(t),
    document: { getElementById: el }, console, Date, Math, JSON, String, Number, Object, Array, Promise, setTimeout,
  };
  vm.createContext(ctx); vm.runInContext(code, ctx);
  return { A: W.AXF, els, sent, asked, toasts, ctx };
}
const H = (w) => w.els.todayAxisFollowups.innerHTML;

(async () => {
  /* 1 · switch off, not an owner: nothing, and AxisCare is not asked */
  let w = world({ live: false, roles: ['care_coordinator'] });
  w.A.render(); await tick();
  ck('off + coordinator: no card', H(w) === '');
  ck('off + coordinator: AxisCare not read', w.sent.length === 0);

  /* 2 · switch off, owner: preview, Done off */
  w = world({ live: false });
  w.A.render(); ck('loading line first', /Checking AxisCare/.test(H(w)));
  await tick();
  ck('reads the list once with the sign-in', w.sent.length === 1 && w.sent[0].b.action === 'list' && w.sent[0].auth === 'Bearer tok' && /functions\/v1\/axis-followups$/.test(w.sent[0].url), w.sent);
  ck('title counts and flags', /AxisCare call follow-ups \(3\) · 2 waiting 2\+ days/.test(H(w)));
  ck('preview wording', /Preview: only owners see this/.test(H(w)));
  ck('Done is off in preview', !/AXF\.done/.test(H(w)) && /Done is off/.test(H(w)));
  ck('days waiting chips', /8 days waiting/.test(H(w)) && /7 days waiting/.test(H(w)) && /today</.test(H(w)));
  ck('red border when something is old', /border-left-color:var\(--red\)/.test(H(w)));
  ck('client link to AxisCare', /href="https:\/\/16485\.axiscare\.com\?customers-profile\.php&amp;id=9"/.test(H(w)) && /\(client\)/.test(H(w)));
  ck('last note shown', /Last note from Krystal: Follow up call made/.test(H(w)));
  ck('names are escaped', /Today &lt;b&gt;caller&lt;\/b&gt;/.test(H(w)) && !/<b>caller/.test(H(w)));
  ck('Alerts calendar link', H(w).includes('https://16485.axiscare.com/?alerts-calendar.php'));
  w.A.render(); await tick();
  ck('a second draw inside 2 minutes does not re-read', w.sent.length === 1);

  /* 3 · switch on: everyone, Done works */
  w = world({ live: true, roles: ['care_coordinator'] });
  w.A.render(); await tick();
  ck('on: coordinator sees it, no preview line', /AxisCare call follow-ups \(3\)/.test(H(w)) && !/Preview/.test(H(w)));
  ck('on: Done buttons', (H(w).match(/AXF\.done\(/g) || []).length === 3);
  w = world({ live: true, answer: false });
  w.A.render(); await tick(); await w.A.done('12'); await tick();
  ck('Done asks first, naming the caller', w.asked.length === 1 && /Mary Example's call done in AxisCare/.test(w.asked[0]));
  ck('Cancel sends nothing', w.sent.filter((s) => s.b.action === 'done').length === 0 && /Mary Example/.test(H(w)));
  w = world({ live: true });
  w.A.render(); await tick(); await w.A.done('12'); await tick();
  const d = w.sent.filter((s) => s.b.action === 'done');
  ck('Done sends only the id', d.length === 1 && JSON.stringify(d[0].b) === '{"action":"done","id":"12"}', d);
  ck('the row goes and the count drops', !/Mary Example/.test(H(w)) && /\(2\)/.test(H(w)));
  ck('a toast says it', w.toasts[0] === 'Marked done in AxisCare.');
  ck('unknown id does nothing', (await w.A.done('999'), w.sent.filter((s) => s.b.action === 'done').length === 1));

  /* 4 · a refused Done stays and says why */
  w = world({ live: true, doneAns: { outcome: 'refused', detail: 'AxisCare answered 500' } });
  w.A.render(); await tick(); await w.A.done('11'); await tick();
  ck('refused: row stays with the reason', /Unknown caller/.test(H(w)) && /Not marked done: AxisCare answered 500/.test(H(w)));
  w = world({ live: true, doneAns: { outcome: 'off', detail: 'Marking done is not turned on yet' } });
  w.A.render(); await tick(); await w.A.done('11'); await tick();
  ck('server switch off: row stays and says so', /Not marked done: Marking done is not turned on yet/.test(H(w)));

  /* 5 · read problems are shown, never empty */
  w = world({ live: true, list: { outcome: 'refused', detail: 'AxisCare refused this connection' } });
  w.A.render(); await tick();
  ck('read error in red with Try again', /Could not read AxisCare: AxisCare refused this connection/.test(H(w)) && /AXF\.load\(true\)/.test(H(w)));
  w = world({ live: true, list: { outcome: 'ok', live: true, rows: [], more: false } });
  w.A.render(); await tick();
  ck('none open', /No open call follow-ups in AxisCare/.test(H(w)) && /border-left-color:var\(--teal\)/.test(H(w)));
  w = world({ live: true, list: { outcome: 'ok', live: true, rows: [], more: true } });
  w.A.render(); await tick();
  ck('too many calls to read warns', /had more calls than the Hub reads at once/.test(H(w)));

  /* 6 · wiring */
  const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  ck('index loads the script', /<script src="axis-followups\.js\?v=\d+"><\/script>/.test(idx));
  ck('My Work has the slot right under the day strip (Today opens My Work)', /<div id="todayStrip"><\/div>\n(?:[^\n]*\n){2}\s*<div id="todayAxisFollowups"><\/div>/.test(idx));
  ck('only one slot', (idx.match(/id="todayAxisFollowups"/g) || []).length === 1);
  { const at = idx.indexOf('id="todayAxisFollowups"'), mw = idx.indexOf('id="tab-mywork"'), next = idx.indexOf('<section', mw + 10);
    ck('inside the My Work panel, not the retired Today panel', at > mw && at < next, [at, mw, next]); }
  ck('renderMyWork draws it right after the strip', /try\{ renderTodayStrip\(\); \}catch\(e\)\{ console\.warn\('\[today strip\]', e\); \}[^\n]*\n  try\{ if\(window\.AXF\) AXF\.render\(\); \}/.test(idx));
  ck('no em dashes', !/—/.test(code));

  console.log(`\naxis-followups-test: ${pass}/${pass + fail}`);
  process.exit(fail ? 1 : 0);
})();
