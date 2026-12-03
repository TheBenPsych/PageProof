// Breaking News helper (Ben's picks, 2026-12-02): the day's search (Google with the date set, the
// site's own list), credited photos, pool, published-day check, recycled hint, portal rows, No Image
// Found rows, learn from an export, search soon, the page and the portal fill box.
// Made-up names and sites only.
const { start } = require('./h.js');
const http = require('http');
let fails = 0;
const shot = async (pg, n) => { if (process.env.BN_SHOT) await pg.screenshot({ path: process.env.BN_SHOT + '/' + n + '.png' }); };
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  // The test browser saves downloads under a made-up name, so note the name PageProof asked for.
  await ctx.addInitScript(() => { if (location.pathname.endsWith('/viewer.html') && globalThis.chrome && chrome.downloads) { const o = chrome.downloads.download; chrome.downloads.download = function (opt) { globalThis.__asked = opt && opt.filename; return o.apply(this, arguments); }; } });
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  const D = new Date(), pad = n => String(n).padStart(2, '0');
  const dstr = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const Y = dstr(new Date(D.getFullYear(), D.getMonth(), D.getDate() - 1));
  const OLD = dstr(new Date(D.getFullYear(), D.getMonth(), D.getDate() - 4));
  const yp = Y.replace(/-/g, '/');
  const pics = await page.evaluate(async () => {
    await chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, ppSeenVersion: chrome.runtime.getManifest().version, ppReconnectVer: chrome.runtime.getManifest().version,
      ppCheckup: { ver: chrome.runtime.getManifest().version, at: Date.now(), items: [], ok: true, seen: true }, fcDrive: { label: 'G:\\Shared drives\\Photos', done: true } });
    const mk = async seed => { const c = new OffscreenCanvas(640, 480), x = c.getContext('2d'); let s = seed; for (let i = 0; i < 640; i += 8) for (let j = 0; j < 480; j += 8) { s = (s * 16807) % 2147483647; x.fillStyle = `rgb(${s % 256},${(s >> 8) % 256},${(s >> 16) % 256})`; x.fillRect(i, j, 8, 8); } x.fillStyle = '#fff'; x.fillRect(0, 0, 320, 480); return c.convertToBlob({ type: 'image/jpeg', quality: 0.95 }); };
    const ours = await mk(7), other = await mk(99), png = await (async () => { const c = new OffscreenCanvas(300, 200); c.getContext('2d').fillRect(0, 0, 300, 200); return c.convertToBlob({ type: 'image/png' }); })();
    const look = await FC.lookHash(ours);
    await FC.DB.put('clients', { name: 'Dana Example', searching: true, priority: false, licensed: [], photos: 1 });
    await FC.DB.putMany('photos', [{ id: 'd:Dana Example/2026/Registered VA 1-234/10.01.26_Old_Example.jpg', client: 'Dana Example', name: '10.01.26_Old_Example.jpg', rel: 'Dana Example/2026/Registered VA 1-234/10.01.26_Old_Example.jpg', folder: 'Dana Example/2026/Registered VA 1-234', year: 2026, quarter: 4, flag: '', searches: 1, empty: 0, copies: 0, stolen: 0, added: 1, lastSearched: new Date().toISOString(), look }]);
    FC.touch('photos');
    return { ours: [...new Uint8Array(await ours.arrayBuffer())], other: [...new Uint8Array(await other.arrayBuffer())], png: [...new Uint8Array(await png.arrayBuffer())] };
  });

  let base = '';
  const hits = [];
  const art = (title, pub, figs, extra = '') => `<html><head><title>${title}</title><meta property="og:title" content="${title}"><meta property="article:published_time" content="${pub}T09:30:00-05:00"></head><body><h1>${title}</h1>${figs}<p>Story text.</p>${extra}</body></html>`;
  const fig = (img, cap) => `<figure><img src="${base}/img/${img}-small.jpg" srcset="${base}/img/${img}-small.jpg 320w, ${base}/img/${img}.jpg 1280w"><figcaption>${cap}</figcaption></figure>`;
  const srv = http.createServer((q, r) => {
    hits.push(q.url);
    const send = (type, body) => { r.writeHead(200, { 'content-type': type }); r.end(body); };
    const u = q.url;
    if (u.startsWith('/search') && /robot/.test(u)) return send('text/html', '<html><body>Our systems have detected unusual traffic from your computer network.</body></html>');
    if (u.startsWith('/search') && /Lee%20Sample/.test(u)) return send('text/html', '<html><body><div id="search"></div></body></html>');
    if (u.startsWith('/search')) return send('text/html', `<html><body><div id="search">${['parade-story', 'pool-story', 'old-story', 'no-credit', 'suggest-story'].map(s => `<a href="${base}/${s === 'old-story' ? OLD.replace(/-/g, '/') : yp}/${s}/"><h3>${s}</h3></a>`).join('')}<a href="https://www.google.com/x"><h3>Google itself</h3></a></div></body></html>`);
    if (u === '/robots.txt') return send('text/plain', `User-agent: *\nSitemap: ${base}/sitemap_index.xml\nSitemap: ${base}/news-sitemap.xml\n`);
    if (u === '/news-sitemap.xml') return send('application/xml', `<?xml version="1.0"?><urlset xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
      <url><loc>${base}/${yp}/parade-story/</loc><news:news><news:publication_date>${Y}T09:30:00-05:00</news:publication_date><news:title>Parade</news:title></news:news></url>
      <url><loc>${base}/${yp}/list-only/</loc></url>
      <url><loc>${base}/${OLD.replace(/-/g, '/')}/older/</loc></url></urlset>`);
    if (u === '/sitemap_index.xml') return send('application/xml', `<?xml version="1.0"?><sitemapindex><sitemap><loc>${base}/sitemap-${Y.slice(0, 7)}.xml</loc></sitemap><sitemap><loc>${base}/sitemap-2001-01.xml</loc></sitemap></sitemapindex>`);
    if (u === '/sitemap-' + Y.slice(0, 7) + '.xml') return send('application/xml', `<?xml version="1.0"?><urlset><url><loc>${base}/${yp}/month-map/</loc><lastmod>${Y}T10:00:00Z</lastmod></url></urlset>`);
    if (u === '/sitemap-2001-01.xml') return send('application/xml', '<urlset></urlset>');
    if (u === `/${yp}/parade-story/`) return send('text/html', art('Thanksgiving Parade balloons fill the avenue', Y, fig('ours', 'Crowds watch the balloons. Dana Example for Harbor News') + fig('other', 'A float passes. Getty Images')));
    if (u === `/${yp}/pool-story/`) return send('text/html', art('Court hearing for mayor', Y, fig('other', 'The mayor in court. Pool photo by Dana Example')));
    if (u === `/${OLD.replace(/-/g, '/')}/old-story/`) return send('text/html', art('Old story', OLD, fig('other', 'Dana Example')));
    if (u === `/${yp}/no-credit/`) return send('text/html', art('Weather today', Y, fig('other', 'Rain. AP')));
    if (u === `/${yp}/suggest-story/`) return send('text/html', art('City council vote', Y, fig('other', 'Council members. D. Example/Harbor News')));
    if (u === `/${yp}/list-only/`) return send('text/html', art('Late night fire downtown', Y, fig('png', 'Firefighters at work. Dana Example')));
    if (u === `/${yp}/month-map/`) return send('text/html', art('Month map story', Y, ''));
    if (u.startsWith('/img/')) { const k = u.slice(5).replace(/(-small)?\.jpg$/, ''); return send(k === 'png' ? 'image/png' : 'image/jpeg', Buffer.from(pics[k] || pics.other)); }
    // a pretend portal Add URLs form
    if (u === '/portal') return send('text/html', `<html><body><h2>Add URLs</h2><form onsubmit="return false">
      <div><label for="sd">Search Date *</label><input id="sd" type="date"></div>
      <div><span>URL Found</span><input id="uf"></div>
      <div><label>Found from URL</label><select id="ff" multiple><option>New Image Found</option><option>New Image-Pool</option><option>No Image Found</option><option>Recycled Registered</option></select></div>
      <div id="newbox" hidden><div><span>#Found (New)</span> URL <input id="fu"> Image <input id="fi"></div>
        <div class="rowimg"><span>Image URL 1</span><input class="iu"><span>Upload Image 1</span><input type="file" class="up"><span>Artwork Description 1</span><input class="ad"></div>
        <button type="button" id="plus">+</button></div>
      <div><span>Note</span><textarea id="nt"></textarea></div>
      <button type="button" id="add" onclick="window.added=(window.added||0)+1">ADD URL</button></form>
      <script>
        document.getElementById('ff').addEventListener('change', e => { document.getElementById('newbox').hidden = ![...e.target.selectedOptions].some(o => o.textContent === 'New Image Found'); });
        let n = 1; document.getElementById('plus').addEventListener('click', () => { n++; const d = document.createElement('div'); d.className = 'rowimg'; d.innerHTML = '<span>Image URL ' + n + '</span><input class="iu"><span>Upload Image ' + n + '</span><input type="file" class="up"><span>Artwork Description ' + n + '</span><input class="ad">'; document.getElementById('plus').before(d); });
      </script></body></html>`);
    r.writeHead(404); r.end();
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + srv.address().port;
  const setHooks = () => page.evaluate(base => { globalThis.PP_NEWS_URL = (q, d, s) => base + '/search?q=' + encodeURIComponent(q) + '&d=' + d + '&s=' + (s || 0); globalThis.PP_NEWS_HOME = () => base; }, base);

  // ---- names and dates
  const nm = await page.evaluate(() => [PP_NEWS.dots('2026-11-28'), PP_NEWS.slash('2026-11-28'), PP_NEWS.fileName('2026-11-28', 'NursingHome', 'Example', false), PP_NEWS.fileName('2026-11-28', 'Court', 'Example', true), PP_NEWS.subjectOf('NYC nursing home residents get new rules', ''), PP_NEWS.lastOf('Dana Example Photography')]);
  ok(nm.join('|') === '11.28.26|11/28/2026|11.28.26_NursingHome_Example.jpg|11.28.26_POOL_Court_Example.jpg|NursingHome|Example', 'firm file names, portal date and subject from the headline: ' + nm.join(' · '));

  // ---- clients
  await page.evaluate(async () => {
    await PP_NEWS.addClient('Dana Example'); await PP_NEWS.updClient('Dana Example', x => { x.sites = ['harbor-news.example']; x.portalNo = '1001'; });
    await PP_NEWS.addClient('Lee Sample'); await PP_NEWS.updClient('Lee Sample', x => { x.sites = ['quiet-paper.example']; });
    // The site's own list is off since 2026-12-02 (Ben: too slow); switched back on here so its reading is still checked.
    const c = await PP_NEWS.cfg(); c.lists = true; await PP_NEWS.setCfg(c);
  });
  const auto = await page.evaluate(async () => (await chrome.storage.local.get('bnAuto')).bnAuto);
  ok(auto && auto.on && auto.time === '07:00', 'every morning is on at 7:00 AM by default, for the background alarm: ' + JSON.stringify(auto));

  // ---- the day's search
  await setHooks();
  const run = await page.evaluate(async Y => { const r = await PP_NEWS.runDay(Y, { by: 'you' }); return { r: { why: r.why, found: r.found, read: r.read, total: r.total }, d: await PP_NEWS.getDay(Y) }; }, Y);
  const d = run.d, dana = d.clients['Dana Example'], lee = d.clients['Lee Sample'];
  const byT = t => dana.arts.find(a => /\/([^/]+)\/$/.exec(a.url)[1] === t);
  ok(run.r.why === '' && d.done && dana && lee, 'the search of yesterday finishes for both clients: ' + JSON.stringify(run.r));
  const pa = byT('parade-story');
  ok(pa && pa.pics.length === 1 && /\/img\/ours\.jpg$/.test(pa.pics[0].img) && pa.via.includes('google') && pa.via.includes('list'), 'only the picture with her credit is kept, at its biggest size (srcset), found by Google and the site list: ' + JSON.stringify(pa && pa.pics.map(p => p.img.replace(base, ''))));
  ok(pa && pa.pics[0].file === PP_dots(Y) + '_ThanksgivingParade_Example.jpg' && pa.pics[0].desc === 'Crowds watch the balloons.' && pa.pics[0].status === 'new', 'named the firm\'s way, with the caption (credit taken off) as Artwork Description: ' + (pa && pa.pics[0].file + ' / ' + pa.pics[0].desc));
  ok(pa && pa.pics[0].hint && pa.pics[0].hint.file === '10.01.26_Old_Example.jpg' && pa.pics[0].hint.reg === true, 'a photo that lines up with one of her own is hinted as recycled (status stays New): ' + JSON.stringify(pa && pa.pics[0].hint));
  const po = byT('pool-story');
  ok(po && po.pics[0].pool && po.pics[0].status === 'pool' && /_POOL_/.test(po.pics[0].file), 'a caption saying pool makes it New Image-Pool with a POOL file name: ' + (po && po.pics[0].file));
  ok(!byT('old-story') && d.left.some(l => /old-story/.test(l.url) && l.pub === OLD), 'an article published on another day is left out and listed: ' + JSON.stringify(d.left.map(l => l.pub)));
  ok(!byT('no-credit') && !byT('month-map'), 'articles without her credit are not listed');
  const lo = byT('list-only');
  ok(lo && lo.via.join() === 'list', 'an article Google missed comes from the site\'s own list of the day');
  ok(!hits.some(h => /older/.test(h)) && hits.includes('/sitemap-' + Y.slice(0, 7) + '.xml') && !hits.includes('/sitemap-2001-01.xml'), 'the site list reads only that month\'s part of the sitemap, and only that day\'s articles');
  ok(dana.sugg.includes('D. Example/Harbor News'), 'a new credit wording is noticed: ' + JSON.stringify(dana.sugg));
  const sg = await page.evaluate(async () => (await PP_NEWS.clients()).find(c => c.name === 'Dana Example').suggest);
  ok(sg && sg['D. Example/Harbor News'] === 1, 'and counted on her client card');
  ok(lee.arts.length === 0, 'the other client had nothing that day');

  // ---- portal rows
  const rows = await page.evaluate(async Y => PP_NEWS.rowsOf(await PP_NEWS.getDay(Y), await PP_NEWS.clients()), Y);
  const rLee = rows.find(r => r.client === 'Lee Sample'), rPa = rows.find(r => /parade/.test(r.url)), rPo = rows.find(r => /pool-story/.test(r.url));
  ok(rows.length === 4 && rLee && rLee.statuses.join() === 'none' && rLee.url === '', 'one row per article, and a No Image Found row for the client with nothing: ' + rows.map(r => r.client + ':' + r.statuses.join('+')).join(', '));
  ok(rPa && rPa.date === PP_slash(Y) && rPa.statuses.join() === 'new' && rPa.news.length === 1 && rPa.portalNo === '1001' && rPo.statuses.join() === 'pool' && rPo.pools.length === 1, 'rows carry the portal\'s Search Date, Found from URL and photos');
  const csv = await page.evaluate(r => PP_NEWS.csv(r), rows);
  ok(/^Client,Search Date,URL Found,Found from URL/.test(csv) && csv.split('\r\n').length === 5 && /No Image Found/.test(csv), 'the spreadsheet download has the rows in the portal\'s order');

  // ---- learn from an export: an article already entered is skipped next time
  const lr = await page.evaluate(async ({ base, yp }) => {
    const got = PP_NEWS.learn([{ 'Search Date': '11/20/2026', 'URL Found': base + '/' + yp + '/pool-story/', 'Found from URL': 'New Image-Pool' }, { 'Search Date': '11/21/2026', 'URL Found': 'https://www.harbor-news.example/a/', 'Found from URL': 'New Image Found' }, { 'Search Date': '11/22/2026', 'URL Found': '', 'Found from URL': 'No Image Found' }]);
    await PP_NEWS.applyLearn('Dana Example', got);
    const cl = (await PP_NEWS.clients()).find(c => c.name === 'Dana Example');
    return { cols: got.cols, last: got.last, sites: got.sites, known: Object.keys(cl.known).length, lastEntered: cl.lastEntered };
  }, { base, yp });
  ok(lr.cols.url === 'URL Found' && lr.last === '2026-11-22' && lr.known === 2 && lr.lastEntered === '2026-11-22', 'the portal export teaches the sites, the articles already entered and the newest date: ' + JSON.stringify(lr));
  await setHooks();
  const again = await page.evaluate(async Y => { await PP_NEWS.runDay(Y, { by: 'you', one: 'Dana Example' }); const d = await PP_NEWS.getDay(Y); return { known: d.clients['Dana Example'].arts.filter(a => a.known).map(a => a.url), rows: PP_NEWS.rowsOf(d, await PP_NEWS.clients()).length, lee: !!d.clients['Lee Sample'] }; }, Y);
  ok(again.known.length === 1 && /pool-story/.test(again.known[0]) && again.rows === 3 && again.lee, 'searching one client again keeps the others, and leaves out the article already in the portal: ' + JSON.stringify(again));

  // ---- robot check: Google TEXT searches rest an hour (4.127: Google Lens keeps going), never pushed
  const rb = await page.evaluate(async base => {
    globalThis.PP_NEWS_URL = q => base + '/search?q=robot';
    const g = await PP_NEWS.googleDay({ name: 'Dana Example' }, 'harbor-news.example', '2026-01-01');
    const t = ((await chrome.storage.local.get('fcTextRest')).fcTextRest || {}).google || {};
    const lens = ((await chrome.storage.local.get('fcRest')).fcRest || {}).google || 0;
    const g2 = await PP_NEWS.googleDay({ name: 'Dana Example' }, 'harbor-news.example', '2026-01-01');
    await chrome.storage.local.set({ fcRest: {}, fcTextRest: {} });
    return { robot: g.robot, rest: (t.until || 0) - Date.now(), lens: lens > Date.now(), g2: !!g2.resting };
  }, base);
  ok(rb.robot && rb.rest > 3500000 && rb.g2 && !rb.lens, 'a robot check makes Google text searches rest for an hour, not Google Lens: ' + JSON.stringify(rb));

  // ---- missed days and the morning run
  const ms = await page.evaluate(async () => ({ miss: await PP_NEWS.missing(), due: await PP_NEWS.autoDue() }));
  ok(!ms.miss.includes(Y) && ms.miss.length >= 1 && ms.due === false, 'missed days of the last week are listed (yesterday is done): ' + ms.miss.join(', '));

  // ---- search soon (pick 19)
  const soon = await page.evaluate(async () => {
    await PP_NEWS.searchSoon(['11.28.26_Parade_Example.jpg']);
    await FC.DB.put('photos', { id: 'd:Dana Example/2026/11.28.26_Parade_Example.jpg', client: 'Dana Example', name: '11.28.26_Parade_Example.jpg', rel: 'Dana Example/2026/11.28.26_Parade_Example.jpg', folder: 'Dana Example/2026', year: 2026, quarter: 4, flag: '', searches: 0, empty: 0, copies: 0, stolen: 0, added: 1 });
    await FC.buildQueue();
    const p = await FC.DB.get('photos', 'd:Dana Example/2026/11.28.26_Parade_Example.jpg');
    const p2 = { ...p, name: 'other.jpg' };
    return { a: FC.plan(p), b: FC.plan(p2) };
  });
  ok(soon.a.tier === 0 && soon.a.bn && !soon.b.bn, 'a saved Breaking News photo goes to the front of the line once it is in Drive: ' + JSON.stringify(soon));

  // ---- the page
  await page.goto(url('app.html#bn')); await page.waitForTimeout(1800);
  await shot(page, '1-day');
  const t1 = await page.evaluate(() => document.body.innerText);
  ok(/Breaking News/.test(t1) && /Dana Example/.test(t1) && /Lee Sample/.test(t1) && /No articles with their credit/.test(t1) && /Last 7 days/.test(t1) && /left out: published on another day/.test(t1), 'the page shows yesterday: articles per client, the No Image Found client, the week and the left-out article');
  const menu = await page.evaluate(() => [...document.querySelectorAll('nav a, .sub a, [href="#bn"]')].some(a => /Breaking News/.test(a.textContent)));
  ok(menu, 'Breaking News is in the Copies found menu');
  await page.click('tr.bnart >> nth=0'); await page.waitForTimeout(700);
  await shot(page, '2-panel');
  const pan = await page.evaluate(() => { const p = document.getElementById('bnPanel'); return p ? p.innerText : ''; });
  ok(/Saved as/.test(pan) && /Artwork Description/.test(pan) && /Published/.test(pan) && /Downloads › PageProof › Breaking News/.test(pan) && /Nothing is ever written to Google Drive/.test(pan), 'an article opens in the side panel with each photo, its file name and description');
  await page.keyboard.press('p'); await page.waitForTimeout(600);
  const afterP = await page.evaluate(async Y => { const d = await PP_NEWS.getDay(Y); const k = decodeURIComponent((location.hash.match(/open=([^&]+)/) || [])[1] || ''); const [n, ...r] = k.split('|'); const a = d.clients[n].arts.find(x => x.key === r.join('|')); return a.pics.map(p => p.status + ':' + p.file); }, Y);
  ok(afterP.length && afterP.every(s => /^pool:.*_POOL_/.test(s)), 'the P key marks the photos pool and renames them: ' + afterP.join(', '));
  await page.keyboard.press('j'); await page.waitForTimeout(600);
  const moved = await page.evaluate(() => location.hash);
  ok(/open=/.test(moved), 'J moves to the next article');
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  ok(!(await page.$('#bnPanel')), 'Esc closes the panel');
  // save the photos (downloads to Downloads › PageProof › Breaking News)
  await page.click('tr.bnart >> nth=0'); await page.waitForTimeout(600);
  await page.evaluate(() => { document.getElementById('bnProofOn').checked = false; });
  const dl = [];
  ctx.on('page', () => {});
  await page.evaluate(() => { globalThis.__dl = []; const real = chrome.downloads.download; chrome.downloads.download = async o => { globalThis.__dl.push(o.filename); return 1; }; });
  await page.click('button[data-act="bnsave"]'); await page.waitForTimeout(1500);
  const got = await page.evaluate(() => globalThis.__dl);
  dl.push(...got);
  ok(dl.length >= 1 && dl.every(f => /^PageProof\/Breaking News\/Dana Example\/\d+\.\d+\.\d\d\/\d+\.\d+\.\d\d_.*_Example\.jpg$/.test(f)), 'Save puts the photos in Downloads › PageProof › Breaking News › client › date, firm names: ' + dl.join(', '));
  const soon2 = await page.evaluate(async () => Object.keys((await chrome.storage.local.get('bnSoon')).bnSoon || {}));
  ok(dl.every(f => soon2.includes(f.split('/').pop().toLowerCase())), 'and lines them up to be searched for copies first');

  // Portal rows tab
  await page.goto(url('app.html#bn?tab=rows')); await page.waitForTimeout(1500);
  await shot(page, '3-rows');
  const t2 = await page.evaluate(() => document.body.innerText);
  ok(/Same order as the portal's Add URLs form/.test(t2) && /Fill the portal for me/.test(t2) && /No Image Found/.test(t2) && new RegExp(PP_slash(Y).replace(/\//g, '\\/')).test(t2), 'Portal rows lists the rows with copy buttons, in the portal\'s order');
  await page.click('button[data-act="bnentered"] >> nth=0'); await page.waitForTimeout(800);
  const ent = await page.evaluate(async Y => Object.keys((await PP_NEWS.getDay(Y)).entered || {}).length, Y);
  ok(ent === 1, 'Mark entered marks a row');
  for (const tab of ['clients', 'past', 'stats']) {
    await page.goto(url('app.html#bn?tab=' + tab)); await page.waitForTimeout(1200);
    await shot(page, '4-' + tab);
    const t = await page.evaluate(() => document.body.innerText);
    ok(tab === 'clients' ? /harbor-news\.example/.test(t) && /Learn from a portal export/.test(t) : tab === 'past' ? /Every morning/.test(t) && /Search yesterday at/.test(t) : /Articles with a client's credit/.test(t) && /By client/.test(t), 'the ' + tab + ' tab draws');
  }
  await page.goto(url('app.html#bn?tab=clients&client=' + encodeURIComponent('Dana Example'))); await page.waitForTimeout(1200);
  await shot(page, '5-clpanel');
  const cp = await page.evaluate(() => (document.getElementById('bnClPanel') || {}).innerText || '');
  ok(/New wording seen (once|2 times)/.test(cp) && /D\. Example\/Harbor News/.test(cp) && /Portal client number/.test(cp), 'the client panel suggests the new credit wording');
  await page.click('button[data-act="bnsugadd"]'); await page.waitForTimeout(800);
  const words = await page.evaluate(async () => (await PP_NEWS.clients()).find(c => c.name === 'Dana Example').words);
  ok(words.includes('D. Example/Harbor News'), 'Add it puts the wording on her list');

  // Home shows a Breaking News row
  await page.evaluate(async Y => { const d = await PP_NEWS.getDay(Y); d.entered = {}; await PP_NEWS.putDay(d); }, Y);
  await page.goto(url('app.html#home')); await page.waitForTimeout(2500);
  const h = await page.evaluate(() => (document.getElementById('jobBN') || {}).innerText || '');
  ok(/Breaking News for/.test(h), 'Home has a Breaking News row while rows are still to enter: ' + h.replace(/\s+/g, ' ').slice(0, 100));

  // ---- the portal fill box (never presses ADD URL)
  const portal = await ctx.newPage();
  await portal.goto(base + '/portal'); await portal.waitForTimeout(400);
  const rowsNow = await page.evaluate(async Y => PP_NEWS.rowsOf(await PP_NEWS.getDay(Y), await PP_NEWS.clients()), Y);
  const fillRow = rowsNow.find(r => r.statuses.includes('new')) || rowsNow[0];
  fillRow.news = [fillRow.news[0] || { img: base + '/img/ours.jpg', file: 'x.jpg', desc: 'd' }, { img: base + '/img/other.jpg', file: '11.28.26_Second_Example.jpg', desc: 'Second one' }];
  fillRow.statuses = ['new'];
  const fr = await page.evaluate(async ({ Y, row, base }) => {
    await chrome.storage.local.set({ bnFill: { day: Y, rows: [row], at: Date.now() } });
    const tab = (await chrome.tabs.query({})).find(t => (t.url || '').startsWith(base + '/portal'));
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['bnfill.js'] });
    await new Promise(r => setTimeout(r, 500));
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: async () => { const n = await window.__ppBnFill.test.fill(0); return n; } });
    return res.result;
  }, { Y, row: fillRow, base });
  await portal.waitForTimeout(800);
  const form = await portal.evaluate(() => ({ sd: document.getElementById('sd').value, uf: document.getElementById('uf').value, ff: [...document.getElementById('ff').selectedOptions].map(o => o.textContent), fu: document.getElementById('fu').value, fi: document.getElementById('fi').value,
    iu: [...document.querySelectorAll('.iu')].map(i => i.value.replace(/^http:\/\/127\.0\.0\.1:\d+/, '')), up: [...document.querySelectorAll('.up')].map(i => i.files.length && i.files[0].name), ad: [...document.querySelectorAll('.ad')].map(i => i.value), added: window.added || 0 }));
  ok(form.sd === Y && form.uf === fillRow.url && form.ff.join() === 'New Image Found' && form.fu === '1' && form.fi === '2', 'the fill box types the Search Date, URL Found, Found from URL and counts: ' + JSON.stringify(form));
  ok(form.iu.length === 2 && form.iu[1] === '/img/other.jpg' && form.up[1] === '11.28.26_Second_Example.jpg' && form.ad[1] === 'Second one', 'it adds a second image row with +, and attaches each photo with its firm name: ' + JSON.stringify({ iu: form.iu, up: form.up, ad: form.ad, notes: fr }));
  ok(form.added === 0, 'it never presses ADD URL itself');
  await portal.click('#add'); await portal.waitForTimeout(800);
  const fd = await page.evaluate(async () => (await chrome.storage.local.get('bnFillDone')).bnFillDone || {});
  ok(Object.keys(fd).length === 1 && Object.keys(fd)[0] === Y + '#' + fillRow.key, 'pressing the portal\'s ADD URL yourself marks the row entered: ' + JSON.stringify(fd));
  await page.goto(url('app.html#bn?tab=rows')); await page.waitForTimeout(1500);
  const ent2 = await page.evaluate(async Y => ({ e: Object.keys((await PP_NEWS.getDay(Y)).entered || {}), left: (await chrome.storage.local.get('bnFillDone')).bnFillDone }), Y);
  ok(ent2.e.includes(fillRow.key) && !ent2.left, 'the Breaking News page takes the entered rows from the fill box');

  // ---- the proof PDF of an article (pick 20): a quick capture saved next to the photos, then it closes
  const path = 'PageProof/Breaking News/Dana Example/' + PP_dots(Y) + '/' + PP_dots(Y) + '_harbor-news.example_parade-story.pdf';
  const [v, pr] = await Promise.all([
    ctx.waitForEvent('page', { predicate: x => x.url().includes('viewer.html'), timeout: 90000 }),
    page.evaluate(({ u, path }) => chrome.runtime.sendMessage({ type: 'bnProof', url: u, path }), { u: base + '/' + yp + '/parade-story/', path }),
  ]);
  let asked = null;
  for (let i = 0; i < 240 && !asked; i++) { await page.waitForTimeout(500); asked = await v.evaluate(() => globalThis.__asked || null).catch(() => 'closed'); }
  ok(pr && pr.ok && asked === path, 'the proof PDF is a quick capture saved beside the photos under its own name: ' + JSON.stringify({ pr, asked }));
  let closed = false;
  for (let i = 0; i < 20 && !closed; i++) { await page.waitForTimeout(500); closed = v.isClosed(); }
  ok(closed, 'the proof PDF page closes by itself once saved');
  const bad = await page.evaluate(() => chrome.runtime.sendMessage({ type: 'bnProof', url: 'https://x.example/', path: 'PageProof/Quick PDFs/../../evil.pdf' }));
  ok(bad && !bad.ok, 'only Breaking News file names are accepted for a proof PDF');

  srv.close();
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('ERR', e); process.exit(1); });

function PP_dots(s) { const [y, m, d] = s.split('-').map(Number); return m + '.' + d + '.' + String(y).slice(2); }
function PP_slash(s) { const [y, m, d] = s.split('-'); return m + '/' + d + '/' + y; }
