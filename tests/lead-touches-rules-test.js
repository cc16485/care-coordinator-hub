/* lead-touches-rules.js (2026-12-01 lead follow-up). node tests/lead-touches-rules-test.js · made-up people only. */
require('../lead-rules.js');
const T = require('../lead-touches-rules.js');
let pass = 0, fail = 0;
const ok = (name, cond, detail) => { if(cond){ pass++; } else { fail++; console.log('FAIL', name, detail === undefined ? '' : JSON.stringify(detail).slice(0, 400)); } };

/* Chicago times as ISO (December = CST, UTC-6) */
const C = (day, hm) => T.at(day, hm);
const SETTINGS = { lead_shifts:{ live:true, people:[
  { name:'Krissy', email:'k@example.com', start:'06:00', end:'12:00', days:[1, 2, 3, 4, 5] },
  { name:'Marla', email:'m@example.com', start:'12:00', end:'17:00', days:[1, 2, 3, 4, 5] } ] } };

/* time */
ok('at: 9 AM Chicago in December is 15:00 UTC', C('2026-12-01', '09:00') === '2026-12-01T15:00:00.000Z', C('2026-12-01', '09:00'));
ok('at: 9 AM Chicago in July is 14:00 UTC', C('2026-07-01', '09:00') === '2026-07-01T14:00:00.000Z', C('2026-07-01', '09:00'));

/* who owns a new lead */
ok('shift: Tue 9 AM is Krissy', T.onShift(SETTINGS, C('2026-12-01', '09:00')) === 'Krissy');
ok('shift: Tue 1 PM is Marla', T.onShift(SETTINGS, C('2026-12-01', '13:00')) === 'Marla');
ok('shift: noon exactly is Marla', T.onShift(SETTINGS, C('2026-12-01', '12:00')) === 'Marla');
ok('shift: 7 PM is nobody (a turn)', T.onShift(SETTINGS, C('2026-12-01', '19:00')) === null);
ok('shift: Saturday is nobody (a turn)', T.onShift(SETTINGS, C('2026-12-05', '10:00')) === null);
ok('shift: someone out is skipped', T.onShift(SETTINGS, C('2026-12-01', '09:00'), { isOut:n => n === 'Krissy' }) === null);
ok('cover: owner in works her own', T.coveredBy('Krissy', SETTINGS, { isOut:() => false }) === 'Krissy');
ok('cover: owner out, the other covers', T.coveredBy('Krissy', SETTINGS, { isOut:n => n === 'Krissy' }) === 'Marla');

/* the five tries */
const base = (o) => Object.assign({ id:'L1', first_name:'Dana', last_name:'Example', phone:'+14175550100', status:'New', created_at:C('2026-12-01', '09:00'), contact_events:[] }, o || {});
const ev = (day, hm, o) => Object.assign({ at:C(day, hm), actor:'human', direction:'out', channel:'call', outcome:'voicemail', by:'k@example.com' }, o || {});
let l = base();
let t = T.touch(l, { now:C('2026-12-01', '09:05') });
ok('tries: a new lead is try 1, due now', t.kind === 'try' && t.try_n === 1 && t.due, t);
l = base({ contact_events:[ev('2026-12-01', '09:10'), ev('2026-12-01', '09:12', { channel:'sms', outcome:'sent' })] });
ok('tries: a call and the text right after are one try', T.triesSince(l, null).length === 1);
t = T.touch(l, { now:C('2026-12-01', '15:00') });
ok('tries: try 2 is tomorrow 8 AM, not due today', t.kind === 'try' && t.try_n === 2 && !t.due && t.day === '2026-12-02', t);
t = T.touch(l, { now:C('2026-12-02', '08:30') });
ok('tries: try 2 is due tomorrow morning', t.due && t.try_n === 2, t);
l = base({ contact_events:[ev('2026-12-01', '09:10'), ev('2026-12-02', '09:00'), ev('2026-12-04', '09:00', { channel:'sms', outcome:'sent' }), ev('2026-12-08', '09:00')] });
t = T.touch(l, { now:C('2026-12-10', '09:00') });
ok('tries: try 5 is 7 days after try 4 (Dec 15) and is the last', t.try_n === 5 && t.day === '2026-12-15' && /last/.test(t.words) && t.channel === 'text', t);
l.contact_events.push(ev('2026-12-15', '10:00', { channel:'sms', outcome:'sent' }));
t = T.touch(l, { now:C('2026-12-16', '09:00') });
ok('tries: after five, close as Unable to reach', t.kind === 'park', t);
l = base({ contact_events:[ev('2026-12-01', '09:10'), { at:C('2026-12-01', '18:00'), actor:'family', direction:'in', channel:'sms', outcome:'reply' }] });
t = T.touch(l, { now:C('2026-12-02', '08:00') });
ok('reply: a family text after our try comes first', t.kind === 'reply' && t.due && t.channel === 'text', t);
l = base({ first_human_contact_at:C('2026-12-01', '10:00'), contact_events:[ev('2026-12-01', '10:00', { outcome:'connected' })] });
t = T.touch(l, { now:C('2026-12-01', '16:00') });
ok('talked: the count starts over, next try the day after the talk', t.kind === 'try' && t.try_n === 1 && t.day === '2026-12-02' && t.after === 'talked', t);

