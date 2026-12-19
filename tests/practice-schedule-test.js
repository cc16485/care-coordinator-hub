/* Practice Schedule rules: gaps, overlaps, open shifts, long stretches, hours across all clients, who needs to hear
   from us. Made-up clients and caregivers only. (node tests/practice-schedule-test.js) */
const P = require('../practice-schedule-rules.js');
let pass = 0, fail = 0;
const ok = (n, c, got) => { if(c){ pass++; console.log('PASS ·', n); } else { fail++; console.log('FAIL ·', n, JSON.stringify(got === undefined ? '' : got).slice(0, 600)); } };
const H = h => Math.round(h * 60);
const S = (id, day, start, end, who, who_id) => ({ id, day, start:H(start), end:H(end), who:who || '', who_id:who_id || '' });
const texts = (r, code) => r.items.filter(i => !code || i.code === code).map(i => i.text);

/* ── dates and words ── */
ok('the Monday of a Friday', P.mondayOf('2026-12-18') === '2026-12-14');
ok('the Monday of a Sunday is six days back', P.mondayOf('2026-12-20') === '2026-12-14');
ok('the Monday of a Monday is itself', P.mondayOf('2027-01-04') === '2027-01-04');
ok('the week in words', P.weekLabel('2027-01-04') === 'Jan 4 to Jan 10, 2027', P.weekLabel('2027-01-04'));
ok('12-hour clock words', P.clock(0) === '12 AM' && P.clock(H(12)) === '12 PM' && P.clock(H(14.5)) === '2:30 PM' && P.clock(H(32)) === '8 AM');
ok('an overnight shift says next morning', P.span(S('a', 0, 20, 32)) === '8 PM to 8 AM next morning');
ok('a stretch across two days names both', P.when(H(20), H(32)) === 'Monday 8 PM to Tuesday 8 AM', P.when(H(20), H(32)));
ok('a stretch inside one day names it once', P.when(H(8), H(14)) === 'Monday 8 AM to 2 PM');
ok('time pickers: 96 quarter hours, 5 AM first, every label once', (() => { const t = P.timeOptions(); return t.length === 96 && t[0].label === '5:00 AM' && new Set(t.map(x => x.label)).size === 96 && new Set(t.map(x => x.value)).size === 96; })());
ok('2:30 PM is in the picker once, as PM', P.timeOptions().filter(x => /^2:30/.test(x.label)).map(x => x.label).join() === '2:30 PM,2:30 AM');
ok('an end before the start is the next day', JSON.stringify(P.shiftTimes(H(20), H(8))) === JSON.stringify({ start:1200, end:1920 }));

/* ── AxisCare visits into a week ── */
const V = (visit_id, date, time, end, client_id, client, caregiver, caregiver_id) => ({ visit_id, date, time, end, client_id, client, caregiver:caregiver || null, caregiver_id:caregiver_id || '' });
const rows = [
  V('1', '2027-01-04', '08:00', '20:00', '50', 'Pat Fakename', 'Rosa Helper', '7'),
  V('2', '2027-01-04', '20:00', '08:00', '50', 'Pat Fakename', 'Kim Night', '8'),
  V('3', '2027-01-05', '09:00', '13:00', '60', 'Ned Testperson', 'Rosa Helper', '7'),
  V('4', '2027-01-10', '20:00', '08:00', '50', 'Pat Fakename', null),
  V('5', '2027-01-11', '08:00', '12:00', '50', 'Pat Fakename', 'Rosa Helper', '7'),   /* next week: left out */
  V('6', '2027-01-06', '', '12:00', '50', 'Pat Fakename', 'Rosa Helper', '7') ];        /* no start time: left out */
const W = P.fromVisits(rows, '2027-01-04');
ok('only visits that start in the week, with times', W.all.length === 4, W.all.map(s => s.id));
ok('clients in the week, by name', W.clients.map(c => c.name).join() === 'Ned Testperson,Pat Fakename');
const off50 = P.officialFor(W.all, '50');
ok('one client\'s official week, earliest first, overnight past midnight', off50.length === 3 && off50[1].end === H(32) && off50[2].day === 6 && off50[2].who === '', off50);
ok('other clients\' shifts are kept apart', P.othersFor(W.all, '50').length === 1 && P.othersFor(W.all, '50')[0].client === 'Ned Testperson');
ok('a fresh plan is a copy, not the same objects', (() => { const p = P.freshPlan(off50); p.shifts[0].who = 'X'; return off50[0].who === 'Rosa Helper' && JSON.stringify(p.told) === '{}'; })());

