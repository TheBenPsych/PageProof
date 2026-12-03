// 2026-12-02 (Ben): no claim steps after Stolen. Stolen works like Licensed (the next copy opens).
// A Stolen copy's panel has Portal lines (the legal portal form) and Mark sent to legal.
// Not finished = Stolen and not sent to legal yet. One at a time stays in One at a time.
const { start } = require('./h.js');
process.env.NP = 300; process.env.NC = 120;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page);
  await page.evaluate(async () => { const k = {}; for (const c of await FC.allCopies()) k[FC.baseOf(c.site)] = 'company'; await FC.meta.set('siteKinds', k); });
  const st = id => page.evaluate(async id => (await FC.DB.get('copies', id)).status, id);
  const cl = id => page.evaluate(async id => ((await FC.meta.get('claims')) || {})[id] || {}, id);
  const tabN = f => page.evaluate(f => { const b = [...document.querySelectorAll('[data-act="ffilter"]')].find(x => x.dataset.v === f); return b ? +b.querySelector('span').textContent : -1; }, f);
  await page.goto(url('app.html#found')); await page.waitForTimeout(1800);
  const nf0 = await tabN('Not finished');
  ok(nf0 >= 0, 'Copies found has a Not finished tab (' + nf0 + ')');
  const id = await page.locator('.frow[data-act="openrow"]').first().getAttribute('data-v');
  await page.evaluate(id => ACTS.openrow(id), id); await page.waitForTimeout(900);
  await page.locator('.dfoot [data-act="dverdict"][data-v="stolen"]').click(); await page.waitForTimeout(1500);
  ok(await st(id) === 'stolen', 'Stolen is saved');
  ok(await page.evaluate(id => state.open && state.open !== id, id), 'the next copy opens, like Licensed');
  ok(await page.evaluate(() => !document.getElementById('claimsteps')), 'no claim steps anywhere');
  ok(await tabN('Not finished') === nf0 + 1, 'it counts in Not finished');
  await page.locator('[data-act="ffilter"][data-v="Not finished"]').click(); await page.waitForTimeout(1000);
  ok(await page.locator(`.frow[data-v="${id}"]`).count() === 1, 'it is listed in Not finished');
  ok(await page.evaluate(id => !/Continue/.test(document.querySelector(`.frow[data-v="${id}"] .acts`).textContent), id), 'its row has no Continue button');
  await page.evaluate(id => ACTS.openrow(id), id); await page.waitForTimeout(1200);
  const foot = await page.evaluate(() => [...document.querySelectorAll('.drawer .clfoot button')].map(b => b.textContent.trim()));
  ok(foot.length === 2 && /Portal lines/.test(foot[0]) && /Mark sent to legal/.test(foot[1]), 'the Stolen copy has Portal lines and Mark sent to legal (' + foot.join(' | ') + ')');
  ok(await page.evaluate(() => !/Your answer/.test(document.querySelector('.drawer .dfoot').textContent) && !document.querySelector('.drawer .undoline')), 'no "Your answer" row and no Undo line in the panel');
  await page.locator('[data-act="clportal"]').click(); await page.waitForTimeout(1500);
  ok(await page.locator('#portalcard .prow').count() > 5, 'Portal lines shows the legal portal form');
  await page.locator('[data-act="clportal"]').click(); await page.waitForTimeout(1000);
  ok(await page.locator('#portalcard').count() === 0, 'a second press hides it');
  await page.locator('[data-act="clsent"]').click(); await page.waitForTimeout(1500);
  const c1 = await cl(id);
  ok(!!c1.sent, 'Mark sent to legal saves the date');
  ok(await page.evaluate(() => /Sent to legal/.test(document.querySelector('.drawer .clfoot').textContent)), 'the panel says Sent to legal');
  ok(await tabN('Not finished') === nf0, 'it leaves Not finished');
  await page.evaluate(() => undoLast()); await page.waitForTimeout(1200);
  ok(!(await cl(id)).sent, 'Undo takes Sent to legal back');
  // The ••• menu has Change answer for an answered copy.
  await page.evaluate(id => { state.open = id; return render(true); }, id); await page.waitForTimeout(900);
  await page.click('.dfoot [data-act="dmore"]'); await page.waitForTimeout(400);
  ok(await page.evaluate(() => /Change answer/.test((document.getElementById('rowMenu') || {}).textContent || '')), 'Change answer is in the ••• menu');
  await page.keyboard.press('Escape');
  // One at a time: Y stays there.
  await page.goto(url('app.html#review')); await page.waitForTimeout(2000);
  const s1 = await page.evaluate(() => document.querySelector('.rvsite h2').textContent);
  await page.keyboard.press('y'); await page.waitForTimeout(1500);
  ok(await page.evaluate(s1 => location.hash.startsWith('#review') && document.querySelector('.rvsite h2').textContent !== s1, s1), 'Y in One at a time moves to the next copy there');
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await ctx.close(); process.exit(fails ? 1 : 0);
})();
