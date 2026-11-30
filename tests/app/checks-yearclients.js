// 4.97: a client whose years sit straight inside the client folder (no Registered images folder).
// Ticked year folders are read as ONE client named by the folder above; clients already saved
// as "2025" / "2026" are joined into it (on/off, priority, photos, copies). Case Evidence is left
// out when a whole client folder with no Registered images folder is read. Made-up folders only.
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
    const grp = await top.getDirectoryHandle('15. Group R-S', { create: true });
    const file = async (d, n, text) => { const w = await (await d.getFileHandle(n, { create: true })).createWritable(); await w.write(text || 'x'); await w.close(); };
    const dir = (d, n) => d.getDirectoryHandle(n, { create: true });
    // Client A: years straight inside, a Case Evidence folder and client_info.txt.
    const a = await dir(grp, 'Client A');
    await file(a, 'client_info.txt', 'client_id=Client A');
    for (const y of ['2023', '2025', '2026']) { const yd = await dir(a, y); const q = await dir(yd, 'Q1 VA 1-234-567'); await file(q, y + '-a.jpg'); }
    await file(await dir(a, 'Case Evidence'), 'capture.png');
    // Client B: same layout, ticked as a whole folder.
    const b = await dir(grp, 'Client B');
    await file(await dir(b, '2026'), 'b.jpg');
    await file(await dir(b, 'Case Evidence'), 'shot.png');
    // Client C: a year ticked inside its Registered images folder.
    const c = await dir(grp, 'Client C');
    await file(await dir(await dir(c, 'Registered images'), '2024'), 'c.jpg');
    await RS_DB.put('handles', 'fcRoot', top);
    await FC.meta.set('picked', ['15. Group R-S/Client A/2025', '15. Group R-S/Client A/2026', '15. Group R-S/Client B', '15. Group R-S/Client C/Registered images/2024']);
    await chrome.storage.local.set({ fcDrive: { label: 'G:\\Shared drives', done: true } });
    // What older versions saved: the two years as clients, with a photo and a copy each.
    await FC.DB.put('clients', { name: '2025', searching: true, priority: true, photos: 1, licensed: ['ok-site.com'], lastSearched: '2026-11-20T00:00:00Z' });
    await FC.DB.put('clients', { name: '2026', searching: true, priority: false, photos: 1, licensed: [] });
    const pid = 'd:15. Group R-S/Client A/2025/Q1 VA 1-234-567/2025-a.jpg';
    await FC.DB.put('photos', { id: pid, client: '2025', name: '2025-a.jpg', rel: '15. Group R-S/Client A/2025/Q1 VA 1-234-567/2025-a.jpg', year: 2025, searches: 3, flag: '', copies: 1 });
    await FC.DB.put('copies', { id: pid + '|x.com/p', photo: pid, client: '2025', url: 'https://x.com/p', site: 'x.com', status: 'new' });
    const folders = await FC.clientFolders();
    const res = await FC.scan({ full: true });
    const clients = (await FC.DB.all('clients')).map(c => c.name).sort();
    const A = await FC.DB.get('clients', 'Client A'), B = await FC.DB.get('clients', 'Client B');
    const photos = await FC.DB.all('photos');
    const old = photos.find(p => p.id === pid);
    const cp = await FC.DB.get('copies', pid + '|x.com/p');
    return { folders: folders.map(f => f.name).sort(), res, clients, A, B, old, cp,
      aPhotos: photos.filter(p => p.client === 'Client A' && !p.gone).map(p => p.name + ':' + p.year + ':' + p.quarter).sort(),
      bPhotos: photos.filter(p => p.client === 'Client B' && !p.gone).map(p => p.name).sort(),
      yo: [FC.YEAR_ONLY.test('2025'), FC.YEAR_ONLY.test('Year 2024'), FC.YEAR_ONLY.test('2025 Q1'), FC.YEAR_ONLY.test('Case Evidence')] };
  });
  ok(JSON.stringify(r.folders) === '["Client A","Client B","Client C"]', 'two ticked year folders of one client folder are ONE client named by the folder above (a year inside Registered images: the folder above that): ' + r.folders.join(', '));
  ok(!r.clients.includes('2025') && !r.clients.includes('2026'), 'the old "2025" and "2026" clients are gone: ' + r.clients.join(', '));
  ok(r.A && r.A.searching === true && r.A.priority === true && r.A.licensed.includes('ok-site.com') && r.A.lastSearched === '2026-11-20T00:00:00Z', 'their on/off, priority, approved sites and last searched moved to the client');
  ok(JSON.stringify(r.aPhotos) === '["2025-a.jpg:2025:1","2026-a.jpg:2026:1"]' && r.A.photos === 2, 'only the ticked years are read, with their year and quarter (2023 not ticked): ' + r.aPhotos.join(', '));
  ok(r.old && r.old.client === 'Client A' && r.old.searches === 3, 'a photo saved under "2025" keeps its search history and now belongs to the client');
  ok(r.cp && r.cp.client === 'Client A', 'its copy moved to the client too');
  ok(JSON.stringify(r.bPhotos) === '["b.jpg"]', 'a whole client folder with no Registered images folder leaves its Case Evidence folder out: ' + r.bPhotos.join(', '));
  ok(r.yo.join() === 'true,true,false,false', 'only a folder that is just a year counts as a year folder: ' + r.yo.join());
  // The setup warning says what happens to a ticked year folder.
  const w = await page.evaluate(() => { state.csInfo = state.csInfo || new Map(); return csWarnFor('15. Group R-S/Client A/2025'); });
  ok(/searched as part of the client “Client A”/.test(w), 'setup explains a ticked year folder joins the client above: ' + w.replace(/<[^>]+>/g, '').slice(0, 100));
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  await ctx.close();
  process.exit(fails ? 1 : 0);
})();