/* ── a 24-hour week, fully covered ── */
function fullWeek(){
  const out = [];
  for(let d = 0; d < 7; d++){ out.push(S('d' + d, d, 8, 20, d < 5 ? 'Rosa Helper' : 'Lee Weekend', d < 5 ? '7' : '9')); out.push(S('n' + d, d, 20, 32, 'Kim Night', '8')); }
  /* Monday 12 AM to 8 AM is the end of the Sunday night before: official, carried over */
  out.push(Object.assign(S('carry_n', 0, 0, 8, 'Kim Night', '8'), { carry:true }));
  return out;
}
const OFF = fullWeek();
let r = P.check(OFF, OFF, [], { aroundClock:true });
ok('a covered 24-hour week is around the clock', P.aroundTheClock(OFF) === true);
ok('all 168 hours covered: no gap, no overlap, no open shift', r.covered === P.WEEK && !texts(r, 'gap').length && !texts(r, 'overlap').length && !texts(r, 'open').length, r.items);
ok('Monday morning is covered by what carries over from the Sunday night before', P.runs(P.paint(OFF), v => v === 0).length === 0 && P.carried(OFF).length === 1);
ok('a Sunday night shift counts only its hours before midnight in this week', P.inWeek(S('n', 6, 20, 32)) === H(4) && P.inWeek(S('d', 6, 8, 20)) === H(12) && P.inWeek(S('m', 0, 20, 32)) === H(12));
ok('hours per caregiver: 60 day, 84 night, 24 weekend', r.rows.map(x => x.name + ' ' + P.hrs(x.nMin)).join() === 'Rosa Helper 60,Kim Night 84,Lee Weekend 24', r.rows.map(x => [x.name, x.nMin]));
ok('over 40 hours is a heads-up with the overtime', /Rosa Helper is over 40 hours this week across all clients: 60 h \(60 h here, 20 h overtime\)/.test(texts(r, 'over40').join(' | ')), texts(r, 'over40'));
ok('seven nights in a row for one person is seven drives, not one', r.rows[1].trips === 7 && r.rows[0].trips === 5, r.rows.map(x => x.trips));
ok('nobody needs to hear from us when the plan matches', r.changed.length === 0);
ok('a part-time week is not around the clock', P.aroundTheClock([S('a', 0, 9, 13, 'Rosa Helper', '7')]) === false);

/* ── gaps ── */
let plan = P.freshPlan(OFF); plan.shifts = plan.shifts.filter(s => s.id !== 'n1');
r = P.check(plan.shifts, OFF, [], { aroundClock:true });
ok('a removed shift is a gap, in words, with its hours', texts(r, 'gap').join() === 'No one scheduled: Tuesday 8 PM to Wednesday 8 AM (12 h)', texts(r, 'gap'));
plan = P.freshPlan(OFF); plan.shifts.find(s => s.id === 'd2').start = H(8.5);
r = P.check(plan.shifts, OFF, [], { aroundClock:true });
ok('a late start leaves a half hour gap', texts(r, 'gap').join() === 'No one scheduled: Wednesday 8 AM to 8:30 AM (0.5 h)', texts(r, 'gap'));
plan = P.freshPlan(OFF); plan.shifts = plan.shifts.filter(s => s.id !== 'n6');
r = P.check(plan.shifts, OFF, [], { aroundClock:true });
ok('a removed Sunday night is a gap up to midnight; Monday morning is still the carry-over', texts(r, 'gap').join() === 'No one scheduled: Sunday 8 PM to 12 AM (4 h)', texts(r, 'gap'));
ok('a fresh plan leaves the carry-over out (it is official, not the plan\'s)', P.freshPlan(OFF).shifts.length === 14 && !P.freshPlan(OFF).shifts.some(s => s.carry));
r = P.check(P.freshPlan(OFF).shifts, OFF, [], { aroundClock:true });
ok('a plan is still checked with the carry-over: no gap Monday morning, nobody to tell', !texts(r, 'gap').length && r.changed.length === 0 && r.covered === P.WEEK, r.items);