l = base({ contact_events:[{ at:C('2026-12-01', '10:00'), actor:'family', direction:'in', channel:'call', outcome:'connected' }] });
t = T.touch(l, { now:C('2026-12-01', '16:00') });
ok('talked: an inbound call we answered is not a reply waiting', t.kind === 'try' && t.after === 'talked', t);
l = base({ contact_events:[ev('2026-12-01', '09:10'), { at:C('2026-12-01', '11:00'), actor:'family', direction:'in', channel:'call', outcome:'missed' }] });
ok('reply: a missed call back from them is waiting on us', T.touch(l, { now:C('2026-12-01', '12:00') }).kind === 'reply');

/* their wish */
l = base({ contact_wish:{ how:'text', start:'15:00', end:'18:00', said:'text me after 3, I am at work', from:'Dec 1 call', by:'hub' }, contact_events:[ev('2026-12-01', '09:10')] });
t = T.touch(l, { now:C('2026-12-02', '09:00') });
ok('wish: the try waits for their window (after 3 PM) and texts first', t.kind === 'try' && !t.due && T.chicago(t.at).hm === '15:00' && t.channel === 'text', t);
ok('wish: words', /Text/.test(T.wishWords(l)) && /3 PM to 6 PM/.test(T.wishWords(l)), T.wishWords(l));
l = base({ contact_wish:{ not_before:'2026-12-08', words:'Call after the hearing, early December', by:'hub' } });
t = T.touch(l, { now:C('2026-12-02', '09:00') });
ok('wish: not before a date', t.day === '2026-12-08' && !t.due, t);
ok('wish: none is null', T.wish(base()) === null);

/* a promise from LeadRules wins */
l = base({ promised_callback_at:'2026-12-03T10:00:00', contact_events:[ev('2026-12-01', '09:10')] });
t = T.touch(l, { now:C('2026-12-03', '11:00') });
ok('promise: we said we would call back, it comes first', t.kind === 'promise' && t.due, t);

/* closed leads are quiet */
ok('closed: Lost is quiet', T.touch(base({ status:'Lost' }), { now:C('2026-12-02', '09:00') }).kind === 'none');
ok('closed: do not contact is quiet', T.touch(base({ do_not_contact:true }), { now:C('2026-12-02', '09:00') }).kind === 'none');

/* the lists */
const L = [
  base({ id:'a', assigned_coordinator:'Krissy' }),
  base({ id:'b', assigned_coordinator:'Marla', lead_temp:{ v:'hot' } }),
  base({ id:'c', assigned_coordinator:'Krissy', contact_events:[ev('2026-12-02', '08:30')] }),
  base({ id:'d', assigned_coordinator:'Krissy', status:'Lost' })
];
let tl = T.touchesFor(L, 'Krissy', { now:C('2026-12-02', '09:00'), settings:SETTINGS, isOut:() => false });
ok('list: Krissy has her one due family, and one done today', tl.due.length === 1 && tl.due[0].lead.id === 'a' && tl.done.length === 1 && tl.done[0].lead.id === 'c', [tl.due.map(x => x.lead.id), tl.done.map(x => x.lead.id)]);
tl = T.touchesFor(L, 'Krissy', { now:C('2026-12-02', '09:00'), settings:SETTINGS, isOut:n => n === 'Marla' });
ok('list: Marla off, Krissy covers her family (hot first)', tl.due.length === 2 && tl.due[0].lead.id === 'b' && tl.due[0].covering === 'Marla', tl.due.map(x => [x.lead.id, x.covering]));
const un = T.untouchedToday(L, { now:C('2026-12-02', '16:30') });
ok('4:30: the two families nobody touched today', un.map(x => x.id).sort().join() === 'a,b', un.map(x => x.id));

