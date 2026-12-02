// 2026-12-02 (Ben: clicking or answering a copy in All copies lagged, and pages jumped while
// extra details loaded). A redraw now keeps every part of the page that did not change: opening,
// stepping and closing a copy only draw the panel, an answer only takes its row away, rows keep
// their loaded pictures, the panel keeps its scroll while details fill in, and the lit-up row is
// always the open copy.
const { start } = require('./h.js');
process.env.NP = 400; process.env.NC = 200;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1400, height: 900 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page);
  await page.goto(url('app.html#found')); await page.waitForTimeout(1500);
  await page.evaluate(() => render(true)); await page.waitForTimeout(800);
  await page.evaluate(() => render(true)); await page.waitForTimeout(800);
  // Tag every row on screen, so a row that was built again (not kept) is easy to see.
  const tag = () => page.evaluate(() => { document.querySelectorAll('.crow').forEach(r => { r.__kept = 1; }); return document.querySelectorAll('.crow').length; });
  const count = () => page.evaluate(() => { const rs = [...document.querySelectorAll('.crow')]; return { rows: rs.length, kept: rs.filter(r => r.__kept).length, on: rs.filter(r => r.classList.contains('on')).map(r => r.dataset.v) }; });
  const ids = await page.evaluate(() => [...document.querySelectorAll('.crow')].slice(0, 6).map(r => r.dataset.v));
  ok(ids.length === 6, 'Copies found shows rows');

  // 1. Opening a copy: the panel opens, every row stays, only that row lights up.
  let n = await tag();
  await page.evaluate(id => document.querySelector(`.crow[data-v="${id}"]`).click(), ids[2]);
  await page.waitForTimeout(400);
  let c = await count();
  ok(await page.$('#drawer') && c.kept === n && c.rows === n, `Opening a copy keeps every row as it was (${c.kept} of ${n} kept)`);
  ok(c.on.length === 1 && c.on[0] === ids[2], 'Only the open copy is lit up');
  ok(await page.evaluate(id => document.querySelector('#drawer').dataset.for === id, ids[2]), 'The panel shows that copy');

  // 2. The panel keeps its scroll when a background redraw comes in (details filling in).
  await page.evaluate(() => { const d = document.getElementById('dscroll'); d.scrollTop = 220; });
  const sc0 = await page.evaluate(() => document.getElementById('dscroll').scrollTop);
  await page.evaluate(() => renderAuto()); await page.waitForTimeout(500);
  const sc1 = await page.evaluate(() => document.getElementById('dscroll').scrollTop);
  ok(sc0 > 50 && Math.abs(sc1 - sc0) <= 2, `The panel stays scrolled where you were after a background redraw (${sc0} → ${sc1})`);
  c = await count();
  ok(c.kept === n, 'A background redraw with nothing new keeps every row');

  // 3. The next copy: the panel starts at the top, the lit-up row moves, rows stay.
  await page.evaluate(() => document.querySelector('[data-act="dstep"][data-v="1"]').click()); await page.waitForTimeout(400);
  c = await count();
  const now = await page.evaluate(() => document.querySelector('#drawer').dataset.for);
  ok(now && now !== ids[2] && c.on.length === 1 && c.on[0] === now, 'The next copy opens and is the only lit-up row');
  ok(await page.evaluate(() => document.getElementById('dscroll').scrollTop) === 0, 'The next copy\'s panel starts at the top');
  ok(c.kept === n, 'Stepping to the next copy keeps every row');

  // 4. Closing, then a full redraw: no row stays lit up.
  await page.evaluate(() => document.querySelector('[data-act="closedrawer"]').click()); await page.waitForTimeout(400);
  ok(!(await page.$('#drawer')), 'Close takes the panel away');
  await page.evaluate(() => render(true)); await page.waitForTimeout(500);
  c = await count();
  ok(c.on.length === 0, 'After closing and a full redraw no row is lit up');
  ok(c.kept === n, 'A full redraw keeps the rows that did not change');
  // Open with the fast path, then a full redraw closes it: the row must not stay lit.
  await page.evaluate(id => ACTS.openrow(id), ids[1]); await page.waitForTimeout(400);
  await page.evaluate(() => { state.open = ''; return render(true); }); await page.waitForTimeout(500);
  c = await count();
  ok(c.on.length === 0 && !(await page.$('#drawer')), 'A copy opened quickly and closed by a full redraw leaves nothing lit up');

  // 5. Pictures already loaded are not loaded again.
  const pic0 = await page.evaluate(id => { const i = document.querySelector(`.crow[data-v="${id}"] img`); if (i) i.__pic = 1; return !!i; }, ids[4]);
  await page.evaluate(() => render(true)); await page.waitForTimeout(400);
  ok(!pic0 || await page.evaluate(id => { const i = document.querySelector(`.crow[data-v="${id}"] img`); return !!(i && i.__pic); }, ids[4]), 'A row\'s picture stays loaded through a redraw');

  // 6. An answer takes only its row away; the others are kept.
  n = await tag();
  const rid = await page.evaluate(() => { const b = document.querySelector('.crow [data-act="rowans"][data-v^="removed|"]'); const id = b.closest('.crow').dataset.v; b.click(); return id; }); await page.waitForTimeout(800);
  c = await count();
  ok(!(await page.$(`.crow[data-v="${rid}"]`)), 'Remove takes the row off');
  ok(c.kept >= n - 1 - 1 && c.kept >= c.rows - 2, `The other rows are kept (${c.kept} of ${c.rows})`);

  // 7. A row that changed in the background is swapped, the rest stay.
  n = await tag();
  await page.evaluate(async id => { const x = await FC.DB.get('copies', id); x.status = 'later'; await FC.DB.put('copies', x); dropFC(); }, ids[3]);
  await page.evaluate(() => { state.fFilter = 'All'; return render(true); }); await page.waitForTimeout(800);
  const changed = await page.evaluate(id => { const r = document.querySelector(`.crow[data-v="${id}"]`); return r ? { kept: !!r.__kept, later: /Check later/.test(r.textContent) } : null; }, ids[3]);
  ok(changed && !changed.kept && changed.later, 'The changed row is drawn again with its new answer');
  await page.evaluate(() => { state.fFilter = 'New'; return render(true); }); await page.waitForTimeout(500);

  // 8. Picking a choice in a dropdown closes it.
  await page.click('details[data-dd="fSort"] summary'); await page.waitForTimeout(150);
  await page.click('details[data-dd="fSort"] [data-v="fSort|newest"]'); await page.waitForTimeout(600);
  ok(!(await page.evaluate(() => { const d = document.querySelector('details[data-dd="fSort"]'); return d && d.open; })), 'Picking a sort choice closes the dropdown');
  await page.click('details[data-dd="dl"] summary'); await page.waitForTimeout(150);
  ok(await page.evaluate(() => document.querySelector('details[data-dd="dl"]').open), 'The Download dropdown opens');
  await page.evaluate(() => renderAuto()); await page.waitForTimeout(500);
  ok(await page.evaluate(() => document.querySelector('details[data-dd="dl"]').open), 'A background redraw leaves an open dropdown open');

  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await ctx.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