/* a real week from AxisCare: past overnights come split at midnight, later ones whole, and the Sunday before carries in */
const REAL = P.fromVisits([
  { visit_id:'a', date:'2027-01-03', time:'20:00', end:'08:00', client_id:'50', client:'Pat Fakename', caregiver:'Kim Night', caregiver_id:'8' },
  { visit_id:'z', date:'2027-01-03', time:'08:00', end:'20:00', client_id:'50', client:'Pat Fakename', caregiver:'Rosa Helper', caregiver_id:'7' },
  { visit_id:'b', date:'2027-01-04', time:'08:00', end:'20:00', client_id:'50', client:'Pat Fakename', caregiver:'Rosa Helper', caregiver_id:'7' },
  { visit_id:'c', date:'2027-01-04', time:'20:00', end:'00:00', client_id:'50', client:'Pat Fakename', caregiver:'Kim Night', caregiver_id:'8' },
  { visit_id:'d', date:'2027-01-05', time:'00:00', end:'08:00', client_id:'50', client:'Pat Fakename', caregiver:'Kim Night', caregiver_id:'8' },
  { visit_id:'e', date:'2027-01-10', time:'20:00', end:'08:00', client_id:'50', client:'Pat Fakename', caregiver:'Kim Night', caregiver_id:'8' } ], '2027-01-04');
const realOff = P.officialFor(REAL.all, '50');
ok('the Sunday before: its overnight becomes Monday\'s carry-over, its day shift is left out', REAL.all.length === 5 && realOff[0].carry === true && realOff[0].day === 0 && realOff[0].start === 0 && realOff[0].end === H(8) && realOff[0].id === 'carry_a', realOff);
ok('the client\'s hours count only minutes inside the week (8 + 12 + 4 + 8 + 4)', REAL.clients[0].min === H(36), REAL.clients);
r = P.check(realOff, realOff, [], { aroundClock:false });
ok('an overnight split at midnight and a whole one never double up: no overlap, one drive for the split night', !texts(r, 'overlap').length && !texts(r, 'double').length && r.rows.find(x => x.name === 'Kim Night').nMin === H(24) && r.rows.find(x => x.name === 'Kim Night').trips === 2, [r.items, r.rows]);

/* a part-time client: only care that the official week has and the plan lost is a gap */
const PT = [S('p1', 0, 9, 13, 'Rosa Helper', '7'), S('p2', 2, 9, 13, 'Rosa Helper', '7')];
r = P.check(PT, PT, [], { aroundClock:false });
ok('a part-time week that matches has no gap warnings', r.items.length === 0, r.items);
plan = P.freshPlan(PT); plan.shifts[1].start = H(10);
r = P.check(plan.shifts, PT, [], { aroundClock:false });
ok('part-time: an hour of official care with no shift is named', texts(r, 'gap').join() === 'Care in the official schedule with no shift here: Wednesday 9 AM to 10 AM (1 h)', texts(r, 'gap'));
plan = P.freshPlan(PT); plan.shifts.push(S('x', 4, 9, 13, 'Rosa Helper', '7'));
r = P.check(plan.shifts, PT, [], { aroundClock:false });
ok('part-time: added care is not a gap', !texts(r, 'gap').length && r.changed.length === 1 && r.changed[0].gains.length === 1);

/* ── overlaps ── */
plan = P.freshPlan(OFF); plan.shifts.find(s => s.id === 'd3').end = H(21);
r = P.check(plan.shifts, OFF, [], { aroundClock:true });
ok('two shifts on at once is an overlap', texts(r, 'overlap').join() === 'Two shifts overlap: Thursday 8 PM to 9 PM', texts(r, 'overlap'));
plan = P.freshPlan(OFF); plan.shifts.push(S('x', 0, 10, 12, 'Rosa Helper', '7'));
r = P.check(plan.shifts, OFF, [], { aroundClock:true });
ok('the same person on two shifts at once is called out by name', texts(r, 'double').join() === 'Rosa Helper is on two shifts at once: Monday 10 AM to 12 PM', texts(r, 'double'));
ok('a doubled-up two hours is not counted twice in their hours', r.rows.find(x => x.name === 'Rosa Helper').nMin === H(60));

