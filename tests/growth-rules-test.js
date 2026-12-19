/* node tests/growth-rules-test.js
   The Growth Scoreboard and Lost Hours rules (growth-rules.js, 2026-12-18). Every client, caregiver and number here is
   made up. Checks: what counts as a client hour (office time, removed visits, the Canceled Shift placeholder, unclocked
   visits in an ended week, verified times, live-ins kept apart), the goal line (562 to 1,000 by Jun 21-27 2027), the
   funnel (leads, home visits, new clients, added, lost, other = net), and the Lost Hours rule (a holiday dip or one-off
   cancellation never fires; a drop that stays fires once; extra holiday hours ending is not a drop; pause and end). */
const G = require('../growth-rules.js');
const R = [];
const ok = (n, c, d) => R.push([c ? 'PASS' : 'FAIL', n, c ? '' : JSON.stringify(d === undefined ? '' : d).slice(0, 400)]);

/* ---------- visits ---------- */
let vid = 0;
const cg = (f, l, id) => ({ id: id || ++vid, firstName: f, lastName: l });
const cl = (id, f, l) => ({ id, firstName: f, lastName: l });
function visit(o) {
  const day = o.day || '2027-03-01', s = o.s || '09:00', e = o.e || '13:00';
  const v = { id: ++vid, type: o.type || 'Hourly', removed: !!o.removed, client: o.client || cl(70, 'Pat', 'Fakename'),
    caregiver: o.cg === null ? null : (o.cg || cg('Rosa', 'Helper', 5)), service: o.service || { id: 1, code: 'PP - PC', description: 'Private pay personal care' },
    scheduledStartDate: day + 'T' + s + ':00-06:00', scheduledEndDate: (o.eday || day) + 'T' + e + ':00-06:00', verified: !!o.verified };
  if (o.clock !== false) { v.clockIn = { time: day + 'T' + (o.ci || s) + ':00-06:00' }; v.clockOut = { time: (o.eday || day) + 'T' + (o.co || e) + ':00-06:00' }; }
  if (o.act) { v.startDate = day + 'T' + o.act[0] + ':00-06:00'; v.endDate = day + 'T' + o.act[1] + ':00-06:00'; }
  return v;
}
ok('a clocked hourly visit counts its clocked time', G.visitHours(visit({ ci: '09:05', co: '13:05' }), true).hours === 4);
ok('office time ("Staff, Office") is not care', G.visitHours(visit({ client: cl(1, 'Office', 'Staff') }), true) === null);
ok('a removed visit is not counted', G.visitHours(visit({ removed: true }), true) === null);
ok('a visit with no caregiver is not counted', G.visitHours(visit({ cg: null }), true) === null);
ok('the Canceled Shift placeholder is not counted', G.visitHours(visit({ cg: cg('Canceled', 'Shift') }), true) === null);
ok('an ended week leaves out a visit nobody clocked or verified', G.visitHours(visit({ clock: false }), true) === null);
ok('this week counts the scheduled time of a visit still to come', G.visitHours(visit({ clock: false }), false).hours === 4);
ok('a verified visit counts AxisCare\'s own fixed times', G.visitHours(visit({ verified: true, ci: '09:00', co: '15:00', act: ['09:00', '13:30'] }), true).hours === 4.5);
const li = G.visitHours(visit({ type: 'Daily', s: '19:00', e: '19:00', eday: '2027-03-02', service: { code: 'Live-In ', description: 'Live-in' } }), true);
ok('a live-in (AxisCare Daily visit) is a live-in', li.live_in === true && li.hours === 24, li);
ok('a 20-hour visit is a live-in even without the Daily type', G.visitHours(visit({ s: '06:00', e: '02:00', eday: '2027-03-02' }), true).live_in === true);
ok('the name kept is first name and last initial only', G.visitHours(visit({}), true).name === 'Pat F.');

