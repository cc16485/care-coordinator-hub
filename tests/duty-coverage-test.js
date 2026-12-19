/* Team & Duty Coverage read-only page (duty-coverage.js). Made-up people only: this repo is public.
   Run: node tests/duty-coverage-test.js */
const assert = require('assert');
const TDC = require('../duty-coverage.js');

let n = 0; function ok(c, m){ assert.ok(c, m); n++; }

/* Missouri wall clock, both daylight saving nights */
const sp = TDC.chiToDate(2027, 3, 14, 3, 0);   // spring forward: 3 AM CDT = 08:00 UTC
ok(sp.toISOString() === '2027-03-14T08:00:00.000Z', 'spring forward 3 AM ' + sp.toISOString());
const fb = TDC.chiToDate(2027, 11, 7, 12, 0);  // fall back day, noon CST = 18:00 UTC
ok(fb.toISOString() === '2027-11-07T18:00:00.000Z', 'fall back noon ' + fb.toISOString());
ok(TDC.chiToDate(2026, 12, 21, 8, 0).toISOString() === '2026-12-21T14:00:00.000Z', 'winter 8 AM');

/* A tiny copy of the Hub rule for the test only: weekly windows, Missouri time. The real page uses the Hub's dutyHolder. */
function holderFrom(windows, positions){
  return function(area, when){
    const c = TDC.chiParts(when), mins = c.h*60 + c.mi;
    const live = windows.filter(w => w.area === area && w.active !== false && w.status !== 'planned'
      && !(w.position && !positions.some(p => p.id === w.position && p.status === 'filled'))
      && w.recur && w.recur.days.includes(c.day)
      && (() => { const [fh,fm] = w.recur.from.split(':').map(Number), [th,tm] = w.recur.to.split(':').map(Number);
                  const f = fh*60+fm, t = th*60+tm; return f <= t ? mins >= f && mins < t : mins >= f || mins < t; })());
    return live.length ? { person: live[0].person, backup: live[0].backup_person || '', conflict: live.length > 1 ? live.length : 0 } : null;
  };
}
const AREAS = [['operations','Operations'],['in_charge','In charge'],['staffing','Staffing'],['after_hours','After Hours'],['owner_escalation','Leadership']];
const positions = [
  { id:'pos_a', title:'Morning Coordinator', person:'ann@x.test', status:'filled' },
  { id:'pos_w', title:'Weekend Coordinator', person:null, status:'vacant' }];
const windows = [
  { id:'w1', area:'operations', person:'ann@x.test', recur:{ days:[1,2,3,4,5], from:'08:00', to:'14:00' }, backup_person:'own@x.test' },
  { id:'w2', area:'operations', person:'bea@x.test', recur:{ days:[3], from:'12:00', to:'16:00' } },          // overlaps Ann Wed
  { id:'w3', area:'after_hours', person:'cal@x.test', recur:{ days:[1,2,3,4,5], from:'17:30', to:'19:30' }, status:'planned' },
  { id:'w4', area:'staffing', position:'pos_w', recur:{ days:[0,6], from:'08:00', to:'16:00' } },
  { id:'w5', area:'in_charge', person:'old@x.test', recur:{ days:[1], from:'08:00', to:'09:00' }, active:false }];
const staff = [
  { email:'own@x.test', name:'Olive Owner', phone:'1' },
  { email:'ann@x.test', name:'Ann Able', phone:'1', out_until:'2026-12-22' },
  { email:'bea@x.test', name:'Bea Busy', phone:'1' },
  { email:'cal@x.test', name:'Cal Calm' },
  { email:'dee@x.test', name:'Dee New', phone:'1' }];