/* ── open shifts ── */
plan = P.freshPlan(OFF); const n = P.takeOff(plan, 'id:9');
r = P.check(plan.shifts, OFF, [], { aroundClock:true });
ok('taking a caregiver off opens every one of their shifts', n === 2 && texts(r, 'open').length === 2 && /^Open shift: Saturday 8 AM to 8 PM \(12 h\)$/.test(texts(r, 'open')[0]), texts(r, 'open'));
ok('open shifts are still covered time, so no gap', !texts(r, 'gap').length && P.hrs(r.openMin) === '24');
ok('the person taken off is on the list to hear from us, losing two stretches', r.changed.length === 1 && r.changed[0].name === 'Lee Weekend' && r.changed[0].losses.length === 2 && !r.changed[0].gains.length, r.changed);

/* ── long stretches ── */
plan = P.freshPlan(OFF); Object.assign(plan.shifts.find(s => s.id === 'n0'), { who:'Rosa Helper', who_id:'7' });
r = P.check(plan.shifts, OFF, [], { aroundClock:true });
ok('more than 16 hours in a row is a heads-up', /^Long stretch for Rosa Helper: 36 h in a row, Monday 8 AM to Tuesday 8 PM$/.test(texts(r, 'long')[0] || ''), texts(r, 'long'));
ok('exactly 16 hours in a row is fine', !texts(P.check([S('a', 0, 8, 16, 'Lee Weekend', '9'), S('b', 0, 16, 24, 'Lee Weekend', '9')], [], [], {}), 'long').length);
ok('back-to-back shifts are one drive in', P.check([S('a', 0, 8, 14, 'Lee Weekend', '9'), S('b', 0, 14, 20, 'Lee Weekend', '9')], [], [], {}).rows[0].trips === 1);

/* ── hours across ALL clients ── */
const ELSE = [ Object.assign(S('e1', 1, 8, 18, 'Lee Weekend', '9'), { client_id:'60', client:'Ned Testperson' }),
               Object.assign(S('e2', 2, 8, 18, 'Lee Weekend', '9'), { client_id:'60', client:'Ned Testperson' }),
               Object.assign(S('e3', 3, 8, 18, 'Lee Weekend', '9'), { client_id:'61', client:'Ada Madeup' }) ];
r = P.check(OFF, OFF, ELSE, { aroundClock:true });
let lee = r.rows.find(x => x.name === 'Lee Weekend');
ok('hours with other clients are added to the week', lee.nMin === H(24) && lee.otherMin === H(30) && lee.weekMin === H(54), lee);
ok('24 hours here is over 40 once the other clients are counted', /Lee Weekend is over 40 hours this week across all clients: 54 h \(24 h here, 30 h with other clients, 14 h overtime\)/.test(texts(r, 'over40').join(' | ')), texts(r, 'over40'));
r = P.check([S('a', 0, 8, 16, 'Lee Weekend', '9')], [], ELSE, {});
ok('38 hours across all clients is not overtime', !texts(r, 'over40').length && r.rows[0].weekMin === H(38));
r = P.check([S('a', 0, 8, 20, 'Lee Weekend', '9')], [], ELSE, {});
ok('42 hours across all clients is', /42 h \(12 h here, 30 h with other clients, 2 h overtime\)/.test(texts(r, 'over40')[0] || ''), texts(r, 'over40'));
r = P.check([S('a', 0, 8, 12, 'Kim Night', '8')], [], ELSE, {});
ok('someone else\'s hours with other clients are not counted for this person', r.rows[0].otherMin === 0);
r = P.check([S('a', 1, 16, 22, 'Lee Weekend', '9')], [], ELSE, {});
ok('a practice shift while they are with another client is a warning that names the client', texts(r, 'elsewhere').join() === 'Lee Weekend is already with another client (Ned Testperson): Tuesday 4 PM to 6 PM', texts(r, 'elsewhere'));
r = P.check([S('a', 1, 18, 28, 'Lee Weekend', '9')], [], ELSE, {});
ok('a shift right after another client\'s makes a long stretch, counting both', /^Long stretch for Lee Weekend: 20 h in a row, Tuesday 8 AM to Wednesday 4 AM \(counting other clients\)$/.test(texts(r, 'long')[0] || '') && !texts(r, 'elsewhere').length, r.items);
r = P.check([S('a', 5, 8, 12, 'Lee Weekend', '9')], [], [Object.assign(S('e9', 0, 0, 20, 'Lee Weekend', '9'), { client:'Ned Testperson' })], {});
ok('a long stretch that is only at another client is not this plan\'s news', !texts(r, 'long').length, texts(r, 'long'));
r = P.check([S('a', 0, 8, 20, 'Lee Weekend', '')], [], ELSE, {});
ok('a name with no AxisCare id is a different person from the id', r.rows[0].otherMin === 0);

