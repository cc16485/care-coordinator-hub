// 2026-12-18 Capacity board model (capacity-board.js). Made-up caregivers, clients and towns only.  node tests/capacity-board-test.js
require('../capacity-board.js'); const C = globalThis.CAP;
const res = []; const ck = (n, c, x) => res.push([n, !!c, c ? '' : JSON.stringify(x).slice(0, 600)]);

const TODAY = '2027-01-06';                      // a Wednesday: this week = Jan 4 to 10, next week = Jan 11 to 17
const W = C.weeksFrom(TODAY);
ck('weeks run Monday to Sunday', W.thisStart === '2027-01-04' && W.thisEnd === '2027-01-10' && W.nextStart === '2027-01-11' && W.nextEnd === '2027-01-17', W);
ck('a Sunday belongs to the week that started the Monday before', C.weeksFrom('2027-01-10').thisStart === '2027-01-04', C.weeksFrom('2027-01-10'));

ck('level: highest Level class wins', C.levelOf(['Level 1', 'Level 3 (complex care)']) === 3 && C.levelOf(['Personal Care']) === 2 && C.levelOf(['Driver']) === null, 0);
const wk = { mon:['morning'], tue:['morning', 'afternoon'], wed:[], thu:['evening'], fri:[], sat:['morning'], sun:[] };
const tf = C.timesFrom(wk);
ck('times of day from the days and times they said', tf.days && tf.evenings && !tf.overnights && tf.weekends, tf);
ck('no days on file = unknown, not "no times"', C.timesFrom({ mon:[], tue:[] }) === null, 0);

const cg = (id, first, classes, city, active = true) => ({ id, first, last:'Example', classes, city, active });
const caregivers = [
  cg('1', 'Ana', ['Level 3'], 'Ozark'),
  cg('2', 'Bea', ['Level 2'], 'Springfield'),
  cg('3', 'Cal', ['Level 1'], 'Nixa'),
  cg('4', 'Dee', ['PRN TEAM - CAREGIVER', 'Level 2'], 'Springfield'),   // PRN class: never room
  cg('5', 'Eve', ['Level 2'], 'Springfield'),                           // no hours wanted on file
  cg('6', 'Fay', ['Level 1'], 'Republic', false),                       // inactive: left out
  cg('7', 'Gus', ['Level 1'], 'Nixa'),                                  // over what they want
];
const day = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const all = b => Object.fromEntries(day.map(d => [d, b]));
const avail = [
  { axiscare_id:'1', target_hours:40, updated_at:'2026-12-01T10:00:00Z', windows:all(['morning', 'afternoon', 'evening']) },
  { axiscare_id:'2', target_hours:30, updated_at:'2026-11-20T10:00:00Z', windows:{ mon:['morning'], tue:['morning'], wed:['morning'], thu:['morning'], fri:['morning'], sat:[], sun:[] } },
  { axiscare_id:'3', target_hours:20, updated_at:'2026-11-02T10:00:00Z', windows:{ mon:[], tue:[], wed:[], thu:[], fri:[], sat:['morning'], sun:['morning'] } },
  { axiscare_id:'4', target_hours:20, updated_at:'2026-11-02T10:00:00Z', windows:all(['morning']) },
  { axiscare_id:'7', target_hours:10, updated_at:'2026-10-02T10:00:00Z', windows:all(['morning']) },
];
const clients = [{ id:'A', classes:['Level 3'], city:'Ozark' }, { id:'B', classes:['Level 2'], city:'Springfield' }, { id:'D', classes:['Level 1'], city:'Nixa' }, { id:'E', classes:[], city:'' }];
const vis = (date, cid, cgid, hours) => ({ date, client_id:cid, caregiver_id:cgid, hours });
const visits = [
  vis('2027-01-06', 'A', '1', 8), vis('2027-01-07', 'A', '1', 8),       // this week (from today)
  vis('2027-01-11', 'A', '1', 8), vis('2027-01-12', 'A', '1', 8), vis('2027-01-13', 'A', '1', 8), vis('2027-01-14', 'A', '1', 8),   // Ana next week 32 of 40
  vis('2027-01-11', 'B', '2', 10),                                       // Bea next week 10 of 30
  vis('2027-01-12', 'B', '4', 6),                                        // PRN Dee picks up
  vis('2027-01-13', 'D', '7', 14),                                       // Gus 14 of 10: 4 over
  vis('2027-01-15', 'B', null, 5), vis('2027-01-16', 'E', null, 3),      // open next week: 8 h (5 at Level 2, 3 level not set)
  vis('2027-01-20', 'B', null, 9),                                       // the week after: not next week
];
/* the regular weekly need (Ongoing openings rows): Level 3 Mon to Fri evenings 4 h, Level 2 Sat mornings 6 h, Level 1 weekday mornings 10 h */
const need = [
  { client_id:'A', dows:[1, 2, 3, 4, 5], hours:4, band:'evening' },
  { client_id:'B', dows:[6], hours:6, band:'morning' },
  { client_id:'D', dows:[1, 3], hours:5, band:'morning' },
];
const M = C.model({ visits, today:TODAY, caregivers, avail, clients, prnIds:new Set(), need });
const P = id => M.people.find(p => p.id === id);
ck('only active caregivers', M.people.length === 6 && !P('6'), M.people.map(p => p.id));
ck('this week counts from today on', P('1').thisWk === 16, P('1'));
ck('next week Monday to Sunday', P('1').nextWk === 32 && P('2').nextWk === 10, [P('1'), P('2')]);
ck('room = wanted minus next week', P('1').room === 8 && P('2').room === 20 && P('3').room === 20, [P('1').room, P('2').room, P('3').room]);
ck('PRN shown but never counted as room', P('4').prn && P('4').room === null && P('4').nextWk === 6, P('4'));
ck('no hours on file: room unknown, not zero', P('5').want === null && P('5').room === null, P('5'));
ck('over what they want: room 0, 4 over', P('7').room === 0 && P('7').over === 4, P('7'));
ck('wanted hours keep the date they said it', P('2').wantAt === '2026-11-20', P('2'));
ck('town and level from AxisCare', P('1').town === 'Ozark' && P('1').level === 3, P('1'));
const t = M.totals;
ck('room by level (PRN, unknown left out)', t.roomBy[3] === 8 && t.roomBy[2] === 20 && t.roomBy[1] === 20 && t.room === 48, t);
ck('counts: 1 PRN, 1 with no hours on file', t.prn === 1 && t.unknown === 1, t);
ck('open visits next week = 8 h, split by client level', t.openNext === 8 && t.openNextBy[2] === 5 && t.openNextBy.none === 3, t);
ck('need by level a week', M.need.byLevel[3] === 20 && M.need.byLevel[2] === 6 && M.need.byLevel[1] === 10 && M.need.total === 36, M.need);
ck('need by time of day: Saturday is weekends', M.need.byTime.evenings === 20 && M.need.byTime.weekends === 6 && M.need.byTime.days === 10, M.need.byTime);
ck('need by town', M.need.byTown.Ozark === 20 && M.need.byTown.Springfield === 6, M.need.byTown);
/* Level 3 need 20 vs Level 3 room 8 -> short 12; Level 2 need 6 from Level 2 room 20 -> fine; Level 1 need 10 from Level 1 room 20 -> fine */
ck('shortfall: Level 3 short 12 h, others covered', M.short[3] === 12 && M.short[2] === 0 && M.short[1] === 0, M.short);
ck('hire advice names the level and the time', M.hire.length === 1 && M.hire[0].level === 3 && M.hire[0].hours === 12 && M.hire[0].when[0] === 'evenings', M.hire);
ck('time of day short: evenings 20 h open, room from evening caregivers 8 h', M.timeShort.some(x => x.time === 'evenings' && x.need === 20 && x.room === 8 && x.short === 12), M.timeShort);

