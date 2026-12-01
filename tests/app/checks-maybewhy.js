// Big batch pick 12 (2026-12-01): a Maybe says why. Each Maybe in Copies found gets a short
// reason from its numbers: cropped tight, next frame, small picture, few details, preview only,
// found by fingerprint.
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
  const w = await page.evaluate(() => {
    const m = (x) => ppMaybeWhy({ match: 'maybe', status: 'new', w: 1200, h: 800, pct: 80, inl: 90, mid: 0.8, ...x });
    return {
      crop: m({ pct: 41, mid: 0.9 }), frame: m({ pct: 55, mid: 0.2 }), small: m({ w: 320, h: 240 }), few: m({ pct: 85, inl: 22 }),
      prev: m({ from: 'preview' }), lib: m({ via: 'library' }), alike: m({ by: 'Keep searching (look-alike frame)' }), cover: m({ cover: 1 }),
      same: ppMaybeWhy({ match: 'same', status: 'new' }), done: ppMaybeWhy({ match: 'maybe', status: 'stolen' }),
    };
  });
  ok(/cropped tight/.test(w.crop) && /41%/.test(w.crop), 'Cropped tight: ' + w.crop);
  ok(/next frame/.test(w.frame), 'Next frame: ' + w.frame);
  ok(/Small picture \(240 px\)/.test(w.small), 'Small picture: ' + w.small);
  ok(/only 22 matching details/.test(w.few), 'Few details: ' + w.few);
  ok(/small preview/.test(w.prev) && /another photo/.test(w.lib) && /look-alike frame/.test(w.alike) && /cover/.test(w.cover), 'Preview only, fingerprint, look-alike frame, post cover');
  ok(w.same === '' && w.done === '', 'Only open Maybes get a reason');
  // On the rows.
  const rows = await page.evaluate(async () => {
    const cs = (await FC.DB.all('copies')).filter(c => c.status === 'new').slice(0, 3);
    for (const c of cs) { c.match = 'maybe'; c.pct = 38; c.mid = 0.9; c.w = 900; c.h = 600; c.inl = 80; }
    await FC.DB.putMany('copies', cs); FC.touch('copies');
    return cs.map(c => c.id);
  });
  await page.goto(url('app.html#found')); await page.waitForTimeout(2500);
  const shown = await page.evaluate(() => [...document.querySelectorAll('.crow .mwhy')].map(e => e.textContent));
  ok(shown.length >= 1 && /Why Maybe/.test(shown[0]), 'The rows show "Why Maybe" (' + shown.length + ')');
  if (process.env.SHOT) await (await page.$('.crow .mwhy')).evaluate(e => e.closest('.crow').scrollIntoView({ block: 'center' })), await page.screenshot({ path: process.env.SHOT });
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
