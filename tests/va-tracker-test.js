// va-tracker.js (2026-12-18): run `node tests/va-tracker-test.js`. Made-up veterans only.
const V = require('../va-tracker.js'); const fs = require('fs');
let p = 0, f = 0; const ok = (n, c, d) => { if (c) p++; else { f++; console.log('FAIL', n, d === undefined ? '' : JSON.stringify(d).slice(0, 400)); } };
const TODAY = '2026-12-18';

ok('off by default', !V.liveOn({}) && !V.liveOn(null) && V.liveOn({ va_tracker_live: true }));
ok('a non-owner never sees the preview', !V.showing({}, false));
ok('today is read in Chicago (11:30 pm Chicago on the 17th is still the 17th)', V.todayCT(Date.parse('2026-12-18T05:30:00Z')) === '2026-12-17');

/* warnings */
const w = a => V.warnings(Object.assign({ status: 'started', received: '2026-10-01', start: '2026-10-05' }, a), TODAY);
ok('ends in 31 days: no warning', w({ end: '2027-01-18' }).length === 0);
ok('ends in 30 days: amber, ask for the renewal', (x => x.length === 1 && x[0].kind === 'ending' && x[0].level === 'amber' && /30 days/.test(x[0].text) && /renewal/.test(x[0].text))(w({ end: '2027-01-17' })));
ok('ends in 11 days: red', w({ end: '2026-12-29' })[0].level === 'red');
ok('ends today: red, says today', /Ends today/.test(w({ end: TODAY })[0].text));
ok('renewal already asked: still warned, the words change', /Renewal asked/.test(w({ end: '2026-12-29', status: 'renewal_asked' })[0].text));
ok('end date passed: red, mark it Renewed or Ended', (x => x[0].kind === 'past_end' && /2 days ago/.test(x[0].text))(w({ end: '2026-12-16' })));
ok('renewed or ended: no warnings', w({ end: '2026-12-20', status: 'renewed' }).length === 0 && w({ end: '2026-12-01', status: 'ended' }).length === 0);
ok('received 6 days ago, not started: no warning yet', V.warnings({ status: 'received', received: '2026-12-12' }, TODAY).length === 0);
ok('received 7 days ago, not started: red, call the family today', (x => x.length === 1 && x[0].kind === 'not_started' && x[0].level === 'red' && /7 days/.test(x[0].text))(V.warnings({ status: 'received', received: '2026-12-11' }, TODAY)));
ok('received long ago and ending soon: both warnings', V.warnings({ status: 'received', received: '2026-07-20', end: '2026-12-29' }, TODAY).map(x => x.kind).sort().join() === 'ending,not_started');

/* rows: kept on the leads, urgent first, the intake's hint */
const leads = [
  { id: 'L1', client_first_name: 'Walt', client_last_name: 'Example', va_auths: [{ id: 'a1', service: 'hm_hha', hours_week: 9, status: 'started', received: '2026-09-01', start: '2026-09-05', end: '2027-03-01' }] },
  { id: 'L2', first_name: 'Rita', last_name: 'Sample', va_auths: [{ id: 'a2', service: 'hm_hha', hours_week: 9, status: 'received', received: '2026-12-01', end: '2027-02-01' }] },
  { id: 'L3', client_first_name: 'Gus', client_last_name: 'Test', va_auths: [{ id: 'a3', service: 'homemaker', status: 'ended', received: '2026-01-01', start: '2026-01-05', end: '2026-04-01' }] },
  { id: 'L4', client_first_name: 'Ned', client_last_name: 'Demo', va_referral: { auth_at: '2026-12-10T15:00:00Z' } },
  { id: 'L5', first_name: 'No', last_name: 'Vet' },
];
const M = V.rows(leads, TODAY);
ok('one row per authorization; a lead with none adds no row', M.rows.length === 3);
ok('urgent first (not started), ended last', M.rows.map(r => r.auth.id).join() === 'a2,a1,a3', M.rows.map(r => r.auth.id));
ok('the name comes from the lead (client name first)', M.rows[0].name === 'Rita Sample' && M.rows[1].name === 'Walt Example');
ok('1 needs attention', M.attention === 1);
ok('the VA intake says one arrived for Ned and it is not on the list', M.hints.length === 1 && M.hints[0].name === 'Ned Demo');
ok('it starts empty', V.rows([], TODAY).rows.length === 0 && /No VA authorizations yet/.test(V.render(V.rows([], TODAY), {})));

