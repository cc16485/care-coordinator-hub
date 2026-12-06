/* First 90 rules (first90-tab.js, phase 1, read only). node tests/first90-test.js */
'use strict';
const assert = require('assert');
const TK = require('../first90-talk.js');
const F = require('../first90-tab.js');
const today = '2026-12-05';
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const v = (cg, date, client, o) => Object.assign({ caregiver_id: cg, date, time: '08:00', end: '12:00', client, clock_in: date < today ? '08:01' : null, clock_out: date < today ? '12:00' : null }, o || {});
const base = (visits, extra) => Object.assign({ today, visits, avail: [], overlay: [], profiles: {}, prn: [], chk: {} }, extra || {});
const cg = (id, start, o) => Object.assign({ id, first: 'Pat', last: 'Lee', axiscare_id: id, active: true, approved_to_work_at: start + 'T09:00:00Z', phone: '4175550100' }, o || {});

t('cohort: active, approved in the last 168 days, never the ended or not hired', () => {
  const r = [cg('1', '2026-11-01'), cg('2', '2026-05-01'), cg('3', '2026-11-01', { ended_at: '2026-11-20' }), cg('4', '2026-11-01', { not_hired: true }),
    cg('5', '2026-11-01', { active: false }), cg('6', '2026-11-01', { axiscare_id: '' }), cg('8', '2026-11-01', { first: 'Canceled', last: 'Shift' }), cg('7', '', { approved_to_work_at: null, hire_date: '2026-10-01' })];
  assert.deepStrictEqual(F.cohort(r, today).map((c) => c.id), ['1', '7']);
});
t('waiting: no shifts at all, days waiting counts from approval', () => {
  const p = F.person(cg('1', '2026-11-27'), base([]));
  assert.strictEqual(p.stage, 'wait'); assert.strictEqual(p.waited, 8); assert.strictEqual(p.day, null);
});
t('getting started: a shift scheduled, none completed', () => {
  const p = F.person(cg('1', '2026-11-27'), base([v('1', '2026-12-08', 'Carol H')]));
  assert.strictEqual(p.stage, 'start'); assert.strictEqual(p.next.date, '2026-12-08');
});
t('two clocks: waited stops at the first completed shift, day counts from it', () => {
  const p = F.person(cg('1', '2026-11-10'), base([v('1', '2026-11-15', 'Carol H'), v('1', '2026-11-20', 'Carol H'), v('1', '2026-12-09', 'Carol H')]));
  assert.strictEqual(p.waited, 5); assert.strictEqual(p.day, 20); assert.strictEqual(p.stage, 'rhythm');
});
t('approval saved after they already worked: waited is 0, never negative', () => {
  const p = F.person(cg('1', '2026-11-20'), base([v('1', '2026-11-08', 'A'), v('1', '2026-12-08', 'A')]));
  assert.strictEqual(p.waited, 0); assert.strictEqual(p.day, 27);
});
t('a visit with no clock-in is not a completed shift', () => {
  const p = F.person(cg('1', '2026-11-10'), base([v('1', '2026-11-15', 'Carol H', { clock_in: null, clock_out: null })]));
  assert.strictEqual(p.first, null); assert.strictEqual(p.stage, 'wait');
});
t('settling in after day 30, graduated after day 90', () => {
  assert.strictEqual(F.person(cg('1', '2026-10-01'), base([v('1', '2026-10-20', 'A'), v('1', '2026-12-10', 'A')])).stage, 'settle');
  assert.strictEqual(F.person(cg('1', '2026-08-01'), base([v('1', '2026-08-10', 'A'), v('1', '2026-12-10', 'A')])).stage, 'graduated');
});
t('never worked stays in First 90 past 90 days', () => {
  const p = F.person(cg('1', '2026-08-20'), base([]));
  assert.strictEqual(p.stage, 'wait'); assert.ok(p.waited > 90);
  assert.ok(p.why.some((w) => w[0] === 'still'));
});
t('lost client: working with nothing in the next 14 days', () => {
  const p = F.person(cg('1', '2026-11-01'), base([v('1', '2026-11-05', 'A'), v('1', '2026-11-30', 'A')]));
  assert.ok(p.why.some((w) => w[0] === 'lost')); assert.strictEqual(F.action(p, today).label, 'Find a new client in AxisCare');
});
t('PRN: never flagged for hours or for an empty schedule', () => {
  const ctx = base([v('1', '2026-11-05', 'A')], { prn: [{ axiscare_caregiver_id: '1', track: 'prn_team' }], avail: [{ axiscare_id: '1', target_hours: 30, updated_at: '2026-12-01' }] });
  const p = F.person(cg('1', '2026-11-01'), ctx);
  assert.strictEqual(p.prn, true); assert.deepStrictEqual(p.why, []);
});
t('wants more hours: under 75% of what they asked for, after their first week', () => {
  const visits = [v('1', '2026-11-05', 'A'), v('1', '2026-12-06', 'A')];
  const p = F.person(cg('1', '2026-11-01'), base(visits, { avail: [{ axiscare_id: '1', target_hours: 30, updated_at: '2026-12-01' }] }));
  assert.strictEqual(p.sched7, 4); assert.ok(p.why.some((w) => w[0] === 'hours'));
});
t('waiting 14+ days with availability not confirmed lately asks for a call', () => {
  const p = F.person(cg('1', '2026-11-15'), base([], { avail: [{ axiscare_id: '1', target_hours: 20, updated_at: '2026-11-10' }] }));
  assert.ok(p.why.some((w) => w[0] === 'avail')); assert.strictEqual(F.action(p, today).label, 'Confirm availability'); assert.strictEqual(F.action(p, today).talk, 'waiting');
  const ok = F.person(cg('1', '2026-11-15'), base([], { avail: [{ axiscare_id: '1', target_hours: 20, updated_at: '2026-12-02' }] }));
  assert.ok(!ok.why.some((w) => w[0] === 'avail'));
});
t('check-in answers from the existing program: a concern needs attention first', () => {
  const chk = { people: [{ axiscare_id: '1', checkins: [{ id: 'x', label: 'First shift', sent_at: '2026-11-16', reply: { at: '2026-11-16', body: 'hard day' } }] }], links: [] };
  const p = F.person(cg('1', '2026-11-10'), base([v('1', '2026-11-15', 'A'), v('1', '2026-12-08', 'A')], { chk, needsYou: () => true }));
  assert.strictEqual(p.why[0][0], 'checkin'); assert.strictEqual(F.action(p, today).label, 'Open their check-in');
});
t('nothing due: no button, a quiet All good', () => {
  const talks = [{ id: 'a', at: '2026-11-16T15:00:00Z', kind: 'first_shift', reached: true, mood: 'great' }, { id: 'b', at: '2026-11-23T15:00:00Z', kind: 'week_1', reached: true, mood: 'great' }];
  const p = F.person(cg('1', '2026-11-10'), base([v('1', '2026-11-15', 'A'), v('1', '2026-12-08', 'A')], { overlay: [{ axiscare_id: '1', f90_talks: talks }] }));
  assert.deepStrictEqual(p.why, []); assert.strictEqual(F.action(p, today), null);
});
t('no owner-only data: the file never reads the private tables', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'first90-tab.js'), 'utf8');
  assert.ok(!/owner_messages|owner-inbox|owner_message/.test(src.replace(/\/\*[\s\S]*?\*\//g, '')));
});

/* ── phase 2 ── */
const withOv = (ov, visits, extra) => base(visits, Object.assign({ overlay: [Object.assign({ axiscare_id: '1' }, ov)] }, extra || {}));
const working = () => [v('1', '2026-11-04', 'Carol H'), v('1', '2026-11-20', 'Carol H'), v('1', '2026-12-08', 'Carol H')];   // first shift Nov 4, day 31
t('milestones: a conversation that reached them counts, a no-answer never does', () => {
  const p = F.person(cg('1', '2026-11-01'), withOv({ f90_talks: [{ id: 'a', at: '2026-11-05T15:00:00Z', kind: 'first_shift', reached: false, attempt: 'no' }] }, working()));
  const m = TK.milestones(p, today);
  assert.strictEqual(m.find((x) => x.kind === 'first_shift').state, 'missed');
  assert.strictEqual(m.find((x) => x.kind === 'first_shift').tries, 1);
  const p2 = F.person(cg('1', '2026-11-01'), withOv({ f90_talks: [{ id: 'b', at: '2026-11-05T15:00:00Z', kind: 'first_shift', reached: true, mood: 'great' }] }, working()));
  assert.strictEqual(TK.milestones(p2, today).find((x) => x.kind === 'first_shift').state, 'done');
});
t('milestones: a happy check-in form answer counts on its own, no work made', () => {
  const chk = { people: [], links: [{ audience: 'caregiver', ref: 'cg:1', kind: 'day_30', label: 'Day 30', answered_at: '2026-12-04T15:00:00Z', mood: 'great', state: 'happy' }] };
  const p = F.person(cg('1', '2026-11-01'), base(working(), { chk, linkNeeds: () => false }));
  assert.strictEqual(TK.milestones(p, today).find((x) => x.kind === 'day_30').state, 'done');
  assert.deepStrictEqual(p.why, []); assert.strictEqual(F.action(p, today), null);
});
t('a due milestone becomes the card action, opening the check-in form', () => {
  const p = F.person(cg('1', '2026-11-01'), base(working()));
  const a = F.action(p, today);
  assert.strictEqual(a.talk, 'day_30'); assert.strictEqual(a.label, 'Day 30 check-in');
});
t('waiting: a real conversation every 7 days', () => {
  const p = F.person(cg('1', '2026-11-20'), withOv({ f90_talks: [{ id: 'a', at: '2026-11-25T15:00:00Z', kind: 'waiting', reached: true, mood: 'great', avail_ok: true }] }, []));
  assert.strictEqual(TK.waitingDue(p, today), true);
  assert.strictEqual(F.action(p, today).label, 'Weekly check-in');
  const p2 = F.person(cg('1', '2026-11-20'), withOv({ f90_talks: [{ id: 'a', at: '2026-12-02T15:00:00Z', kind: 'waiting', reached: true, mood: 'great', avail_ok: true }] }, []));
  assert.strictEqual(TK.waitingDue(p2, today), false);
});
t('a conversation that confirms availability resets the availability flag', () => {
  const p = F.person(cg('1', '2026-11-15'), withOv({ f90_talks: [{ id: 'a', at: '2026-12-03T15:00:00Z', kind: 'waiting', reached: true, mood: 'great', avail_ok: true }] }, [], { avail: [{ axiscare_id: '1', target_hours: 20, updated_at: '2026-11-01' }] }));
  assert.ok(!p.why.some((w) => w[0] === 'avail'));
});
t('hours they said in a check-in are used when nothing else is on file', () => {
  const p = F.person(cg('1', '2026-11-01'), withOv({ f90_talks: [{ id: 'a', at: '2026-12-01T15:00:00Z', kind: 'day_30', reached: true, mood: 'great', hours: 32 }] }, working()));
  assert.strictEqual(p.want, 32);
});
t('commitments: My Work cards made from First 90, late ones need attention', () => {
  const items = [{ id: 'ops_a', f90_ax: '1', title: 'Find a Tue/Thu client', owner_name: 'Mary', due: '2026-12-01T23:59:00-06:00', status: 'open', created_at: '2026-11-25' },
    { id: 'ops_b', f90_ax: '1', title: 'Mail a gait belt', owner_name: 'Krystal', due: '2026-12-10T23:59:00-06:00', status: 'done', closed_at: '2026-12-03T10:00:00Z' },
    { id: 'ops_c', f90_ax: '2', title: 'someone else', status: 'open' }];
  const p = F.person(cg('1', '2026-11-01'), base(working(), { items }));
  assert.strictEqual(p.commits.length, 2);
  assert.deepStrictEqual(TK.commitState(p.commits.find((k) => k.id === 'ops_a'), today), ['late', '4 days late']);
  assert.strictEqual(TK.commitState(p.commits.find((k) => k.id === 'ops_b'), today)[0], 'ok');
  assert.ok(p.why.some((w) => w[0] === 'commit'));
});
t('paused: no flags and no action while away, back on their own after the date', () => {
  const st = { state: 'paused', until: '2026-12-20', reason: 'Health or surgery', at: '2026-12-01T10:00:00Z' };
  const p = F.person(cg('1', '2026-11-01'), withOv({ f90_status: st }, [v('1', '2026-11-05', 'A')]));
  assert.deepStrictEqual(p.why, []); assert.strictEqual(F.action(p, today), null);
  const back = F.person(cg('1', '2026-11-01'), withOv({ f90_status: Object.assign({}, st, { until: '2026-12-04' }) }, [v('1', '2026-11-05', 'A')]));
  assert.strictEqual(back.status, null); assert.ok(back.why.some((w) => w[0] === 'lost'));
});
t('withdrew: kept with a reason, no flags', () => {
  const p = F.person(cg('1', '2026-10-01'), withOv({ f90_status: { state: 'withdrew', reason: 'Took another job', at: '2026-12-01T10:00:00Z' } }, []));
  assert.strictEqual(p.status.state, 'withdrew'); assert.deepStrictEqual(p.why, []);
});
t('dynamic questions: new client, hours gap, open commitment, last conversation, form note', () => {
  const visits = [v('1', '2026-11-04', 'Carol H'), v('1', '2026-11-28', 'Mr Davis'), v('1', '2026-12-08', 'Carol H')];
  const chk = { people: [], links: [{ audience: 'caregiver', ref: 'cg:1', kind: 'week_1', label: 'Week 1', answered_at: '2026-11-12T15:00:00Z', mood: 'good', note: 'the dog jumps on me', state: 'happy' }] };
  const p = F.person(cg('1', '2026-11-01'), withOv({ f90_talks: [{ id: 'a', at: '2026-12-01T15:00:00Z', kind: 'other', reached: true, mood: 'great', note: 'Loves Carol, wants Tue/Thu hours' }] }, visits,
    { avail: [{ axiscare_id: '1', target_hours: 30, updated_at: '2026-12-01' }], chk, items: [{ id: 'ops_a', f90_ax: '1', title: 'Find a Tue/Thu client', owner_name: 'Mary', due: '2026-12-11', status: 'open' }] }));
  const qs = TK.questions(p, 'day_30', today, p.commits).map((x) => x.q).join(' | ');
  assert.ok(/Find a Tue\/Thu client/.test(qs), 'open commitment');
  assert.ok(/Mr Davis/.test(qs), 'new client');
  assert.ok(/of the 30 hours/.test(qs), 'hours gap');
  assert.ok(/Loves Carol/.test(qs), 'last conversation');
  assert.ok(/the dog jumps on me/.test(qs), 'form note');
  assert.ok(TK.questions(p, 'day_30', today, p.commits).length <= 6);
});
t('PRN: no hours question and no schedule section in the form', () => {
  const p = F.person(cg('1', '2026-11-01'), base(working(), { prn: [{ axiscare_caregiver_id: '1', track: 'prn_team' }], avail: [{ axiscare_id: '1', target_hours: 30, updated_at: '2026-12-01' }] }));
  assert.ok(!TK.questions(p, 'prn', today, []).some((x) => /hours you wanted/.test(x.q)));
});
t('the check-in form: reached needs a mood; commitments need what, owner and a due date', () => {
  assert.ok(TK.check({ reached: '' }, today)); assert.strictEqual(TK.check({ reached: 'no' }, today), '');
  assert.ok(/how it is going/.test(TK.check({ reached: 'yes' }, today)));
  assert.strictEqual(TK.check({ reached: 'yes', mood: 'great', commits: [{ what: '', owner: '', due: '' }] }, today), '');
  assert.ok(/who owns/.test(TK.check({ reached: 'yes', mood: 'great', commits: [{ what: 'Mail a belt', owner: '', due: '2026-12-09' }] }, today)));
  assert.ok(/due date/.test(TK.check({ reached: 'yes', mood: 'great', commits: [{ what: 'Mail a belt', owner: 'm@x.com', due: '2026-12-01' }] }, today)));
  assert.ok(/between 1 and 80/.test(TK.check({ reached: 'yes', mood: 'great', hours: '200' }, today)));
  assert.ok(/date they are back/.test(TK.checkStatus({ state: 'paused', until: '2026-12-01', reason: 'Travel' }, today)));
  assert.ok(/why/.test(TK.checkStatus({ state: 'withdrew' }, today)));
  assert.strictEqual(TK.checkStatus({ state: 'active' }, today), '');
});
t('no owner-only data in phase 2 either', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'first90-talk.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/owner_messages|owner-inbox|owner_message/.test(src));
});

