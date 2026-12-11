/* Board feeds, the pure rules (board-feeds.js). node tests/board-feeds-test.js */
const B = require('../board-feeds.js'); let pass = 0, n = 0;
const ok = (name, c, d) => { n++; if (c) pass++; console.log((c ? 'PASS  ' : 'FAIL  ') + name + (c ? '' : '  ' + JSON.stringify(d))); };
const r = B.rowsOf({ feedback:{ n:1 }, calls_unmatched:{ n:0 }, checkins_unlinked:{ n:5, names:['A', 'B', 'C', 'D', 'E'] } });
ok('only lists with something to do become rows, in the set order', JSON.stringify(r.map(x => x.key)) === JSON.stringify(['feedback', 'checkins_unlinked']), r);
ok('one says "piece", many says "check-ins"', /^piece of feedback/.test(r[0].title) && /^check-ins with no AxisCare client$/.test(r[1].title), r);
ok('first three names, then "and 2 more"', r[1].sub === 'A, B, C and 2 more', r[1].sub);
ok('no names: the plain description', r[0].sub === 'From families and caregivers', r[0].sub);
ok('each row knows its tab and button', r[0].tab === 'feedback' && r[1].tab === 'ops' && r[1].go === 'Open the check-ins', r);
ok('nothing found, no rows', B.rowsOf({}).length === 0 && B.rowsOf(null).length === 0);
ok('a list that could not be read is named once', JSON.stringify(B.problemsOf({ calls_unmatched:{ err:true }, ff_needs:{ err:true } })) === JSON.stringify(['Friends & Family', 'calls nobody could match']), B.problemsOf({ calls_unmatched:{ err:true }, ff_needs:{ err:true } }));
ok('Friends & Family opens its own tab', B.rowsOf({ ff_needs:{ n:2 } })[0].tab === 'friendsfamily');
/* 2026-12-11 (her "Yes, cut them"): these left the board; the daily AxisCare check and GoHighLevel cover them now */
const gone = ['circles', 'partner_owner', 'partner_updates', 'partner_link', 'first_shift', 'no_checkin', 'no_review', 'carematch'];
ok('the cut lists never make a row, even with something in them', B.rowsOf(Object.fromEntries(gone.map(k => [k, { n:3, names:['X'] }]))).length === 0);
ok('the cut lists are not in FEEDS', B.FEEDS.every(f => !gone.includes(f.key)), B.FEEDS.map(f => f.key));
ok('the board keeps exactly feedback, Friends & Family, unmatched calls and unlinked check-ins', JSON.stringify(B.FEEDS.map(f => f.key)) === JSON.stringify(['feedback', 'ff_needs', 'calls_unmatched', 'checkins_unlinked']), B.FEEDS.map(f => f.key));
ok('every feed has a label, one, many, tab and button', B.FEEDS.every(f => f.label && f.one && f.many && f.tab && f.go), B.FEEDS);
ok('no em dashes in any wording', !/—/.test(JSON.stringify(B.FEEDS)));
console.log(pass + '/' + n + ' passed'); process.exit(pass === n ? 0 : 1);