/* the text */
const hospice = base({ first_name:'', phone:'+14175550199', interest_notes:'Overnight care for a 95-year-old on hospice.', first_human_contact_at:C('2026-11-30', '17:09'), contact_events:[ev('2026-11-30', '17:09', { outcome:'connected' })] });
let txt = T.draftText(hospice, { me:'Krissy Example', now:C('2026-12-01', '09:00') });
ok('text: gentle check-in, the overnight page, offer questions', /gently check in/.test(txt) && /mo-care\.com\/services\/overnight-care/.test(txt) && /questions have come up/.test(txt), txt);
ok('text: no shift times, no STOP line, no em dash', !/7 ?PM/i.test(txt) && !/STOP/.test(txt) && txt.indexOf('—') < 0, txt);
ok('text: no name heard, says Hi with no name', /^Hi, this is Krissy with Caring Companions\./.test(txt), txt);
txt = T.draftText(base({ funding_source:'va' }), { me:'Marla', now:C('2026-12-01', '13:00') });
ok('text: a veteran gets the VA page', /guides\/va-benefits-for-home-care/.test(txt) && /When is a good time to call\?/.test(txt), txt);
txt = T.draftText(base({ client_first_name:'Rose', interest_notes:'Mom has dementia', first_human_contact_at:C('2026-11-18', '13:00'), contact_events:[ev('2026-11-18', '13:00', { outcome:'connected' })] }), { me:'Marla', now:C('2026-12-01', '13:00') });
ok('text: memory loss gets the dementia page and names the client', /care-paths\/dementia/.test(txt) && /how Rose is doing/.test(txt), txt);
txt = T.draftText(base({ our_promise:{ words:'to call back in early December, after the hearing', done:false } }), { me:'Marla', now:C('2026-12-01', '13:00') });
ok('text: a promise is kept in the words', /We promised to check back with you early December, after the hearing/.test(txt), txt);
const fresh = base({ next_text:{ text:'Hi Dana, this is {me}. A fresh draft.', at:C('2026-12-01', '10:00') }, contact_events:[ev('2026-12-01', '09:10')] });
ok('text: a fresh AI draft wins', T.draftText(fresh, { me:'Marla Example' }) === 'Hi Dana, this is Marla. A fresh draft.');
fresh.contact_events.push(ev('2026-12-01', '11:00'));
ok('text: an AI draft older than the newest touch is not used', !/fresh draft/.test(T.draftText(fresh, { me:'Marla' })));

/* what the reader may write */
l = base({ lead_temp:{ v:'warm', by:'k@example.com', by_name:'Krissy' }, contact_wish:{ how:'call', by:'k@example.com', words:'Call her husband' } });
let ch = T.applyRead(l, { wish:{ how:'text', words:'Text only' }, temp:{ v:'hot', why:'starting Monday' }, ended:'She will talk to her family', promise:'to send the overnight page', from:'Dec 1 call' }, { now:C('2026-12-01', '10:00') });
ok('read: a person\'s wish and temperature are kept', l.contact_wish.words === 'Call her husband' && l.lead_temp.v === 'warm' && ch.indexOf('wish') < 0 && ch.indexOf('temp') < 0, [l.contact_wish, l.lead_temp, ch]);
ok('read: how it ended and our promise are saved', l.call_ended.words === 'She will talk to her family' && l.our_promise.words === 'to send the overnight page', [l.call_ended, l.our_promise]);
l = base();
T.applyRead(l, { wish:{ how:'text', start:'15:00' }, temp:{ v:'Hot', why:'mom home Friday' }, from:'Dec 1 call' }, { now:C('2026-12-01', '10:00') });
ok('read: the Hub sets wish and Hot when nobody has', l.contact_wish.by === 'hub' && l.contact_wish.start === '15:00' && l.lead_temp.v === 'hot' && l.lead_temp.by === 'hub', [l.contact_wish, l.lead_temp]);
l = base({ status:'Contacted' });
ch = T.applyRead(l, { close:{ key:'price', said:'we cannot afford it' }, from:'Dec 1 call' }, { now:C('2026-12-01', '10:00') });
ok('close: switch off, only a suggestion', l.status === 'Contacted' && l.close_suggest && l.close_suggest.key === 'price' && ch.indexOf('close_suggest') > -1, l);
ch = T.applyRead(l, { close:{ key:'hospice_deceased', said:'he passed away last week' }, from:'Dec 1 call' }, { now:C('2026-12-01', '10:00'), autoClose:true });
ok('close: switch on, closed with the reason and their words', l.status === 'Lost' && l.lost_reason_key === 'hospice_deceased' && /passed away/.test(l.lost_detail) && l.hub_closed && ch.indexOf('closed') > -1, l);
ok('close: undo brings it back', T.undoClose(l, 'Samantha', C('2026-12-01', '11:00')) && l.status === 'Contacted' && !l.lost_reason && !l.hub_closed && l.hub_closed_undone, l);
l = base({ status:'New' });
T.applyRead(l, { close:{ key:'referred_cds', said:'can my daughter be paid' } }, { autoClose:true });
ok('close: a CDS referral is never closed by the Hub', l.status === 'New' && !l.close_suggest, l);
T.applyRead(l, { close:{ key:'do_not_contact', said:'please stop calling' } }, { autoClose:true, now:C('2026-12-01', '12:00') });
ok('close: stop calling closes and sets do not contact', l.status === 'Lost' && l.do_not_contact === true, l);
l = base(); T.setWish(l, { how:'call', start:'09:00', end:'11:00', words:'Mornings, call' }, 'Krissy', C('2026-12-01', '10:00'));
ok('setWish: a person\'s wish sticks', l.contact_wish.by === 'Krissy' && T.fits(l, C('2026-12-02', '10:00')) && !T.fits(l, C('2026-12-02', '13:00')), l.contact_wish);

