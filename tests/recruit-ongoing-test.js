// 2026-12-17 (21-day rule) Recruit > Ongoing openings model (recruit-ongoing.js). Made-up clients and caregivers.  node tests/recruit-ongoing-test.js
require('../recruit-ongoing.js'); const R = globalThis.RON;
const res = []; const ck = (n, c, x) => res.push([n, !!c, c ? '' : JSON.stringify(x).slice(0, 500)]);
const base = Date.parse('2027-01-04T00:00:00Z');   // a Monday
const d = (w, dow) => new Date(base + (w * 7 + (dow + 6) % 7) * 864e5).toISOString().slice(0, 10);   // dow 0 = Sun
const v = (w, dow, cid, s, e, cg) => ({ date:d(w, dow), client_id:cid, client:'Client ' + cid, start:s + ':00 AM', end:e + ':00 AM', start24:String(s).padStart(2, '0') + ':00', end24:String(e).padStart(2, '0') + ':00', hours:e - s, caregiver_id:cg ? cg.id : null, caregiver:cg ? cg.n : null });
const P = { id:'p1', n:'Pat Prn' }, Q = { id:'p2', n:'Quinn Prn' }, A = { id:'r1', n:'Amy Reg' }, K = { id:'r2', n:'Kim Reg' };
const TODAY = d(0, 1);                                   // Monday 2027-01-04 = day 1; day 22 on = week 3 and later
const vs = [];
for(let w = 0; w < 5; w++){
  const far = w >= 3;
  for(const dow of [1, 2, 3, 4, 5]) vs.push(v(w, dow, 'A', 8, 12, far ? null : (w === 2 ? Q : P)));   // PRN week to week, schedule Unassigned
  vs.push(v(w, 6, 'B', 9, 11, null));                                                     // Sat, nobody ever
  vs.push(v(w, 2, 'C', 7, 10, w === 1 ? P : A));                                          // regular Amy, PRN covered one call-off
  vs.push(v(w, 0, 'D', 6, 9, far ? null : (w === 1 ? null : P)));                         // PRN some near weeks, nobody others
  vs.push(v(w, 4, 'K', 1, 4, far ? null : K));                                            // Kim works it, but schedule says Unassigned
  vs.push(v(w, 5, 'W', 5, 9, w === 4 ? null : A));                                        // regular Amy, one-time office swap in week 4
  vs.push(v(w, 3, 'X', 5, 9, w === 3 ? null : A));                                        // regular Amy, one-time swap in week 3
  vs.push(v(w, 6, 'F', 10, 12, P));                                                       // PRN took it on for good (on the schedule)
}
vs.push(v(2, 4, 'E', 5, 8, null));                                                        // one-time open shift
const M = R.model(vs, new Set(['p1', 'p2']), TODAY);
const row = id => ((M.clients.find(c => c.client_id === id) || {}).rows || [])[0];
const cA = M.clients.find(c => c.client_id === 'A');
ck('PRN week to week, open past day 21 = opening', cA && cA.rows.length === 1, M.clients);
ck('it says who covers it meanwhile, PRN marked', row('A') && row('A').status === 'held' && Object.keys(row('A').names).sort().join() === 'Pat Prn (PRN),Quinn Prn (PRN)', row('A'));
ck('Mon-Fri reads as one line "Mon to Fri"', cA && cA.rows[0].days === 'Mon to Fri', cA);
ck('hours a week = 4 h x 5 days', cA && cA.perWeek === 20, cA);
ck('nobody every week = opening, status open', row('B') && row('B').status === 'open', M.clients);
ck('a regular shift PRN covered once is NOT an opening', !row('C'), M.clients);
ck('PRN some weeks, nobody others = mixed', row('D') && row('D').status === 'mixed', row('D'));
ck('a regular person not on the repeating schedule still shows (fix: put them on it)', row('K') && row('K').status === 'held' && row('K').names['Kim Reg'] === 3, row('K'));
ck('one open week past day 21 (swap) is NOT an opening', !row('W') && !row('X'), M.clients.map(c => c.client_id));
ck('PRN who took it on for good is NOT an opening', !row('F'), M.clients);
ck('one-time shift listed apart', M.onceRows.length === 1 && M.onceRows[0].client_id === 'E' && !row('E'), M.onceRows);
ck('totals', M.totals.perWeek === 28 && M.totals.held === 23 && M.totals.gaps === 5 && M.totals.shifts === 8 && M.totals.clients === 4, M.totals);
ck('biggest need first', M.clients[0].client_id === 'A', M.clients.map(c => c.client_id));
ck('hire for: weekday mornings counted', M.when.morning && M.when.morning[1] === 4, M.when);
ck('only one week past day 21 read = nothing listed (cannot tell a swap)', R.model(vs.filter(x => x.date < d(4, 1)), new Set(), TODAY).clients.length === 0, null);
ck('day list: Mon, Wed', R.dayList([1, 3]) === 'Mon, Wed' && R.dayList([6, 0]) === 'Sat, Sun' && R.dayList([1, 2, 3, 5]) === 'Mon to Wed, Fri', [R.dayList([1, 3]), R.dayList([6, 0]), R.dayList([1, 2, 3, 5])]);
ck('empty input is safe', R.model([], new Set(), TODAY).clients.length === 0, null);
require('../onboarding-availability.js'); const O = globalThis.OAV;
ck('availability words', O.availWords({ mon:['morning'], tue:['morning'], wed:['morning'], sat:['evening', 'overnight'] }) === 'Mon to Wed mornings; Sat evenings, overnights', O.availWords({ mon:['morning'], tue:['morning'], wed:['morning'], sat:['evening', 'overnight'] }));
ck('hours type from the offer', O.hoursTypeOf({ o:{ classification:'part_time' } }, ['cg']) === 'Part time' && O.hoursTypeOf({ o:{ hours_type:'FULL_TIME' } }, ['cg']) === 'Full time' && O.hoursTypeOf({ o:{ classification:'part_time' } }, ['cna', 'prn']) === 'PRN' && O.hoursTypeOf({ o:{} }, ['cg']) === '', null);
let bad = 0; for(const [n, ok, x] of res){ console.log((ok ? 'ok   ' : 'FAIL ') + n + (ok ? '' : '  ' + x)); if(!ok) bad++; }
console.log((res.length - bad) + '/' + res.length); process.exit(bad ? 1 : 0);
