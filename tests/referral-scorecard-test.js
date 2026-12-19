// referral-scorecard.js (2026-12-18): run `node tests/referral-scorecard-test.js`. Made-up families and partners only.
const R = require('../referral-scorecard.js'); const fs = require('fs');
let p = 0, f = 0; const ok = (n, c, d) => { if (c) p++; else { f++; console.log('FAIL', n, d === undefined ? '' : JSON.stringify(d).slice(0, 400)); } };

/* the switch */
ok('off by default', !R.liveOn({}) && !R.liveOn(null) && !R.liveOn({ referral_scorecard_live: 'yes' }));
ok('on only when true', R.liveOn({ referral_scorecard_live: true }));
ok('a non-owner never sees the preview', !R.showing({}, false));

/* from= values */
ok('google-ads and its campaigns are Google Ads', ['google-ads', 'google-ads-vets', 'google-ads-esv'].every(x => R.fromChannel(x).group === 'google_ads'));
ok('fb, facebook, ig, an and tagged posts are Facebook / Instagram', ['fb', 'facebook', 'ig', 'an', 'fb-261202', 'esv-post6-fb', 'cds-facebook'].every(x => R.fromChannel(x).group === 'facebook'));
ok('youtube marks are Other', ['yt-261123', 'esv-reel4-yt'].every(x => R.fromChannel(x).group === 'other'));
ok('google (not ads), direct, chatgpt and other sites stay Website', ['google', 'direct', 'chatgptcom', 'other_site', ''].every(x => R.fromChannel(x).group === 'web'));

/* pages */
ok('page names', R.pageName('/') === 'Home page' && R.pageName('/veterans') === 'Veterans page' && R.pageName('/hartwell/') === 'Hartwell (live-in) page' && R.pageName('/services/companion-care') === 'Companion care page');
ok('page from the form\'s own words', R.pageFromWords('Asked for a call from the Pricing page. Care is for: Mom') === 'Pricing page'
  && R.pageFromWords('Asked for a call from the website home page.') === 'Home page' && R.pageFromWords('VA COMMUNITY CARE. From the Veterans page. They said') === 'Veterans page');

/* matching a web lead to the website visit that sent the form */
const web = (id, at, ref) => ({ id, source: 'Website', status: 'New', created_at: at, contact_events: [{ at, channel: 'web', outcome: 'inquiry', ref: ref || '' }] });
const leadsW = [web('w1', '2026-12-01T10:00:00Z'), web('w2', '2026-12-01T10:01:00Z'), web('w3', '2026-12-05T08:00:00Z')];
const evs = [{ created_at: '2026-12-01T10:00:02Z', path: '/pricing', props: { from: 'google-ads' } }, { created_at: '2026-12-01T10:01:01Z', path: '/veterans', props: { from: 'fb' } },
  { created_at: '2026-12-05T09:00:00Z', path: '/', props: { from: 'direct' } }];
const m = R.matchWeb(leadsW, evs);
ok('two forms a minute apart each get their own visit', m.w1 && m.w1.from === 'google-ads' && m.w2 && m.w2.path === '/veterans', m);
ok('a form with no visit within 5 minutes is not matched', !m.w3);

/* classify */
const orgs = [{ id: 'o1', name: 'Maple Hospice', type: 'Hospice' }, { id: 'o2', name: 'Jo Example', type: 'Friends & Family' }];
const vaIds = new Set(['va2']);
const C = (l) => R.classify(l, { orgs, web: m, vaIds });
ok('a picked partner is a referral partner with its category', (x => x.group === 'partner' && x.detail === 'Maple Hospice' && x.category === 'Hospice')(C({ id: 'a', source: 'Referral', referral_org_id: 'o1' })));
ok('a typed name that matches a partner counts as that partner', C({ id: 'b', source: 'Referral', referral_source_name: 'maple hospice (Jane)' }).detail === 'Maple Hospice');
ok('a Friends & Family record is word of mouth', C({ id: 'c', referral_org_id: 'o2' }).group === 'word');
ok('a VA referrer is VA', C({ id: 'd', source: 'Referral', referral_source_name: 'VA community care nurse' }).group === 'VA'.toLowerCase());
ok('a lead with a VA authorization that did not come from the website is VA', C({ id: 'va2', source: 'Phone' }).group === 'va');
ok('a Google Ads form shows the page it landed on', (x => x.group === 'google_ads' && x.detail === 'Pricing page')(C(leadsW[0])));
ok('a Facebook form on the Veterans page is Facebook, not VA', (x => x.group === 'facebook' && x.detail === 'Veterans page')(C(leadsW[1])));
ok('an unmatched form is Website, by the page in its words', (x => x.group === 'web' && x.detail === 'Pricing page' && x.via === 'not known')(C(web('w9', '2026-12-09T01:00:00Z', 'Asked for a call from the Pricing page.'))));
ok('heard about: a friend is word of mouth', C({ id: 'e', source: 'Phone', heard_about: 'friend' }).group === 'word');
ok('heard about: a professional, not named, is a referral partner', (x => x.group === 'partner' && x.detail === 'Professional (not named)')(C({ id: 'f', source: 'Phone', heard_about: 'professional' })));
ok('heard about: print is Other', C({ id: 'g', source: 'Phone', heard_about: 'print' }).group === 'other');
ok('typed "google" is the website (online search)', C({ id: 'h', source: 'Referral', referral_source_name: 'google' }).group === 'web');
ok('a typed professional not on the list stays a referral partner', (x => x.group === 'partner' && x.category === 'Not on the partner list')(C({ id: 'i', source: 'Referral', referral_source_name: 'Terrace Home Health' })));
ok('a phone call with nothing recorded is Unknown', (x => x.group === 'unknown' && /never asked/.test(x.detail))(C({ id: 'j', source: 'Phone' })));
ok('a Referral with nobody named is Unknown', C({ id: 'k', source: 'Referral' }).group === 'unknown');