/* "that level and up": a Level 2 shortfall uses spare Level 3 room before saying hire */
const M2 = C.model({ visits:[], today:TODAY, caregivers:[cg('1', 'Ana', ['Level 3'], 'Ozark')], avail:[{ axiscare_id:'1', target_hours:30, windows:all(['morning']) }], clients, prnIds:[], need:[{ client_id:'B', dows:[1, 2], hours:10, band:'morning' }] });
ck('Level 3 room covers a Level 2 need', M2.short[2] === 0 && !M2.hire.length, M2.short);
const M3 = C.model({ visits:[], today:TODAY, caregivers:[cg('3', 'Cal', ['Level 1'], 'Nixa')], avail:[{ axiscare_id:'3', target_hours:40, windows:all(['morning']) }], clients, prnIds:[], need:[{ client_id:'B', dows:[1, 2, 3], hours:10, band:'morning' }] });
ck('Level 1 room never covers a Level 2 need: hire Level 2, full time', M3.short[2] === 30 && M3.hire[0].level === 2 && M3.hire[0].ft, M3.hire);
const M4 = C.model({ visits:[], today:TODAY, caregivers, avail, clients, prnIds:['3'], need:[] });
ck('PRN from the PRN Teams list too', M4.people.find(p => p.id === '3').prn && M4.people.find(p => p.id === '3').room === null, 0);

/* the quick check */
const q1 = C.canStaff(M.people, { hours:20, level:1, time:'any' });
ck('20 h, Level 1, any time: Bea or Cal alone', q1.answer === 'one' && q1.one.room === 20, q1);
const q2 = C.canStaff(M.people, { hours:20, level:3, time:'any' });
ck('20 h at Level 3: only Ana, 8 h, short 12', q2.answer === 'short' && q2.total === 8 && q2.missing === 12, q2);
const q3 = C.canStaff(M.people, { hours:25, level:2, time:'days' });
ck('25 h Level 2 weekday days: split Bea 20 + Ana 8', q3.answer === 'split' && q3.pick.map(p => p.id).join() === '2,1', q3.pick);
const q4 = C.canStaff(M.people, { hours:10, level:1, time:'weekends' });
ck('weekends: only those who said Saturday or Sunday (Cal, Ana)', q4.fits.map(p => p.id).sort().join() === '1,3', q4.fits);
const q5 = C.canStaff(M.people, { hours:5, level:1, time:'any', town:'Nixa' });
ck('town narrows it: Nixa = Cal', q5.fits.map(p => p.id).join() === '3', q5.fits);
ck('PRN never offered by the check', !C.canStaff(M.people, { hours:1, level:1, time:'any' }).fits.some(p => p.prn), 0);

/* the switch */
ck('off unless ops_settings.capacity_board_live is true', !C.live({}) && !C.live({ capacity_board_live:'yes' }) && C.live({ capacity_board_live:true }), 0);

/* no em dashes or "plain language" in the words people see */
const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'capacity-board.js'), 'utf8');
ck('no em dashes', !src.includes('\u2014'), 0);
ck('never the phrase "plain language"', !/plain language/i.test(src), 0);

for(const [n, ok, x] of res) console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '  ' + x));
const f = res.filter(r => !r[1]).length; console.log(`${res.length - f} / ${res.length}`); if(f) process.exit(1);