/* ── phase 3: made it to 90 ── */
t('graduates on day 90, counted from the first completed shift', () => {
  const at89 = F.person(cg('1', '2026-08-30'), base([v('1', '2026-09-07', 'A'), v('1', '2026-12-08', 'A')]));
  const at90 = F.person(cg('1', '2026-08-30'), base([v('1', '2026-09-06', 'A'), v('1', '2026-12-08', 'A')]));
  assert.strictEqual(at89.day, 89); assert.strictEqual(at89.stage, 'settle'); assert.strictEqual(at89.grad, null);
  assert.strictEqual(at90.day, 90); assert.strictEqual(at90.stage, 'graduated'); assert.strictEqual(at90.grad.day90, '2026-12-05');
});
t('made it to 90 card: visits and hours of their first 90 days, from clock-in to clock-out', () => {
  const vs = [v('1', '2026-08-20', 'Carol H', { clock_in: '08:00', clock_out: '12:30' }), v('1', '2026-09-10', 'Carol H', { clock_in: '22:00', clock_out: '06:00' }),
    v('1', '2026-11-17', 'Mr Davis'), v('1', '2026-11-19', 'Mr Davis'), v('1', '2026-12-08', 'Mr Davis')];
  const p = F.person(cg('1', '2026-08-10'), base(vs));
  assert.strictEqual(p.stage, 'graduated');
  assert.strictEqual(p.grad.first_shift, '2026-08-20'); assert.strictEqual(p.grad.day90, '2026-11-18');
  assert.strictEqual(p.grad.visits, 3, 'the visit on day 91 is not in their first 90');
  assert.strictEqual(p.grad.hours, Math.round(4.5 + 8 + 239 / 60));   // the default sample clocks in at 08:01
  assert.deepStrictEqual(p.clients, ['Mr Davis']);
});
t('made it to 90: schedule satisfaction from the last conversation, commitments kept and open', () => {
  const vs = [v('1', '2026-08-20', 'A'), v('1', '2026-12-08', 'A')];
  const items = [{ id: 'a', f90_ax: '1', title: 'x', status: 'done', due: '2026-10-01', closed_at: '2026-09-30' }, { id: 'b', f90_ax: '1', title: 'y', status: 'open', due: '2026-12-20' }];
  const p = F.person(cg('1', '2026-08-10'), base(vs, { items, overlay: [{ axiscare_id: '1', f90_talks: [{ id: 't', at: '2026-11-15T15:00:00Z', kind: 'day_90', reached: true, mood: 'great', sched: 'yes' }] }] }));
  assert.ok(/^Happy with their schedule \(Nov 15\)$/.test(p.grad.sched), p.grad.sched);
  assert.strictEqual(p.grad.kept, 1); assert.strictEqual(p.grad.open, 1);
});
t('family kind words: linked, told, full name, or First L.; never someone else', () => {
  const words = [{ id: 'k1', quote: 'She treats Mom like her own mother.', who: 'Carol’s daughter', about: 'Pat L.', said_on: '2026-11-01' },
    { id: 'k2', quote: 'Always on time.', about: '', link: { type: 'caregiver', id: '1' }, said_on: '2026-11-10' },
    { id: 'k3', quote: 'Told her myself.', about: 'someone', said_on: '2026-11-05' },
    { id: 'k4', quote: 'Great with Dad.', about: 'Pat Lee', said_on: '2026-11-02' },
    { id: 'k5', quote: 'Not about Pat.', about: 'Pam K.', said_on: '2026-11-03' }];
  const p = F.person(cg('1', '2026-10-01'), base([v('1', '2026-10-05', 'A'), v('1', '2026-12-08', 'A')], { kind: { words, tells: { k3: [{ caregiver_ax: '1' }] } } }));
  assert.deepStrictEqual(p.kind.map((k) => k.quote), ['Always on time.', 'Told her myself.', 'Great with Dad.', 'She treats Mom like her own mother.']);
});
t('graduated earlier than the visits read: the kept record fills the gallery', () => {
  const g = { day90: '2026-06-01', first_shift: '2026-03-03', waited: 4, visits: 61, hours: 488 };
  const p = F.person(cg('1', '2026-02-25'), base([], { overlay: [{ axiscare_id: '1', f90_graduated: g }] }));
  assert.strictEqual(p.grad.day90, '2026-06-01'); assert.strictEqual(p.grad.visits, 61); assert.strictEqual(p.grad.stamped, true);
});
console.log(n + ' passed');