/* render */
const html = V.render(M, { sched: { 777: { h: 12 } }, canEdit: true });
ok('names are links to the lead', /VaTrack\.openLead\('L2'\)">Rita Sample</.test(html));
ok('the warning row is drawn in red', /vat-red[^]*Received 17 days ago and not started/.test(html), html.slice(0, 600));
ok('statuses in her words', /Received/.test(html) && /Started/.test(html) && /Ended/.test(html));
ok('dates are written out', html.includes('Wed, Dec 1, 2026') || html.includes('Tue, Dec 1, 2026'));
const M2 = V.rows([{ id: 'L9', client_first_name: 'Al', axiscare_client_id: '777', va_auths: [{ id: 'z', service: 'hm_hha', hours_week: 9, status: 'started', received: '2026-12-01', start: '2026-12-02', end: '2027-05-01' }] }], TODAY);
ok('the AxisCare schedule shows next to the authorized hours, flagged when more', /AxisCare schedule: 12 a week[^]*more than authorized/.test(V.render(M2, { sched: { 777: { h: 12 } } })));
ok('summary words', /1 active/.test(V.summary(M2)) && /2 active · .*1 needs attention/.test(V.summary(M)));
ok('escapes', !V.render(V.rows([{ id: 'x', client_first_name: '<i>x</i>', va_auths: [{ id: 'q', service: 'hha', status: 'received', received: TODAY }] }], TODAY), {}).includes('<i>x</i>'));

/* the form */
const good = { service: 'hm_hha', hours_week: '9', status: 'received', received: '2026-12-10', start: '', end: '2027-03-10', va_contact: 'Community care nurse', va_phone: '417-555-0100' };
ok('a good form saves', (c => c.auth && c.auth.hours_week === 9 && c.auth.status === 'received' && c.auth.va_phone === '417-555-0100')(V.clean(good, TODAY)), V.clean(good, TODAY));
ok('needs the received date', /Received/.test(V.clean(Object.assign({}, good, { received: '' }), TODAY).error));
ok('end before start is refused', /before the start/.test(V.clean(Object.assign({}, good, { start: '2027-04-01', status: 'started' }), TODAY).error));
ok('started needs its start date', /start date/.test(V.clean(Object.assign({}, good, { status: 'started' }), TODAY).error));
ok('hours must be sensible', /1 to 168/.test(V.clean(Object.assign({}, good, { hours_week: '500' }), TODAY).error));
ok('a future received date is refused', /future/.test(V.clean(Object.assign({}, good, { received: '2027-01-01' }), TODAY).error));
ok('a Social Security number in the note is refused', /locked box/.test(V.clean(Object.assign({}, good, { note: 'his number 234-56-7891' }), TODAY).error));
ok('a phone number in the note is fine', !V.clean(Object.assign({}, good, { note: 'call 417-555-0100 after 2' }), TODAY).error);
ok('pick list: veterans first, clients marked', (x => x[0].vet && x[0].name === 'Ned Demo' && !x[x.length - 1].vet)(V.pickList(leads)));

/* page wiring, words */
const page = fs.readFileSync(__dirname + '/../index.html', 'utf8'), src = fs.readFileSync(__dirname + '/../va-tracker.js', 'utf8');
ok('script loaded', page.includes('<script src="va-tracker.js?v=1"></script>'));
ok('the host sits on the Leads page, hidden', page.includes('<div id="vatHost" style="display:none;"></div>') && page.includes('VaTrack.draw()'));
ok('settings switch', page.includes('VaTrack.toggleLive(this)') && page.includes('VaTrack.settingsFill()'));
ok('kept on the lead, no new storage slot', /l\.va_auths = list/.test(src) && !/persist\('va_/.test(src));
ok('no em dash, no "plain language"', !src.includes('\u2014') && !/plain language/i.test(src));
const words = src.split('\n').filter(x => /'[^']*[a-z]{3}[^']*'/.test(x)).join('\n');
ok('no sentence starts with "And"', !/[.!?]\s+And\s/.test(words));
console.log(p + ' passed, ' + f + ' failed'); process.exit(f ? 1 : 0);