/* fixes from the server review (2026-12-01) */
l = base({ our_promise:{ words:'to call back Monday', done:false } });
T.applyRead(l, { promise:'to send the price sheet', promise_kept:true, from:'Dec 1 call' }, { now:C('2026-12-01', '10:00') });
ok('fix 1: kept marks the old promise, the new one stays open', l.our_promise.words === 'to send the price sheet' && l.our_promise.done === false, l.our_promise);
const mixed = base({ next_text:{ text:'AI draft {me}', at:'2026-12-01T16:00:00+00:00' }, contact_events:[{ at:'2026-12-01T15:59:59.000Z', actor:'human', direction:'out', channel:'call', outcome:'voicemail' }] });
ok('fix 2: an AI draft with +00:00 time still wins over an older .000Z touch', T.draftText(mixed, { me:'Marla' }) === 'AI draft Marla', T.draftText(mixed, { me:'Marla' }));
l = base({ contact_wish:{ start:'18:30', words:'after 6:30, she works days', by:'hub' }, contact_events:[ev('2026-12-01', '09:10')] });
t = T.touch(l, { now:C('2026-12-02', '09:00') });
ok('fix 3: "after 6:30 PM" is honored (until 8 PM, never later)', T.chicago(t.at).hm === '18:30' && T.fits(l, C('2026-12-02', '19:30')) && !T.fits(l, C('2026-12-02', '20:30')), [t, T.chicago(t.at)]);
txt = T.draftText(base({ our_promise:{ words:'to send the price sheet', done:false } }), { me:'Marla' });
ok('fix 4: a promise that is not a call back reads well', /I said I would send the price sheet, and I wanted to see/.test(txt), txt);
ok('fix 5: spam is closed', T.closed(base({ spam:{ at:'2026-12-01' } })) && !T.closed(base({ spam:false })));