const wk = G.summarizeWeek([
  visit({ day: '2027-03-01' }), visit({ day: '2027-03-03' }), visit({ day: '2027-03-07', client: cl(71, 'Ned', 'Testperson'), s: '08:00', e: '10:30' }),
  visit({ day: '2027-03-02', client: cl(1, 'Office', 'Staff'), s: '08:00', e: '16:00' }),
  visit({ day: '2027-03-01', type: 'Daily', client: cl(72, 'Ada', 'Madeup'), s: '19:00', e: '19:00', eday: '2027-03-02' }),
  visit({ day: '2027-03-02', type: 'Daily', client: cl(72, 'Ada', 'Madeup'), s: '19:00', e: '19:00', eday: '2027-03-03' }),
  visit({ day: '2027-03-08' }),                                           // next Monday: another week
], '2027-03-01', true);
ok('the week adds hourly hours apart from live-in', wk.hourly === 10.5 && wk.live_in_days === 2 && wk.live_in_hours === 48, wk);
ok('each client keeps hourly hours and live-in days apart', wk.clients['70'].h === 8 && wk.clients['72'].d === 2 && wk.clients['72'].h === 0, wk.clients);
ok('a visit from another week is left out', !wk.clients['70'] || wk.visits === 5, wk.visits);

/* ---------- the goal ---------- */
const goal = G.goalOf({});
ok('the goal starts at 562 in the week of Dec 7 2026 (live-in days at 14 hours)', G.target('2026-12-07', goal) === 562);
ok('the goal reaches 1,000 in the week of Jun 21 2027 (the last full week of June)', G.target('2027-06-21', goal) === 1000 && G.target('2027-06-27', goal) === 1000);
ok('about +16 hours a week', goal.per_week === 15.6, goal.per_week);
ok('end of January checkpoint about 677', Math.abs(G.target('2027-01-25', goal) - 677) <= 5, G.target('2027-01-25', goal));
ok('end of March checkpoint about 815', Math.abs(G.target('2027-03-29', goal) - 815) <= 5, G.target('2027-03-29', goal));
ok('flat before the start and after the goal', G.target('2026-11-02', goal) === 562 && G.target('2027-09-06', goal) === 1000);
ok('Settings can change the goal and the count', G.goalOf({ growth_goal: { start_hours: 464, basis: 'hourly' } }).basis === 'hourly' && G.target('2026-12-07', G.goalOf({ growth_goal: { start_hours: 464 } })) === 464);
ok('a week number on each basis: a live-in day counts 14 hours, not the 24 worked', G.total({ hourly: 464.2, live_in_days: 7, live_in_hours: 167.8 }, 'all') === 562.2 && G.total({ hourly: 464.2, live_in_days: 7, live_in_hours: 167.8 }, 'hourly') === 464.2);
ok('a live-in client counts 14 hours a day in the moves too', G.LIVE_IN_DAY_HOURS === 14);
ok('a week starts on Monday (a Sunday belongs to the week before)', G.weekStart('2026-12-13') === '2026-12-07' && G.weekStart('2026-12-14') === '2026-12-14');

/* ---------- client moves ---------- */
// made-up weekly hours, Mondays from 2027-01-04. id: [hours per week]
function weeksOf(table, start, closedUntil) {
  const n = Math.max(...Object.values(table).map((a) => a.length));
  const out = [];
  for (let i = 0; i < n; i++) {
    const mon = G.addDays(start || '2027-01-04', 7 * i), clients = {};
    let h = 0;
    for (const [id, arr] of Object.entries(table)) if (arr[i] != null && arr[i] > 0) { clients[id] = { h: arr[i], d: 0, dh: 0, n: 'Client ' + id }; h += arr[i]; }
    out.push({ id: mon, week: mon, closed: !closedUntil || mon < closedUntil, hourly: h, live_in_days: 0, live_in_hours: 0, clients });
  }
  return out;
}
const T = {
  '10': [20, 20, 20, 20, 8, 20, 20],          // a holiday week that bounces back: never fires
  '11': [20, 21, 19, 20, 10, 10, 10],         // a real drop at week 4 that stays down: fires once
  '12': [10, 10, 10, 10, 0, 0, 0],            // care stops: paused (AxisCare still says Active)
  '13': [15, 15, 15, 15, 0, 0],               // care ends (AxisCare says Inactive)
  '14': [8, 9, 30, 30, 8, 8, 8],              // extra holiday hours, then back to usual: not a drop
  '15': [0, 0, 0, 0, 12, 20, 20],             // new client at week 4
  '16': [10, 10, 10, 10, 20, 20, 20],         // grew at week 4
  '17': [6, 6, 6, 6, 2, 6, 6],                // one-off cancellation: never fires
};
const W = weeksOf(T);
const st = { '13': 'Inactive', '12': 'Active' };
const at = (i) => G.movesAt(W, i, { statuses: st });
const kinds = (i) => Object.fromEntries(at(i).map((m) => [m.client_id, m.kind]));
ok('week 4: the right clients moved', JSON.stringify(kinds(4)) === JSON.stringify({ '11': 'dropped', '12': 'paused', '13': 'ended', '15': 'new', '16': 'grew' }) ||
  ['11', '12', '13', '15', '16'].every((k) => kinds(4)[k]) && Object.keys(kinds(4)).length === 5, kinds(4));