/* what a person told us beats a bare website visit (2026-12-18, seen in live data); ads still win */
const formWithReferrer = Object.assign(web('w20', '2026-12-17T20:57:05Z', 'WANTS A FREE IN-HOME ASSESSMENT. Asked from the Free Assessment page'), { referral_source_name: 'Her hospice provider', referral_subtype: 'other' });
ok('a website form (typed the address) whose coordinator typed a hospice is a referral partner', R.classify(formWithReferrer, { web: { w20: { from: 'direct', path: '/free-assessment' } } }).group === 'partner');
ok('...but a Google Ads click stays Google Ads', R.classify(formWithReferrer, { web: { w20: { from: 'google-ads', path: '/free-assessment' } } }).group === 'google_ads');
ok('a typed partner with "Something else" picked is still a referral partner', (x => x.group === 'partner' && x.detail === 'Terrace Home Health')(C({ id: 'z', source: 'Referral', referral_source_name: 'Terrace Home Health', heard_about: 'other' })));
ok('"Something else" with nothing typed is Other', C({ id: 'z2', source: 'Phone', heard_about: 'other' }).group === 'other');
ok('a website form with "online" typed stays Website by its page', (x => x.group === 'web' && x.detail === 'Pricing page')(C(Object.assign(web('w21', '2026-12-09T01:00:00Z', 'Asked for a call from the Pricing page.'), { source: 'Referral', referral_source_name: 'Online' }))));

/* spend spread over days */
const spend = [{ month: '2026-11', channel: 'google_ads', dollars: 600 }, { month: '2026-12', channel: 'google_ads', dollars: 620 }, { month: '2026-12', channel: 'facebook', dollars: 293 }];
ok('a whole month is its dollars', R.spendFor(spend, 'google_ads', '2026-11-01T00:00:00Z', '2026-12-01T00:00:00Z') === 600);
ok('half of a 30-day month is half', R.spendFor(spend, 'google_ads', '2026-11-16T00:00:00Z', '2026-12-01T00:00:00Z') === 300);
ok('across two months adds both shares', R.spendFor(spend, 'google_ads', '2026-11-16T00:00:00Z', '2026-12-11T00:00:00Z') === 500);
ok('no line for the channel is "not entered", not $0', R.spendFor(spend, 'other', '2026-11-01T00:00:00Z', '2026-12-31T00:00:00Z') === null);