const names = Object.fromEntries(staff.map(s => [s.email, s.name]));
const now = TDC.chiToDate(2026, 12, 21, 9, 0); // Monday 9 AM Missouri
const m = TDC.build({ now, staff, profiles:[{ id:'old@x.test', status:'inactive' }], positions, windows,
    settings:{ duty_default_staffing:'own@x.test', after_hours_alert_admins:['dee@x.test','gone@x.test'] },
    onCall:[{ name:'Olive Owner', email:'own@x.test', end_date:'2027-10-29' }],
    rolesByEmail:{ 'own@x.test':['owner_admin'] }, teamLine:[{ email:'ann@x.test' },{ email:'zed@x.test', name:'Zed' }] },
  { areas:AREAS, holder:holderFrom(windows, positions),
    fallback: a => ({ person:'own@x.test', from:'when nobody is scheduled' }), name: e => names[e] || e, roleLabel: r => r });

const cur = Object.fromEntries(m.current.map(c => [c.area, c]));
ok(cur.operations.name === 'Ann Able' && cur.operations.scheduled && cur.operations.backup === 'Olive Owner', 'Ann holds Operations now, backup Olive');
ok(!cur.staffing.scheduled && cur.staffing.name === 'Olive Owner' && /nobody scheduled/.test(cur.staffing.why), 'Staffing falls back, and says so');
ok(m.week.length === 7 && m.week[0].date === '2026-12-21', '7 Missouri days from today');
const mon = m.week[0].areas.find(a => a.area === 'operations');
ok(mon.segs.some(s => s.name === 'Ann Able' && s.text === '8 AM to 2 PM'), 'Monday segment 8 AM to 2 PM: ' + JSON.stringify(mon.segs.map(s=>s.text)));
ok(mon.segs[0].text === 'midnight to 8 AM' && !mon.segs[0].who, 'gap before 8 AM shown as nobody');
const kinds = k => m.issues.filter(i => i.kind === k).map(i => i.text);
ok(kinds('conflict').some(t => /Operations on Wed/.test(t)), 'Wednesday overlap found');
ok(kinds('gap').some(t => /^Staffing: nobody is scheduled for 168 of/.test(t)), 'Staffing nobody all week (weekend seat vacant): ' + kinds('gap'));
ok(kinds('gap').some(t => /Olive Owner/.test(t)), 'gap names who it silently falls to');
ok(kinds('vacant').some(t => /Weekend Coordinator is vacant/.test(t)), 'vacant seat window flagged');
ok(kinds('planned').some(t => /Cal Calm: After Hours/.test(t)), 'planned window flagged');
ok(kinds('missing').some(t => /Dee New has no live duty hours/.test(t)), 'person with no hours flagged');
ok(kinds('missing').some(t => /Cal Calm has no phone/.test(t)), 'no phone flagged');
ok(kinds('missing').some(t => /Bea Busy is not a Team Line member/.test(t)), 'not on Team Line flagged');
ok(kinds('absence').some(t => /Ann Able is marked out until Dec 22/.test(t)), 'absence that does not move duty flagged');
ok(kinds('stale').some(t => /Zed is on Team Line but not on the staff list/.test(t)), 'Team Line stranger flagged');
ok(kinds('stale').some(t => /gone@x.test, who is not on the staff list/.test(t)), 'alert list stranger flagged');
ok(kinds('stale').some(t => /old on-call list/.test(t)), 'old on-call list flagged');
ok(!m.people.some(p => p.email === 'old@x.test'), 'ended window and inactive profile do not make a person');
ok(!kinds('missing').some(t => /Olive Owner has no live duty/.test(t)), 'owners are not asked for duty hours');
ok(m.issues[0].kind === 'gap', 'gaps listed first');
const html = TDC.html(m);
ok(/Read only\./.test(html) && !/—/.test(html), 'says read only; no em dashes');
ok(!/<script/i.test(TDC.html(Object.assign({}, m, { issues:[{ kind:'stale', text:'<script>x</script>' }] }))), 'text is escaped');

/* Read only: the file never writes */
const src = require('fs').readFileSync(require('path').join(__dirname, '../duty-coverage.js'), 'utf8');
ok(!/persist\(|\.upsert\(|\.update\(|\.insert\(|\.delete\(|tkMerge|syncToSupabase|removeItem\(/.test(src), 'duty-coverage.js has no writes');
ok(!/—/.test(src), 'no em dashes in the file');

console.log('duty-coverage-test: ' + n + ' checks passed');