ok('a holiday week that bounces back never fires', !kinds(4)['10']);
ok('a one-off cancellation never fires', !kinds(4)['17']);
ok('extra holiday hours ending is not a drop', !kinds(4)['14'] && !kinds(5)['14']);
ok('two weeks of extra hours counts as growth when it happens (going back later is not an alert)', kinds(2)['14'] === 'grew', kinds(2));
ok('a drop is counted once, in its first week', !kinds(5)['11'] && !kinds(6)['11']);
const d11 = at(4).find((m) => m.client_id === '11');
ok('the size of the drop is normal minus the new level', d11.normal === 20 && d11.level === 10 && d11.hours === 10, d11);
ok('ended counts all of their normal hours', at(4).find((m) => m.client_id === '13').hours === 15);
ok('a new client adds their full week (the larger of the first two)', at(4).find((m) => m.client_id === '15').hours === 20);
ok('growth adds the new level over normal', at(4).find((m) => m.client_id === '16').hours === 10);
ok('a client with too little history is not judged', G.movesAt(W, 1, { statuses: st }).length === 0);

/* the last week with no week after it yet: a low week waits for next week's schedule, unless the client ended */
const W2 = weeksOf({ '20': [12, 12, 12, 12, 2], '21': [9, 9, 9, 9, 0] });
ok('a low last week waits for next week before firing', G.movesAt(W2, 4, {}).length === 0);
ok('...but an ended client fires right away', G.movesAt(W2, 4, { statuses: { '21': 'Deceased' } }).map((m) => m.kind).join() === 'ended');
ok('Hospitalized is a pause, not an end', G.statusKind('Hospitalized') === 'paused' && G.statusKind('Family Providing Care') === 'ended' && G.statusKind('Active') === 'active');

/* ---------- alerts ---------- */
// last ended week = index 4 (Feb 1); this week = index 5 (Feb 8), today Wed Feb 10 2027
const today = '2027-02-10';
const A = G.newAlerts(W, [], { statuses: st, today });
ok('alerts: one for each drop, pause and end, none for growth or new', A.map((a) => a.client_id).sort().join() === '11,12,13', A.map((a) => a.client_id));
ok('each alert names the client, the drop and a save step, for Mary', A.every((a) => a.text && a.save_step && a.for_whom === 'Mary' && a.task_made_at === null && /^lh_\d+_2027-02-01$/.test(a.id)), A[0]);
ok('the alert text says the size of the drop', A.find((a) => a.client_id === '11').text === 'Client 11: hours dropped, 20 hours a week down to 10 (10 hours lost a week).', A.find((a) => a.client_id === '11').text);
ok('an alert already raised is not raised again', G.newAlerts(W, A, { statuses: st, today }).length === 0);
ok('...even a week later', G.newAlerts(W, A, { statuses: st, today: '2027-02-17' }).length === 0);
ok('save steps: call the family, offer a different schedule', /Call the family/.test(G.saveStep({ kind: 'dropped' })) && /different schedule/.test(G.saveStep({ kind: 'dropped' })) && /start again/.test(G.saveStep({ kind: 'paused' })));

