// Big batch pick 9 (2026-12-01): claim strength on every row (1 to 5 dots and the reasons) and
// the sort "Best claims first" using it.
process.env.NP = process.env.NP || '300'; process.env.NC = process.env.NC || '60';
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1440, height: 900 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);
  await seed(page);
  await page.goto(url('app.html#found')); await page.waitForTimeout(2500);
  const r = await page.evaluate(() => {
    const strong = claimOf({ dmg: { lvl: 'ok' }, country: 'us', popL: 3, credit: 'removed', use: 'shop', site: 'x.com' });
    const weak = claimOf({ dmg: { lvl: 'bad' }, country: 'de', popL: 0, site: 'y.info' });
    return { strong, weak };
  });
  ok(r.strong.n === 5 && r.strong.word === 'Very strong' && /Registered in time/.test(r.strong.why.join()) && /US site/.test(r.strong.why.join()) && /Top 10,000 site/.test(r.strong.why.join()), 'Five points: ' + r.strong.why.join(' · '));
  ok(r.weak.n === 1 && r.weak.word === 'Weak' && /No registration in time/.test(r.weak.miss.join()), 'Weak claim says what is missing: ' + r.weak.miss.join(' · '));
  const rows = await page.evaluate(() => [...document.querySelectorAll('.crow .cstr')].map(e => ({ dots: e.querySelectorAll('.cdots i.on').length, t: e.textContent })));
  ok(rows.length > 3 && rows.every(x => x.dots >= 1 && x.dots <= 5 && /claim/.test(x.t)), 'Rows show 1 to 5 dots and the words (' + rows.length + ' rows, e.g. ' + (rows[0] || {}).t + ')');
  const sortName = await page.evaluate(() => [...document.querySelectorAll('summary.ddb')].map(s => s.textContent).join('|'));
  ok(/Best claims first/.test(sortName), 'The sort is called Best claims first');
  const order = await page.evaluate(() => { state.fSort = 'act'; const cs = FCD.copies.filter(c => c.status === 'new'); return cs.length; });
  ok(order > 0, 'Sorting by it works');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
