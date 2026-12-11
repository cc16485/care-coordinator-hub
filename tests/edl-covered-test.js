/* node tests/edl-covered-test.js
   EDL is no longer its own step for In-Home (Samantha 2026-12-11: "EDL is no longer required for us, since we arent taking
   medicaid", then "Yes, all recommended"). The FCSR results include the EDL, so a clear FCSR covers it. An EDL already
   recorded as Issues Found still blocks. Runs the one authoritative rules file (eligibility-rules.js). Made-up people only. */
require('../eligibility-rules.js');
const E = globalThis.CCElig;
let pass = 0, fail = 0;
const ck = (name, ok, extra) => { if (ok) pass++; else fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || extra === undefined ? '' : '  ' + JSON.stringify(extra))); };
const base = { first: 'Ola', last: 'Fake', oos: 'no', fp: 'N/A', oig: 'CLEAR', fcsr: 'Clear', casenet: 'Clear', r1s: 'Positive', r1_type: 'professional', r2s: 'Positive' };
const st = (o) => E.obDeriveStatus(Object.assign({}, base, o));
const prog = (o) => E.candidateProgress(Object.assign({}, base, o));

ck('the rule: EDL Clear is clear', E.edlCovered('Clear', 'Pending') === true);
ck('the rule: EDL Pending or blank is covered by a clear FCSR', E.edlCovered('Pending', 'Clear') && E.edlCovered('', 'Clear') && E.edlCovered(undefined, 'Clear'));
ck('the rule: EDL Pending and FCSR Pending is not covered', E.edlCovered('Pending', 'Pending') === false);
ck('the rule: EDL Issues Found is never covered', E.edlCovered('Issues Found', 'Clear') === false && E.edlFlagged('Issues Found') === true);
ck('the note the screens use', E.EDL_NOTE === 'FCSR results include the EDL');

ck('FCSR Clear with EDL Pending: Ready for Orientation (does not block)', st({ edl: 'Pending' }) === 'Ready for Orientation', st({ edl: 'Pending' }));
ck('FCSR Clear with EDL never recorded: Ready for Orientation', st({}) === 'Ready for Orientation', st({}));
ck('FCSR Clear with EDL Pending: no blocker at all, ready', prog({ edl: 'Pending' }).ready === true && prog({ edl: 'Pending' }).blockers.length === 0, prog({ edl: 'Pending' }).blockers);
ck('EDL Issues Found still blocks: Needs Review, with an edl blocker', st({ edl: 'Issues Found' }) === 'Needs Review' && prog({ edl: 'Issues Found' }).blockers.some((b) => b.code === 'edl'), prog({ edl: 'Issues Found' }));
ck('FCSR Pending: Awaiting, and only the FCSR is named (no separate EDL step)', st({ fcsr: 'Pending', edl: 'Pending' }) === 'Awaiting' && prog({ fcsr: 'Pending', edl: 'Pending' }).blockers.map((b) => b.code).join() === 'fcsr', prog({ fcsr: 'Pending', edl: 'Pending' }).blockers);
ck('an old record with EDL Clear: unchanged, Ready for Orientation', st({ edl: 'Clear', edl_date: '2026-10-01' }) === 'Ready for Orientation');
ck('the hire snapshot keeps the stored EDL value as it is', E.hiringSnapshot(Object.assign({}, base, { edl: 'Pending' })).edl === 'Pending' && E.hiringSnapshot(Object.assign({}, base, { edl: 'Pending' })).outstanding.length === 0);
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