/* ---------- leads and home visits ---------- */
const leads = [
  { id: 'L1', created_at: '2027-02-01T15:00:00Z', assessment_at: 'Thursday, February 4, 2027 10:00 AM' },
  { id: 'L2', created_at: '2027-02-08T05:30:00Z' },                      // Sunday Feb 7 11:30 PM Central: the week before
  { id: 'L3', created_at: '2027-02-03T15:00:00Z', spam: true },
  { id: 'L4', created_at: '2027-02-03T15:00:00Z', duplicate_of: 'L1' },
  { id: 'L5', created_at: '2027-01-20T15:00:00Z', assessment_at: 'Friday, February 12, 2027 1:00 PM' },   // booked, not held yet
];
const asm = [{ id: 'a1', lead_id: 'L1', visit_date: '2027-02-04' }, { id: 'a2', lead_id: 'L9', visit_date: '2027-02-05' }];
ok('new leads: created that week (Central), not spam or a duplicate', G.countLeads(leads, '2027-02-01') === 2, G.countLeads(leads, '2027-02-01'));
ok('a home visit counts once per lead (record and booking)', G.countHomeVisits(leads, asm, '2027-02-01', today) === 2, G.countHomeVisits(leads, asm, '2027-02-01', today));
ok('a home visit booked for later this week is not held yet', G.countHomeVisits(leads, [], '2027-02-08', today) === 0);
ok('the Hub\'s written dates are read', G.dayOf('Thursday, December 10, 2026 10:00 AM') === '2026-12-10' && G.dayOf('2026-12-14T03:00:00Z') === '2026-12-13');

/* ---------- the scoreboard ---------- */
const SB = G.scoreboard({ weeks: W, settings: {}, leads, assessments: asm, statuses: st, today });
const r4 = SB.rows[4];
ok('one row per week', SB.rows.length === W.length);
ok('the funnel: added and lost from the moves', r4.added === 30 && r4.lost === 35 && r4.starts === 1, r4);
ok('added minus lost plus other is the net change, every week', SB.rows.every((r) => r.net == null || Math.abs(r.added - r.lost + r.other - r.net) < 0.05), SB.rows.map((r) => [r.added, r.lost, r.other, r.net]));
ok('this week is marked', SB.rows[5].current === true && SB.rows[4].current === false);
ok('ahead or behind the goal', r4.vs_goal === r4.total - r4.target);
ok('leads and home visits land in their week', r4.leads === 2 && r4.home_visits === 2, [r4.leads, r4.home_visits]);

