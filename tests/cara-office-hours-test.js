/* CARA WAITS WHILE THE OFFICE IS OPEN (Samantha, 2026-12-03): Cara's scheduling cards that came in on a weekday
   8 AM to 5 PM Central (not a holiday) are not shown in the Hub; evenings, weekends and holidays show as before. */
const fs = require('fs'), vm = require('vm');
const src = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const start = src.indexOf('const CARA_SCHED_JOBS'), end = src.indexOf('function opsCanSee(i){');
let pass = 0, fail = 0;
const ok = (name, cond) => { if (cond) pass++; else { fail++; console.log('FAIL · ' + name); } };
function make(settings) {
  const c = { DATA: { ops_settings: settings || {} }, Date, Intl, Number, String, Array, Set };
  vm.createContext(c); vm.runInContext(src.slice(start, end) + '\nthis.held = caraHeldForOffice;', c);
  return c.held;
}
const held = make({ company_holidays: [{ date: '2026-12-25' }] });
const card = (at, extra) => ({ id: 'x', status: 'open', created_by: 'timekeeper-watch', domain: 'scheduling_coverage', created_at: at, ...(extra || {}) });
ok('Thursday 10:00am Central: hidden', held(card('2026-12-03T16:00:00Z')));
ok('Thursday 8:00am: hidden', held(card('2026-12-03T14:00:00Z')));
ok('Thursday 7:59am: shown', !held(card('2026-12-03T13:59:00Z')));
ok('Thursday 5:00pm: shown', !held(card('2026-12-03T23:00:00Z')));
ok('Saturday 10am: shown', !held(card('2026-12-05T16:00:00Z')));
ok('Christmas (company holiday) 10am: shown', !held(card('2026-12-25T16:00:00Z')));
ok('call-in, YES, running late, open shift cards are Cara cards too', ['coverage-run', 'coverage-reply', 'late-watch', 'coverage-watch'].every((j) => held(card('2026-12-03T16:00:00Z', { created_by: j }))));
ok('a card a person made is never hidden', !held(card('2026-12-03T16:00:00Z', { created_by: 'krystal@mo-care.com' })));
ok('a call follow-up is never hidden', !held(card('2026-12-03T16:00:00Z', { created_by: 'call-reader', kind: 'call_followup' })));
ok('a coverage-watch card in another area (client care) is never hidden', !held(card('2026-12-03T16:00:00Z', { created_by: 'coverage-watch', domain: 'client_care' })));
ok('switch off: shown all day', !make({ cara_office_hours_quiet: false })(card('2026-12-03T16:00:00Z')));
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
