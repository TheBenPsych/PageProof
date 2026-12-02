// 2026-12-02: after a reinstall (no saved top folder in the browser), picking the same top
// folder again keeps the ticked client folders restored from a backup. A folder that does not
// hold them still starts the ticks over.
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  const r = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const top = await root.getDirectoryHandle('Shared drives', { create: true });
    const cp = await top.getDirectoryHandle('Client Photos', { create: true });
    await cp.getDirectoryHandle('15. Group R-S', { create: true });
    const other = await root.getDirectoryHandle('Somewhere else', { create: true });
    await FC.meta.set('picked', ['Client Photos/15. Group R-S/Rita Stone - Ben', 'Client Photos/04. Group G-H/Gina Hart - Ben']);
    await RS_DB.del('handles', 'fcRoot');
    return { same: await FC.keepsPicks(top), other: await FC.keepsPicks(other), inner: await FC.keepsPicks(cp) };
  });
  ok(r.same === true, 'Same top folder picked after a reinstall keeps the restored ticks');
  ok(r.other === false, 'A different folder starts the ticks over');
  ok(r.inner === false, 'A folder one level down is not taken for the same top folder');
  const src = await page.evaluate(async () => (await (await fetch('ui/fc-photos.js')).text()) + (await (await fetch('ui/pp-folders.js')).text()));
  ok((src.match(/FC\.keepsPicks\(h\)/g) || []).length === 2, 'First-time setup and Client folders both use it');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