/* ---------- the team hours bonus (Samantha 2026-12-19) ---------- */
{
  const goal = G.goalOf({}), tb = G.teamBonusOf({});
  ok('team bonus: six checkpoints on the goal line, 672 to 1,000', tb.checkpoints.map((c) => G.target(c.week, goal)).join(',') === '672,734,812,875,937,1000');
  ok('team bonus: amounts 250 250 500 250 250 1000, $2,500 each in all', tb.checkpoints.map((c) => c.amount).join(',') === '250,250,500,250,250,1000');
  ok('team bonus: starts Jan 1 2027 by itself, big goal 1,500', tb.start === '2027-01-01' && tb.big_goal === 1500);
  ok('team bonus: no email address is kept in this published file (the server holds the list)', tb.email_to.length === 0 && !/@mo-care\.com/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'growth-rules.js'), 'utf8')));
  const wk = (week, hourly, days, closed = true) => ({ week, hourly, live_in_days: days, closed });
  // Jan 25 week: 580 hourly + 7 x 14 = 678 >= 672
  const wJan = [wk('2027-01-25', 580, 7)];
  ok('not judged before the Tuesday after the week', G.judgeCheckpoints(wJan, goal, tb, [], '2027-02-01', 'T').length === 0);
  const j1 = G.judgeCheckpoints(wJan, goal, tb, [], '2027-02-02', 'T1');
  ok('judged on the Tuesday: reached and earned', j1.length === 1 && j1[0].reached && j1[0].earned && j1[0].total === 678 && j1[0].amount === 250, j1);
  ok('decided once: never judged again', G.judgeCheckpoints(wJan, goal, tb, j1, '2027-02-03', 'T').length === 0);
  ok('a week not read as ended is never guessed', G.judgeCheckpoints([wk('2027-01-25', 900, 7, false)], goal, tb, [], '2027-02-02', 'T').length === 0);
  ok('nothing before the start date', G.judgeCheckpoints(wJan, goal, G.teamBonusOf({ team_bonus: { start: '2027-03-01' } }), [], '2027-02-02', 'T').length === 0);
  // paid when reached, early or late (her word 12-19)
  const early = G.judgeCheckpoints([wk('2027-01-11', 580, 7)], goal, tb, [], '2027-01-19', 'T');
  ok('reached early: paid that week, 2 weeks early', early.length === 1 && early[0].id === 'cp_2027-01-25' && early[0].reached_week === '2027-01-11' && early[0].pace === 2, early);
  const notYet = G.judgeCheckpoints([...wJan, wk('2027-02-22', 600, 7)], goal, tb, j1, '2027-03-02', 'T2');
  ok('not reached yet (698 < 734): nothing saved, it stays open', notYet.length === 0, notYet);
  const late = G.judgeCheckpoints([wk('2027-02-22', 600, 7), wk('2027-03-08', 640, 7)], goal, tb, j1, '2027-03-16', 'T3');
  ok('reached late: paid when hit, 2 weeks behind schedule', late.length === 1 && late[0].id === 'cp_2027-02-22' && late[0].reached_week === '2027-03-08' && late[0].pace === -2 && G.paceWords(-2) === '2 weeks behind schedule', late);
  const dip = G.judgeCheckpoints([wk('2027-02-01', 560, 7), wk('2027-02-08', 590, 7)], goal, tb, j1, '2027-02-16', 'T');
  ok('a dip and a climb back to a number already paid pays nothing new', dip.length === 0, dip);
  const jump = G.judgeCheckpoints([wk('2027-03-29', 722, 7)], goal, tb, j1, '2027-04-06', 'T4');
  const feb = jump.find((r) => r.id === 'cp_2027-02-22'), mar = jump.find((r) => r.id === 'cp_2027-03-29');
  ok('one week that reaches two numbers earns both, each once', jump.length === 2 && feb && mar && feb.pace === -5 && mar.pace === 0, jump);
  ok('weeks before the start never count', G.judgeCheckpoints([wk('2026-12-28', 700, 7)], goal, tb, [], '2027-01-12', 'T').length === 0);
  const lad = G.checkpointLadder(goal, tb, j1, '2027-03-10');
  ok('ladder: earned, then next (behind schedule), then ahead', lad.map((c) => c.state).join(',') === 'earned,next,ahead,ahead,ahead,ahead' && lad[1].late && lad[1].weeks_late === 1 && !lad[2].late && lad[0].pace_words === 'right on time', lad.slice(0, 3));
  ok('pace words', G.paceWords(0) === 'right on time' && G.paceWords(1) === '1 week early' && G.paceWords(-3) === '3 weeks behind schedule');
  const w = G.checkpointWords(j1[0], tb, goal);
  ok('words: a team bonus, both names, the live-in rule, the next stop', /team bonus/i.test(w.pay) && /Krystal and Mary/.test(w.subject) && /14 hours, never the 24/.test(w.count) && /734 hours/.test(w.next) && /right on time/.test(w.lead), w);
  ok('words: a late one says behind schedule', /2 weeks behind schedule/.test(G.checkpointWords(late[0], tb, goal).lead));
  const all = Object.values(w).join(' ') + Object.values(G.checkpointWords(feb, tb, goal)).join(' ');
  ok('words: no em dashes, no sentence starts with "And"', !/—/.test(all) && !/(^|[.!?]\s+)And\b/.test(all));
}

/* ---------- words ---------- */
const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'growth-rules.js'), 'utf8');
const said = [G.saveStep({ kind: 'dropped' }), G.saveStep({ kind: 'paused' }), G.saveStep({ kind: 'ended' }), A.map((a) => a.text).join(' ')].join(' ');
ok('no em dashes in what people read', !/—/.test(said) && !/—/.test(src));
ok('no sentence starts with "And"', !/(^|[.!?]\s+)And\b/.test(said));
ok('never the phrase plain language', !/plain language/i.test(said + src));

for (const [s, n, d] of R) console.log(s, '·', n, s === 'PASS' ? '' : d);
const pass = R.filter((r) => r[0] === 'PASS').length;
console.log(`growth-rules: ${pass} passed, ${R.length - pass} failed`);
process.exit(pass === R.length ? 0 : 1);