/* stop follow-up (Samantha 2026-12-01: dismiss a follow-up we do not want to make) */
l = base({ owner:'Krissy', assigned_to:'Krissy', contact_events:[ev('2026-12-01', '09:10')] });
ok('stop: due before the stop', T.touch(l, { now:C('2026-12-02', '09:00') }).due);
T.stopFollowUp(l, 'Not interested right now', 'k@example.com', C('2026-12-02', '09:30'));
ok('stop: stopped', T.stopped(l) && l.touch_stop.why === 'Not interested right now');
ok('stop: no touch, not due', T.touch(l, { now:C('2026-12-03', '09:00') }).kind === 'none');
ok('stop: not on anyone\'s list', ['Krissy', 'Marla'].every(n => T.touchesFor([l], n, { now:C('2026-12-03', '09:00'), settings:SETTINGS }).due.length === 0));
ok('stop: not in the 4:30 check', T.untouchedToday([l], { now:C('2026-12-03', '16:30') }).length === 0);
ok('stop: the lead itself stays open', !T.closed(l) && l.status === 'New');
const back = JSON.parse(JSON.stringify(l)); back.contact_events.push({ at:C('2026-12-04', '10:00'), actor:'family', direction:'in', channel:'sms', outcome:'received' });
ok('stop: a family text after the stop brings them back as a reply', !T.stopped(back) && T.touch(back, { now:C('2026-12-04', '10:05') }).kind === 'reply', T.touch(back, { now:C('2026-12-04', '10:05') }));
const old = JSON.parse(JSON.stringify(l)); old.contact_events.unshift({ at:C('2026-12-01', '08:00'), actor:'family', direction:'in', channel:'sms', outcome:'received' });
ok('stop: a family text from before the stop does not', T.stopped(old));
ok('stop: restart puts them back and keeps the history', T.restartFollowUp(l, 'm@example.com', C('2026-12-05', '09:00')) && !T.stopped(l) && l.touch_stop_history.length === 1 && T.touch(l, { now:C('2026-12-05', '09:00') }).kind !== 'none');

/* INACTIVE (Samantha 2026-12-01 "Yes, build it") */
const talkedOn = (day) => ({ at:C(day, '10:00'), actor:'human', direction:'out', channel:'call', outcome:'connected', by:'k@example.com' });
let q = base({ created_at:C('2026-10-01', '09:00'), contact_events:[talkedOn('2026-10-20')] });
ok('inactive: talked 29 days ago, still active', T.inactive(q, { now:C('2026-11-18', '09:00') }) === null, T.inactive(q, { now:C('2026-11-18', '09:00') }));
let ia = T.inactive(q, { now:C('2026-11-19', '09:00') });
ok('inactive: 30 days with no real contact', ia && ia.key === 'quiet' && /30 days/.test(ia.words), ia);
ok('inactive: our own unanswered tries do not restart the 30 days', (T.inactive(base({ created_at:C('2026-10-01', '09:00'), contact_events:[talkedOn('2026-10-20'), ev('2026-11-10', '09:00'), ev('2026-11-12', '09:00')] }), { now:C('2026-11-25', '09:00') }) || {}).key === 'quiet');
ok('inactive: a check-back date keeps them active until 30 days after it', T.inactive(Object.assign(JSON.parse(JSON.stringify(q)), { follow_up_due:'2026-12-15', follow_up_kind:'check_back' }), { now:C('2026-12-01', '09:00') }) === null,
  T.inactive(Object.assign(JSON.parse(JSON.stringify(q)), { follow_up_due:'2026-12-15', follow_up_kind:'check_back' }), { now:C('2026-12-01', '09:00') }));
ok('inactive: only at new or talking (an assessment stage never goes)', T.inactive(q, { now:C('2026-12-01', '09:00'), stage:'assessment' }) === null && !!T.inactive(q, { now:C('2026-12-01', '09:00'), stage:'talking' }));
ok('inactive: off the touches list', T.touchesFor([Object.assign(q, { assigned_coordinator:'Krissy' })], 'Krissy', { now:C('2026-12-01', '09:00'), settings:SETTINGS }).due.length === 0);
let five = base({ created_at:C('2026-12-01', '09:00'), contact_events:[ev('2026-12-01', '09:10'), ev('2026-12-02', '09:00'), ev('2026-12-04', '09:00'), ev('2026-12-08', '09:00'), ev('2026-12-15', '09:00')] });
ok('inactive: five tries, the day of the last try it is still on the list', T.inactive(five, { now:C('2026-12-15', '15:00') }) === null);
ia = T.inactive(five, { now:C('2026-12-16', '09:00') });
ok('inactive: five tries, no answer, the next day', ia && ia.key === 'no_answer', ia);
let st2 = T.stopFollowUp(base(), 'Already has care', 'k@example.com', C('2026-12-01', '10:00'));
ok('inactive: a stopped follow-up', (T.inactive(st2, { now:C('2026-12-01', '11:00') }) || {}).key === 'stopped');
const fam = JSON.parse(JSON.stringify(q)); fam.contact_events.push({ at:C('2026-12-02', '10:00'), actor:'family', direction:'in', channel:'sms', outcome:'received' });
ok('inactive: a family text brings them back by itself, as a reply', T.inactive(fam, { now:C('2026-12-02', '10:05') }) === null && T.touch(fam, { now:C('2026-12-02', '10:05') }).kind === 'reply');
T.bringBack(q, 'm@example.com', C('2026-12-01', '09:00'));
let bt = T.touch(q, { now:C('2026-12-01', '09:01') });
ok('bring back: active again, try 1 due now', T.inactive(q, { now:C('2026-12-01', '09:01') }) === null && bt.kind === 'try' && bt.try_n === 1 && bt.due, bt);
ok('bring back: the 30 days start again from then', T.inactive(q, { now:C('2026-12-30', '09:00') }) === null && !!T.inactive(q, { now:C('2026-12-31', '09:00') }));
T.bringBack(st2, 'm@example.com', C('2026-12-02', '09:00'));
ok('bring back: clears a stopped follow-up and keeps its history', !st2.touch_stop && st2.touch_stop_history.length === 1 && T.inactive(st2, { now:C('2026-12-02', '09:01') }) === null);

