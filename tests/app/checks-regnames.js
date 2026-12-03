// 2026-12-02 (Ben: the registration date is usually at the end of the Drive folder name, after
// "reg"): more ways of writing it are read, and the number and date come from the names of the
// photo's folder and every folder above it, even folders PageProof never stored anything for.
process.env.NP = process.env.NP || '60'; process.env.NC = process.env.NC || '20';
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);
  await seed(page);
  await page.goto(url('app.html#found')); await page.waitForTimeout(2000);
  const r = await page.evaluate(() => {
    const want = '2020-11-03';
    const good = ['Reg 11.3.20', 'reg. 11/03/2020', 'reg 110320', 'REG 11032020', 'registered 11-3-20', 'Registered on 11.3.2020', 'reg date: 11.3.20', 'reg_11.3.20', 'reg-11.3.20', 'reg 2020-11-03', 'reg Nov 3 2020', 'reg November 3, 2020', 'reg 3 Nov 2020', "reg'd 11.3.20", 'reg 11.3.20 - 1-9708272378',
      '2nd quarter reg - 3.28.20-7.9.20 - 1-9708272378 - 69 pics- reg 11.3.20'];
    const none = ['reg - 3.28.20-7.9.20', 'reg - 3.28.20', 'reg 3.28.20 - 7.9.20', 'reg 3.28.20 to 7.9.20', 'reg may 2020', 'Registered images', 'Reggie Smith 11.3.20', 'reg 1-9708272378', 'Registered 2020'];
    const missGood = good.filter(s => FC.regDateIn(s) !== want);
    const missNone = none.filter(s => FC.regDateIn(s) !== '');
    // Nothing stored for any folder: the names in the photo's address are enough.
    const up = regSync({ folder: 'Clients/Smith/2020 - 1-9708272378 reg 11.3.20/Q2/7.7.20 shoot' }, {});
    // A number typed in for the photo's own folder still comes first; the date comes from above.
    const typed = regSync({ folder: 'Clients/Smith/Q2 reg 11.3.20/7.7.20' }, { 'Clients/Smith/Q2 reg 11.3.20/7.7.20': { app: '1-1111111111', manual: true } });
    const dmg = PP_CHECKS.damages({ date: new Date(2020, 9, 1) }, up);
    // 2026-12-03: words between "reg" and the date (Ben's folder), and a likely date to confirm.
    const ben = '1.3.12 - 12.23.12 - VA 1-951-553 - 6389 pics reg by Neil on 2.3.15';
    const want2 = '2015-02-03';
    const good2 = [ben, 'registered by Neil 2/3/15', 'Registered w/ CO on 2.3.15', "reg'd by Neil, 2.3.15", 'reg by Neil (2.3.15)', 'filed 2.3.15', 'effective date 2.3.15', 'reg on Feb 3rd 2015'];
    const none2 = ['Registered images 3.4.20', 'reg by Neil - 3.4.20', 'reg 1-9708272378 11.3.20'];
    const miss2 = good2.filter(s => FC.regDateIn(s) !== want2).concat(none2.filter(s => FC.regDateIn(s) !== ''));
    const benReg = regSync({ folder: 'Clients/Slash/' + ben }, {});
    const pub = PP_CHECKS.pubDate({ name: 'SLASH STUDIO 2010 NZ95.jpg', folder: 'Clients/Slash/' + ben });
    const pubNoReg = PP_CHECKS.pubDate({ name: 'x.jpg', folder: 'Clients/Slash/VA 1-951-553 reg by Neil on 2.3.15' });
    const maybe = FC.regDateMaybe('1.3.12 - 12.23.12 - VA 1-951-553 - 6389 pics 2.3.15');
    const maybeNo = [FC.regDateMaybe('1.3.12 - 12.23.12 - VA 1-951-553 - 6.1.14 2.3.15'), FC.regDateMaybe('VA 1-951-553 2.3.15')];
    return { missGood, missNone, up, typed, dmg: dmg && dmg.title, miss2, benReg, pub: pub && [pub.date.toISOString().slice(0, 10), pub.from], pubNoReg, maybe, maybeNo };
  });
  ok(!r.miss2.length, 'Words between reg and the date are read (reg by Neil on 2.3.15)' + (r.miss2.length ? ': wrong ' + r.miss2.join(' | ') : ''));
  ok(r.benReg && r.benReg.va === 'VA 1-951-553' && r.benReg.date === '2015-02-03', "Ben's folder gives VA 1-951-553 and Feb 3, 2015: " + JSON.stringify(r.benReg));
  ok(r.pub && r.pub[0] === '2012-01-03' && /first day of the date range/.test(r.pub[1]), 'Published = first day of the range, said so: ' + JSON.stringify(r.pub));
  ok(r.pubNoReg === null, 'The registration date is never taken as the publish date');
  ok(r.maybe === '2015-02-03' && r.maybeNo.every(x => x === ''), 'One other date beside a range is offered as maybe: ' + r.maybe + ' / ' + r.maybeNo.join(','));
  // Typed in by hand: saved for the number's folder, wins over the folder name, can be removed.
  const t = await page.evaluate(async () => {
    const f = 'Clients/Slash/1.3.12 - 12.23.12 - VA 1-951-553 - 6389 pics reg by Neil on 2.3.15';
    const a = await FC.setRegDate(f, '2/4/15');
    const r1 = await FC.regFor({ folder: f + '/sub' });
    const html = regDateRow({ folder: f + '/sub', rel: 'x' }, r1);
    const b = await FC.setRegDate(f, '');
    const r2 = await FC.regFor({ folder: f + '/sub' });
    const m = await FC.setRegDate('Clients/Other/VA 1-222-333', '2015-02-03');
    const r3 = await FC.regFor({ folder: 'Clients/Other/VA 1-222-333' });
    const bad = await FC.setRegDate(f, 'hello');
    return { a, d1: r1.date, from1: r1.dateFrom, html: /Typed in by you/.test(html) && /Remove what I typed/.test(html), b, d2: r2.date, m, d3: r3.date, va3: r3.va, bad };
  });
  ok(t.a && t.d1 === '2015-02-04' && t.html, 'A typed date wins and the panel says so: ' + JSON.stringify(t));
  ok(t.b && t.d2 === '2015-02-03', 'Removing it reads the folder name again');
  ok(t.m && t.d3 === '2015-02-03' && t.va3 === 'VA 1-222-333' && !t.bad, 'Yes, use this date saves it; nonsense is refused');
  ok(!r.missGood.length, 'Every way of writing reg 11.3.20 is read' + (r.missGood.length ? ': missed ' + r.missGood.join(' | ') : ''));
  ok(!r.missNone.length, 'Shoot date ranges and names without a reg date give no date' + (r.missNone.length ? ': wrongly read ' + r.missNone.join(' | ') : ''));
  ok(r.up && r.up.app === '1-9708272378' && r.up.date === '2020-11-03', 'A folder two levels above the photo gives the number and date: ' + JSON.stringify(r.up));
  ok(r.typed && r.typed.app === '1-1111111111' && r.typed.date === '2020-11-03', 'A typed-in number stays, the date comes from the folder above: ' + JSON.stringify(r.typed));
  ok(/Statutory/.test(r.dmg || ''), 'Damages then gives an answer: ' + r.dmg);
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
