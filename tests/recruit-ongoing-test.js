// 2026-12-16 Recruit > Ongoing openings model (recruit-ongoing.js). Made-up clients and caregivers.  node tests/recruit-ongoing-test.js
require('../recruit-ongoing.js'); const R = globalThis.RON;
const res = []; const ck = (n, c, x) => res.push([n, !!c, c ? '' : JSON.stringify(x).slice(0, 500)]);
const base = Date.parse('2027-01-04T00:00:00Z');   // a Monday
const d = (w, dow) => new Date(base + (w * 7 + (dow + 6) % 7) * 864e5).toISOString().slice(0, 10);   // dow 0 = Sun
const v = (w, dow, cid, s, e, cg) => ({ date:d(w, dow), client_id:cid, client:'Client ' + cid, start:s + ':00 AM', end:e + ':00 AM', start24:String(s).padStart(2, '0') + ':00', end24:String(e).padStart(2, '0') + ':00', hours:e - s, caregiver_id:cg ? cg.id : null, caregiver:cg ? cg.n : null });
const P = { id:'p1', n:'Pat Prn' }, Q = { id:'p2', n:'Quinn Prn' }, A = { id:'r1', n:'Amy Reg' };
const vs = [];
for(let w = 0; w < 4; w++){
  for(const dow of [1, 2, 3, 4, 5]) vs.push(v(w, dow, 'A', 8, 12, w === 3 ? Q : P));      // Mon-Fri 8-12, PRN every week
  vs.push(v(w, 6, 'B', 9, 11, null));                                                     // Sat 9-11, nobody, every week
  vs.push(v(w, 2, 'C', 7, 10, w === 1 ? P : A));                                          // Tue 7-10, regular, PRN covered one call-off
  vs.push(v(w, 0, 'D', 6, 9, w % 2 ? null : P));                                          // Sun 6-9, PRN some weeks, nobody others
}
vs.push(v(2, 4, 'E', 5, 8, P));                                                           // one-time
const M = R.model(vs, new Set(['p1', 'p2']));
const cA = M.clients.find(c => c.client_id === 'A');
ck('PRN every week is an ongoing opening', cA && cA.rows.length === 1 && cA.rows[0].status === 'prn', M.clients);
ck('Mon-Fri reads as one line "Mon to Fri"', cA && cA.rows[0].days === 'Mon to Fri', cA);
ck('hours a week = 4 h x 5 days', cA && cA.perWeek === 20, cA);
ck('every PRN person on it is named', cA && Object.keys(cA.rows[0].prnNames).sort().join() === 'Pat Prn,Quinn Prn', cA);
ck('nobody every week is an opening, status open', (M.clients.find(c => c.client_id === 'B') || {}).rows?.[0]?.status === 'open', M.clients);
ck('a regular caregiver\'s shift PRN covered once is NOT an opening', !M.clients.some(c => c.client_id === 'C'), M.clients);
ck('PRN some weeks, nobody others = mixed', (M.clients.find(c => c.client_id === 'D') || {}).rows?.[0]?.status === 'mixed', M.clients);
ck('one-time shift listed apart', M.onceRows.length === 1 && M.onceRows[0].client_id === 'E' && !M.clients.some(c => c.client_id === 'E'), M.onceRows);
ck('totals', M.totals.perWeek === 25 && M.totals.prn === 20 && M.totals.open === 5 && M.totals.shifts === 7 && M.totals.clients === 3, M.totals);
ck('biggest need first', M.clients[0].client_id === 'A', M.clients.map(c => c.client_id));
ck('hire for: weekday mornings counted', M.when.morning && M.when.morning[1] === 4, M.when);
ck('nobody on the PRN list = everyone regular, no openings but open ones', R.model(vs, new Set()).clients.every(c => c.rows.every(r => r.status === 'open')), null);
ck('day list: Mon, Wed', R.dayList([1, 3]) === 'Mon, Wed' && R.dayList([6, 0]) === 'Sat, Sun' && R.dayList([1, 2, 3, 5]) === 'Mon to Wed, Fri', [R.dayList([1, 3]), R.dayList([6, 0]), R.dayList([1, 2, 3, 5])]);
ck('empty input is safe', R.model([], new Set()).clients.length === 0, null);
require('../onboarding-availability.js'); const O = globalThis.OAV;
ck('availability words', O.availWords({ mon:['morning'], tue:['morning'], wed:['morning'], sat:['evening', 'overnight'] }) === 'Mon to Wed mornings; Sat evenings, overnights', O.availWords({ mon:['morning'], tue:['morning'], wed:['morning'], sat:['evening', 'overnight'] }));
ck('hours type from the offer', O.hoursTypeOf({ o:{ classification:'part_time' } }, ['cg']) === 'Part time' && O.hoursTypeOf({ o:{ hours_type:'FULL_TIME' } }, ['cg']) === 'Full time' && O.hoursTypeOf({ o:{ classification:'part_time' } }, ['cna', 'prn']) === 'PRN' && O.hoursTypeOf({ o:{} }, ['cg']) === '', null);
let bad = 0; for(const [n, ok, x] of res){ console.log((ok ? 'ok   ' : 'FAIL ') + n + (ok ? '' : '  ' + x)); if(!ok) bad++; }
console.log((res.length - bad) + '/' + res.length); process.exit(bad ? 1 : 0);