/* build: counts, hours, cost, best and weakest */
const L = [
  { id: 'p1', source: 'Referral', referral_org_id: 'o1', status: 'Converted', axiscare_client_id: '901', assessment_at: '2026-12-02', created_at: '2026-12-01T00:00:00Z' },
  { id: 'p2', source: 'Referral', referral_org_id: 'o1', status: 'Assessment Scheduled', assessment_at: '2026-12-09', created_at: '2026-12-02T00:00:00Z' },
  { id: 'f1', source: 'Website', status: 'Lost', created_at: '2026-12-03T00:00:00Z' }, { id: 'f2', source: 'Website', status: 'New', created_at: '2026-12-04T00:00:00Z' },
  { id: 'f3', source: 'Website', status: 'New', created_at: '2026-12-05T00:00:00Z' },
  { id: 'g1', source: 'Website', status: 'Converted', axiscare_client_id: '902', number_of_hours: '12', created_at: '2026-12-06T00:00:00Z' },
  { id: 'u1', source: 'Phone', status: 'Contacted', created_at: '2026-12-07T00:00:00Z' }, { id: 'u2', source: 'Phone', status: 'Lost', created_at: '2026-12-08T00:00:00Z' },
];
const webMap = { f1: { from: 'fb', path: '/hartwell/' }, f2: { from: 'fb', path: '/hartwell/' }, f3: { from: 'ig', path: '/' }, g1: { from: 'google-ads', path: '/pricing' } };
const hoursOf = l => l.axiscare_client_id === '901' ? { h: 20, how: 'schedule' } : l.number_of_hours ? { h: Number(l.number_of_hours), how: 'asked' } : null;
const model = R.build(L, { orgs, web: webMap, hoursOf }, { from: '2026-12-01T00:00:00Z', to: '2027-01-01T00:00:00Z' }, spend);
const row = k => model.rows.find(r => r.key === k);
ok('totals: 8 leads, 2 started, 32 weekly hours', model.total.n === 8 && model.total.started === 2 && model.total.hours === 32, model.total);
ok('known share: 6 of 8 (75%), 2 unknown', model.known === 6 && model.unknown === 2 && model.knownPct === 75);
ok('partners: 2 leads, 2 visits booked, 1 started, 20 hours from the schedule', (r => r.n === 2 && r.booked === 2 && r.started === 1 && r.hours === 20 && !r.asked)(row('partner')), row('partner'));
ok('Google Ads: $620 in December, cost per lead and per start $620, hours asked marked', (r => r.spend === 620 && r.cpl === 620 && r.cps === 620 && r.hours === 12 && r.asked)(row('google_ads')), row('google_ads'));
ok('Facebook: 3 leads, $293, about $98 a lead, no starts', (r => r.n === 3 && r.spend === 293 && r.cpl === 98 && r.cps === null && r.started === 0)(row('facebook')), row('facebook'));
ok('Facebook kids by page (Hartwell 2, Home 1)', row('facebook').kids.map(k => k.detail + ':' + k.n).join(',') === 'Hartwell (live-in) page:2,Home page:1', row('facebook').kids);
ok('best: partners (most hours) then Google Ads', model.rank.top.join() === 'partner,google_ads', model.rank);
ok('weakest: Facebook (money spent, nobody started); Unknown is never ranked', model.rank.bottom.join() === 'facebook', model.rank);
ok('a group with no leads and no spend is left off the card', !row('va') && !row('word'));

/* render */
const html = R.render(model, { open: { facebook: true } });
ok('headline says how much is known and how much is unknown', /We know where 6 of 8 leads came from \(75%\)/.test(html) && /2 unknown/.test(html));
ok('best and weakest chips are drawn', /rsc-chip rsc-best[^]*Referral partners/.test(html) && /rsc-chip rsc-weak[^]*Facebook/.test(html));
ok('no starts on paid spend is said in red words', /no starts/.test(html));
ok('an open group lists its pages', /Hartwell \(live-in\) page/.test(html) && !R.render(model, {}).includes('Hartwell (live-in) page'));
ok('escapes typed names', !R.render(R.build([{ id: 'x', source: 'Referral', referral_source_name: '<b>Sam</b>' }], {}, null, []), { open: { partner: true } }).includes('<b>Sam</b>'));

/* the spend list as saved */
ok('cleanSpend keeps good lines, sorted', JSON.stringify(R.cleanSpend([{ month: '2026-12', channel: 'facebook', dollars: '$293' }, { month: '2026-11', channel: 'google_ads', dollars: '600' }]).rows)
  === JSON.stringify([{ month: '2026-11', channel: 'google_ads', dollars: 600 }, { month: '2026-12', channel: 'facebook', dollars: 293 }]));
ok('cleanSpend refuses a second line for the same month and channel', /two lines/.test(R.cleanSpend([{ month: '2026-12', channel: 'facebook', dollars: 1 }, { month: '2026-12', channel: 'facebook', dollars: 2 }]).error));
ok('cleanSpend refuses words for dollars', /number/.test(R.cleanSpend([{ month: '2026-12', channel: 'facebook', dollars: 'lots' }]).error));
ok('cleanSpend drops empty lines', R.cleanSpend([{ month: '', channel: 'facebook', dollars: '' }]).rows.length === 0);

/* page wiring, words */
const page = fs.readFileSync(__dirname + '/../index.html', 'utf8'), src = fs.readFileSync(__dirname + '/../referral-scorecard.js', 'utf8');
ok('script loaded', page.includes('<script src="referral-scorecard.js?v=1"></script>'));
ok('the card sits on Reports, hidden until the switch', /id="repScorecardCard"[^>]*display:none/.test(page) && page.includes("RefScore.refresh()"));
ok('settings section and its switch', page.includes('data-set="growth-sources"') && page.includes('RefScore.toggleLive(this)') && page.includes('RefScore.settingsFill()'));
const words = src.split('\n').filter(x => /'[^']*[a-z]{3}[^']*'/.test(x)).join('\n');
ok('no em dash in the module', !src.includes('\u2014'));
ok('no "plain language"', !/plain language/i.test(src));
ok('never the CRM vendor\'s name', !/gohighlevel|high ?level/i.test(src + page.match(/growth-sources[^]*?<\/div>\s*<\/div>/)[0]));
ok('no sentence starts with "And"', !/[.!?]\s+And\s/.test(words));
console.log(p + ' passed, ' + f + ' failed'); process.exit(f ? 1 : 0);
