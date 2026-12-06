/* First 90 rules (first90-tab.js, phase 1, read only). node tests/first90-test.js */
'use strict';
const assert = require('assert');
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
  assert.ok(p.why.some((w) => w[0] === 'lost')); assert.strictEqual(F.action(p).label, 'Find a new client in AxisCare');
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
  assert.ok(p.why.some((w) => w[0] === 'avail')); assert.strictEqual(F.action(p).label, 'Call to confirm availability');
  const ok = F.person(cg('1', '2026-11-15'), base([], { avail: [{ axiscare_id: '1', target_hours: 20, updated_at: '2026-12-02' }] }));
  assert.ok(!ok.why.some((w) => w[0] === 'avail'));
});
t('check-in answers from the existing program: a concern needs attention first', () => {
  const chk = { people: [{ axiscare_id: '1', checkins: [{ id: 'x', label: 'First shift', sent_at: '2026-11-16', reply: { at: '2026-11-16', body: 'hard day' } }] }], links: [] };
  const p = F.person(cg('1', '2026-11-10'), base([v('1', '2026-11-15', 'A'), v('1', '2026-12-08', 'A')], { chk, needsYou: () => true }));
  assert.strictEqual(p.why[0][0], 'checkin'); assert.strictEqual(F.action(p).label, 'Open their check-in');
});
t('nothing due: no button, a quiet All good', () => {
  const p = F.person(cg('1', '2026-11-10'), base([v('1', '2026-11-15', 'A'), v('1', '2026-12-08', 'A')]));
  assert.deepStrictEqual(p.why, []); assert.strictEqual(F.action(p), null);
});
t('no owner-only data: the file never reads the private tables', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'first90-tab.js'), 'utf8');
  assert.ok(!/owner_messages|owner-inbox|owner_message/.test(src.replace(/\/\*[\s\S]*?\*\//g, '')));
});
console.log(n + ' passed');
