// 2026-12-01: a teammate couldn't pick the PageProof Team folder ("That folder is part of your
// photos folder") because their photos folder is the whole Google Drive, which also holds My Drive
// and Drive's hidden shortcut folder. My Drive, a shortcut and a PageProof Team shared drive are
// fine; a folder inside a photos drive is still refused. Settings shows the folder with Change folder.
// The browser's own private folder stands in for Google Drive. No real Drive or people.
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
    const g = await root.getDirectoryHandle('GDrive', { create: true });
    const d = async (base, path) => { let h = base; for (const p of path.split('/')) h = await h.getDirectoryHandle(p, { create: true }); return h; };
    const docs = await root.getDirectoryHandle('PageProof', { create: true });
    await RS_DB.put('handles', 'docs', docs);
    const myTeam = await d(g, 'My Drive/PageProof Team');
    const shortcut = await d(g, '.shortcut-targets-by-id/1AbC/PageProof Team');
    const shared = await d(g, 'Shared drives');
    const sharedTeam = await d(g, 'Shared drives/PageProof Team');
    const client = await d(g, 'Shared drives/Client X');
    const inPhotos = await d(g, 'Shared drives/Client X/PageProof Team');
    await chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, ppSeenVersion: chrome.runtime.getManifest().version, ppReconnectVer: chrome.runtime.getManifest().version, fcDrive: { label: 'H:\\', done: true } });
    const pick = async (h, photos) => {
      await RS_DB.put('handles', 'fcRoot', photos);
      window.showDirectoryPicker = async () => h;
      try { const dir = await PP_SYNC.choose('team'); return { ok: true, name: dir.name, same: await dir.isSameEntry(sharedTeam), where: (await chrome.storage.local.get('ppTeamWhere')).ppTeamWhere }; }
      catch (e) { return { ok: false, name: e.name, msg: e.message }; }
    };
    const out = {
      my: await pick(myTeam, g), short: await pick(shortcut, g), client: await pick(client, g),
      inPhotos: await pick(inPhotos, shared), sharedRoot: await pick(shared, shared), sharedTeam: await pick(sharedTeam, shared),
    };
    await RS_DB.put('handles', 'fcRoot', shared);
    out.tree = (await FC.subfolders('')).map(x => x.name);
    return out;
  });
  ok(r.my.ok, 'Photos folder is the whole Google Drive: My Drive › PageProof Team can be picked');
  ok(r.short.ok, 'A shortcut (opened through Drive\'s .shortcut-targets-by-id folder) can be picked');
  ok(!r.client.ok && r.client.name === 'PhotosFolder' && /H:\\/.test(r.client.msg), 'A folder in a photos drive is refused, naming the photos folder: ' + r.client.msg);
  ok(!r.inPhotos.ok && r.inPhotos.name === 'PhotosFolder', 'A PageProof Team folder inside a client\'s photos drive is refused');
  ok(r.sharedRoot.ok && r.sharedRoot.same && r.sharedRoot.where === 'Shared drives › PageProof Team', 'Picking Shared drives finds the PageProof Team shared drive: ' + r.sharedRoot.where);
  ok(r.sharedTeam.ok && r.sharedTeam.same, 'The PageProof Team shared drive itself can be picked');
  ok(!r.tree.includes('PageProof Team') && r.tree.includes('Client X'), 'The PageProof Team shared drive never shows in the photos folder list: ' + r.tree.join(', '));

  await page.goto(url('app.html#backups')); await page.waitForTimeout(2500);
  const s = await page.evaluate(() => { const el = document.getElementById('sxTeam'); return el ? { t: el.textContent, change: !!el.querySelector('[data-act="teampick"]') } : null; });
  ok(s && /Folder: Shared drives › PageProof Team/.test(s.t) && s.change, 'Settings › Backups and team: Team lists shows the folder and a Change folder button');
  const help = await page.evaluate(() => (document.getElementById('sxTeamHow') || {}).textContent || '');
  ok(/Shared drive/.test(help) && /not a file/.test(help), 'How team lists work says to use a Shared drive and that the whole folder is shared');

  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  await ctx.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('ERR', e); process.exit(1); });