/* one owner for every new lead, and first-call cover (2026-12-17, her "B") */
{
  const SH = { lead_shifts:{ live:true, owner:'mary', people:[{ name:'Krystal', start:'06:00', end:'12:00', days:[1, 2, 3, 4, 5] }, { name:'Mary', start:'12:00', end:'17:00', days:[1, 2, 3, 4, 5] }] } };
  const NO = { lead_shifts:Object.assign({}, SH.lead_shifts, { owner:'' }) };
  const maryOut = { isOut:n => /^mary/i.test(n) }, kOut = { isOut:n => /^krystal/i.test(n) };
  ok('owner: read from the settings, by first name, any case', T.shiftSettings(SH).owner === 'Mary' && T.shiftSettings(NO).owner === '' && T.shiftSettings({ lead_shifts:Object.assign({}, SH.lead_shifts, { owner:'Zed' }) }).owner === '');
  ok('owner: every new lead is hers, morning, afternoon, night and weekend', ['2026-12-22T15:00:00Z', '2026-12-22T20:00:00Z', '2026-12-23T04:00:00Z', '2026-12-26T16:00:00Z'].every(t => T.ownerFor(SH, t) === 'Mary'));
  ok('owner: when she is out, whoever is working (or nobody: the caller takes turns)', T.ownerFor(SH, '2026-12-22T15:00:00Z', maryOut) === 'Krystal' && T.ownerFor(SH, '2026-12-26T16:00:00Z', maryOut) === null);
  ok('owner: none set = whoever is working, as before', T.ownerFor(NO, '2026-12-22T15:00:00Z') === 'Krystal' && T.ownerFor(NO, '2026-12-22T20:00:00Z') === 'Mary');
  ok('working: inside her own hours only', T.working(SH, 'Mary', '2026-12-22T20:00:00Z') && !T.working(SH, 'Mary', '2026-12-22T15:00:00Z') && !T.working(SH, 'Mary', '2026-12-26T20:00:00Z') && !T.working(SH, 'Zed', '2026-12-22T20:00:00Z'));
  const fc = (t, o, who) => T.firstCall(SH, who || 'Mary', t, o);
  ok('first call: Tue 9 AM she is not in, Krystal covers', fc('2026-12-22T15:00:00Z').off === true && fc('2026-12-22T15:00:00Z').cover === 'Krystal');
  ok('first call: Tue 1 PM she is in, no cover', fc('2026-12-22T19:00:00Z').off === false && fc('2026-12-22T19:00:00Z').cover === '');
  ok('first call: Tue 5:30 PM and Saturday nobody is in: off, no cover', fc('2026-12-22T23:30:00Z').off === true && fc('2026-12-22T23:30:00Z').cover === '' && fc('2026-12-26T16:00:00Z').off === true && fc('2026-12-26T16:00:00Z').cover === '');
  ok('first call: Krystal out at 9 AM: off, no cover', fc('2026-12-22T15:00:00Z', kOut).off === true && fc('2026-12-22T15:00:00Z', kOut).cover === '');
  ok('first call: a lead that is Krystal\'s is never covered this way', fc('2026-12-22T19:00:00Z', null, 'Krystal').off === false);
  ok('first call: no one owner set, or the switch off = nothing changes', T.firstCall(NO, 'Mary', '2026-12-22T15:00:00Z').off === false && T.firstCall({ lead_shifts:Object.assign({}, SH.lead_shifts, { live:false }) }, 'Mary', '2026-12-22T15:00:00Z').off === false);
}

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
