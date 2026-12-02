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
    return { missGood, missNone, up, typed, dmg: dmg && dmg.title };
  });
  ok(!r.missGood.length, 'Every way of writing reg 11.3.20 is read' + (r.missGood.length ? ': missed ' + r.missGood.join(' | ') : ''));
  ok(!r.missNone.length, 'Shoot date ranges and names without a reg date give no date' + (r.missNone.length ? ': wrongly read ' + r.missNone.join(' | ') : ''));
  ok(r.up && r.up.app === '1-9708272378' && r.up.date === '2020-11-03', 'A folder two levels above the photo gives the number and date: ' + JSON.stringify(r.up));
  ok(r.typed && r.typed.app === '1-1111111111' && r.typed.date === '2020-11-03', 'A typed-in number stays, the date comes from the folder above: ' + JSON.stringify(r.typed));
  ok(/Statutory/.test(r.dmg || ''), 'Damages then gives an answer: ' + r.dmg);
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