/* ── who needs to hear from us ── */
plan = P.freshPlan(OFF);
Object.assign(plan.shifts.find(s => s.id === 'd0'), { who:'Kim Night', who_id:'8' });
Object.assign(plan.shifts.find(s => s.id === 'n0'), { who:'New Person', who_id:'' });
r = P.check(plan.shifts, OFF, [], { aroundClock:true });
const ch = Object.fromEntries(r.changed.map(x => [x.name, x]));
ok('everyone a change touches is listed, by name', r.changed.map(x => x.name).join() === 'Kim Night,New Person,Rosa Helper', r.changed.map(x => x.name));
ok('adds and loses, in words', P.when(...ch['Kim Night'].gains[0]) === 'Monday 8 AM to 8 PM' && P.when(...ch['Kim Night'].losses[0]) === 'Monday 8 PM to Tuesday 8 AM' && P.when(...ch['Rosa Helper'].losses[0]) === 'Monday 8 AM to 8 PM');
ok('a brand-new person only adds', ch['New Person'].gains.length === 1 && !ch['New Person'].losses.length && ch['New Person'].oMin === 0);
ok('status starts at Haven\'t asked yet', P.statusOf(plan, 'id:8') === 'no' && P.statusLabel('no') === "Haven't asked yet");
plan.told['id:8'] = 'wait'; plan.told['n:new person'] = 'yes'; plan.told['id:7'] = 'maybe';
ok('waiting and said yes are kept; anything else is not asked', P.statusOf(plan, 'id:8') === 'wait' && P.statusOf(plan, 'n:new person') === 'yes' && P.statusOf(plan, 'id:7') === 'no' && P.statusLabel('wait') === 'Asked, waiting for answer' && P.statusLabel('yes') === 'Caregiver approved');
ok('the same person by id or by typed name gets their own key', P.whoKey({ who:'Kim Night', who_id:'8' }) === 'id:8' && P.whoKey({ who:' New Person ' }) === 'n:new person' && P.whoKey({ who:'' }) === '');

/* ── what is saved ── */
const c = P.cleanPlan({ shifts:[Object.assign(S('b', 3, 8, 12, 'Rosa Helper', '7'), { client:'Pat Fakename', extra:1 }), S('a', 0, 20, 32, '', '')], told:{ 'id:7':'yes', 'id:8':'no', 'id:9':'nonsense' } });
ok('a saved plan keeps only shift fields, earliest first, and real statuses', JSON.stringify(c) === JSON.stringify({ shifts:[{ id:'a', day:0, start:1200, end:1920, who:'', who_id:'' }, { id:'b', day:3, start:480, end:720, who:'Rosa Helper', who_id:'7' }], told:{ 'id:7':'yes' } }), c);
ok('a plan is being worked on until someone says otherwise', P.stageOf({}) === 'working' && P.stageOf({ stage:'ready' }) === 'ready' && P.stageOf({ stage:'done' }) === 'done' && P.stageOf({ stage:'nonsense' }) === 'working' && P.stageLabel('working') === 'Being worked on' && P.stageLabel('ready') === 'Ready to put in AxisCare');
ok('notes are kept as typed, up to 4,000 letters', P.cleanNotes(' Start Jan 9.\r\nCall Kim. ') === ' Start Jan 9.\nCall Kim. ' && P.cleanNotes(null) === '' && P.cleanNotes('x'.repeat(5000)).length === 4000);
ok('the carry-over is never saved with a plan', P.cleanPlan({ shifts:OFF, told:{} }).shifts.length === 14);
ok('a week\'s fingerprint changes when a caregiver or a time changes, not when the order does', (() => { const a = P.signature(OFF), b = P.signature(OFF.slice().reverse()); const o2 = JSON.parse(JSON.stringify(OFF)); o2[0].who_id = '99'; return a === b && P.signature(o2) !== a; })());
ok('a plan shift finds the official visit it came from', P.officialOf({ id:'d3' }, OFF).id === 'd3' && P.officialOf({ id:'new1' }, OFF) === null);

console.log(pass, '/', pass + fail); process.exit(fail ? 1 : 0);
