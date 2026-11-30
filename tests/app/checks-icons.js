// Icon tiles (the coloured squares with a white icon) keep the icon dead center on every page,
// whatever the row around them says (Ben, 2026-11-30: the Keep searching tiles had their icon
// stuck at the top of the square). Also checks the tile sits level with its text on the Keep
// searching number tiles and Today's card.
process.env.NP = process.env.NP || '600'; process.env.NC = process.env.NC || '120';
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const PAGES = ['app.html#home', 'app.html#found', 'app.html#keep', 'app.html#keep?tab=progress', 'app.html#searches', 'app.html#credit', 'app.html#watching', 'app.html#owners', 'app.html#clients', 'app.html#library', 'app.html#capture', 'app.html#weekly', 'app.html#tools', 'app.html#settings', 'app.html#stats', 'popup.html', 'verify.html', 'inspect.html'];
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1440, height: 1000 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);
  await seed(page);
  await page.evaluate(async () => { await FC.setKeep({ on: true, pace: 'Faster', hours: 'all' }); });
  let seen = 0;
  for (const r of PAGES) {
    await page.goto(url(r)); await page.waitForTimeout(1500);
    const bad = await page.evaluate(() => {
      const out = []; let n = 0;
      for (const e of document.querySelectorAll('.ksq,.ss-ci,.skok')) {
        const s = e.querySelector(':scope>svg'), a = e.getBoundingClientRect(); if (!s || !a.width) continue;
        const b = s.getBoundingClientRect(); n++;
        const dx = (b.x + b.width / 2) - (a.x + a.width / 2), dy = (b.y + b.height / 2) - (a.y + a.height / 2);
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1 || Math.abs(a.width - a.height) > 1) out.push(`${e.parentElement.className} (${Math.round(dx)}, ${Math.round(dy)})`);
      }
      return { n, out };
    });
    seen += bad.n;
    ok(!bad.out.length, `${r}: ${bad.n} icon tiles, icons centered${bad.out.length ? ' — off: ' + bad.out.join('; ') : ''}`);
  }
  ok(seen > 30, 'Enough icon tiles were checked (' + seen + ')');
  await page.goto(url('app.html#keep')); await page.waitForSelector('#keepTiles .kt2', { timeout: 60000 }); await page.waitForTimeout(800);
  const lv = await page.evaluate(() => [...document.querySelectorAll('#keepTiles .kt2, #keepFifty .kf1')].map(t => {
    const q = t.querySelector('.ksq').getBoundingClientRect(), x = t.querySelector('.ksq + span').getBoundingClientRect();
    return { mid: Math.round((q.y + q.height / 2) - (x.y + x.height / 2)), gap: Math.round(x.x - q.right), w: Math.round(q.width) };
  }));
  ok(lv.length === 5 && lv.every(o => Math.abs(o.mid) <= 3 && o.gap >= 12 && o.w >= 40), 'Keep searching tiles and Today\'s card: tile level with its text, at least 12 px gap, full size (' + JSON.stringify(lv) + ')');
  await ctx.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
