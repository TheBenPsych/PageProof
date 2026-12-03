// Big batch picks 5 and 7 (2026-12-01).
//  5. Whole library check: every photo gets a look from the small preview the camera keeps inside
//     it (first 64 KB only, turned the right way, black bars cut off), and a picture a search finds
//     that is clearly ANOTHER photo of the library is added to that photo as a Maybe,
//     "Found while searching another photo". A switch on Keep searching › Settings turns it off.
//  7. Credit search full check: a credited page whose pictures missed the quick look gets the full
//     photo check against that client's photos from the 2 weeks before the article.
process.env.NP = process.env.NP || '300'; process.env.NC = process.env.NC || '40';
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  await ctx.addInitScript(() => { globalThis.PP_DRIVE_MS = 3000; });
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1440, height: 900 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);
  await seed(page);

  // Pretend camera photos: a picture with the camera's small preview inside (EXIF thumbnail).
  await page.evaluate(() => {
    globalThis.T = {};
    T.draw = (w, h, seed) => {
      const c = new OffscreenCanvas(w, h), x = c.getContext('2d');
      let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#203040'); g.addColorStop(1, '#e0c080'); x.fillStyle = g; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 160; i++) {
        x.fillStyle = `hsl(${Math.floor(rnd() * 360)} ${Math.floor(30 + rnd() * 60)}% ${Math.floor(15 + rnd() * 70)}%)`;
        x.beginPath(); const k = 3 + Math.floor(rnd() * 4), cx = rnd() * w, cy = rnd() * h, r = (0.01 + rnd() * rnd() * 0.2) * w;
        for (let j = 0; j < k; j++) { const t = j / k * 6.283 + rnd(); x.lineTo(cx + Math.cos(t) * r * (0.4 + rnd()), cy + Math.sin(t) * r * (0.4 + rnd())); }
        x.fill();
        if (i % 9 === 0) { x.font = Math.floor(8 + rnd() * w / 20) + 'px sans-serif'; x.fillText(String.fromCharCode(65 + (i * 7) % 26) + Math.floor(rnd() * 999), rnd() * w, rnd() * h); }
      }
      return c;
    };
    T.jpg = async c => new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: 0.9 })).arrayBuffer());
    // A JPEG with an EXIF block: orientation `turn` and a 160x120 preview with black bars.
    T.camera = async (seed, turn = 1, bars = true) => {
      const main = T.draw(600, 400, seed);
      const tc = new OffscreenCanvas(160, 120), tx = tc.getContext('2d');
      tx.fillStyle = '#000'; tx.fillRect(0, 0, 160, 120);
      if (bars) tx.drawImage(main, 0, 7, 160, 106); else tx.drawImage(main, 0, 0, 160, 120);
      const M = await T.jpg(main), Th = await T.jpg(tc);
      const tiff = new Uint8Array(8 + 18 + 30 + Th.length), v = new DataView(tiff.buffer);
      tiff.set([0x49, 0x49, 0x2A, 0, 8, 0, 0, 0]);
      v.setUint16(8, 1, true); v.setUint16(10, 0x0112, true); v.setUint16(12, 3, true); v.setUint32(14, 1, true); v.setUint16(18, turn, true); v.setUint32(22, 26, true);
      v.setUint16(26, 2, true);
      v.setUint16(28, 0x0201, true); v.setUint16(30, 4, true); v.setUint32(32, 1, true); v.setUint32(36, 56, true);
      v.setUint16(40, 0x0202, true); v.setUint16(42, 4, true); v.setUint32(44, 1, true); v.setUint32(48, Th.length, true);
      v.setUint32(52, 0, true);
      tiff.set(Th, 56);
      const app = new Uint8Array(4 + 6 + tiff.length);
      app.set([0xFF, 0xE1, (app.length - 2) >> 8, (app.length - 2) & 255, 0x45, 0x78, 0x69, 0x66, 0, 0]); app.set(tiff, 10);
      return new Blob([M.slice(0, 2), app, M.slice(2)], { type: 'image/jpeg' });
    };
    T.dist = (a, b) => { let n = 0; for (let i = 0; i < 16; i += 8) { let v = (parseInt(a.slice(i, i + 8), 16) ^ parseInt(b.slice(i, i + 8), 16)) >>> 0; while (v) { n += v & 1; v >>>= 1; } } return n; };
    T.put = async (rel, blob, extra = {}) => {
      let d = await navigator.storage.getDirectory(); d = await d.getDirectoryHandle('Photos');
      const parts = rel.split('/');
      for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p, { create: true });
      const w = await (await d.getFileHandle(parts[parts.length - 1], { create: true })).createWritable(); await w.write(blob); await w.close();
      const p = { id: 'd:' + rel, client: rel.split('/')[0], extra: false, rel, name: parts[parts.length - 1], folder: parts.slice(0, -1).join('/'), year: 2026, quarter: 4, day: 0, searches: 0, copies: 0, stolen: 0, added: 1, order: 9e9, ...extra };
      await FC.DB.put('photos', p);
      return p;
    };
  });

  // ---- 5: the look from the preview inside the photo
  const pv = await page.evaluate(async () => {
    const out = {};
    for (const turn of [1, 6]) {
      const f = await T.camera(11, turn);
      const head = await f.slice(0, 65536).arrayBuffer();
      const has = !!FC.exifPreview(head);
      const a = await FC.previewLook(f), b = await FC.lookHash(f);
      out[turn] = { has, d: a && b ? T.dist(a, b) : 99 };
    }
    const other = await FC.lookHash(await T.camera(99, 1));
    out.other = T.dist(await FC.previewLook(await T.camera(11, 1)), other);
    const pc = new OffscreenCanvas(300, 200); pc.getContext('2d').fillRect(0, 0, 10, 10); const plain = await pc.convertToBlob({ type: 'image/jpeg' });
    out.plain = await FC.previewLook(plain);
    return out;
  });
  ok(pv[1].has && pv[1].d <= 5, 'The preview inside the photo gives the same look as the whole photo (' + pv[1].d + ' of 64 differ)');
  ok(pv[6].has && pv[6].d <= 5, 'A photo taken sideways: the preview is turned the same way (' + pv[6].d + ' differ)');
  ok(pv.other > 15, 'A different photo has a different look (' + pv.other + ' differ)');
  ok(pv.plain === null, 'A photo without a preview inside gives no look (it gets one when searched)');

  // ---- 5: fingerprints a few at a time, from Drive
  const st = await page.evaluate(async () => {
    const a = await T.put('Client A Media/Registered images/2026/11.20.26_Gala/A1.jpg', await T.camera(21), { order: 9e9 + 3 });
    const b = await T.put('Client B Media/Registered images/2026/11.22.26_Game/B1.jpg', await T.camera(22), { order: 9e9 + 2 });
    const c = await T.put('Client A Media/Registered images/2026/11.20.26_Gala/A2.jpg', await T.camera(23), { order: 9e9 + 1 });
    const n = await T.put('Client B Media/Registered images/2026/11.22.26_Game/B2.jpg', await (T.draw(300, 200, 5).convertToBlob({ type: 'image/jpeg' })), { order: 9e9 });
    const r = await FC.libStep(4);
    const got = await Promise.all([a, b, c, n].map(p => FC.DB.get('photos', p.id)));
    const m = await FC.meta.get('libLooks');
    return { r, looks: got.map(p => !!p.look), from: got[0].lookFrom, none: got[3].lookTry, m };
  });
  ok(st.looks.slice(0, 3).every(Boolean) && st.from === 'preview', 'Photos get their look from the preview inside them: ' + JSON.stringify(st.r));
  ok(st.looks[3] === false && st.none === 'nothumb', 'A photo without a preview is noted and skipped');
  ok(st.m && st.m.total > 300 && st.m.have >= 3, 'Progress is kept: ' + JSON.stringify(st.m));

  // ---- 5: a found picture of ANOTHER photo
  const mt = await page.evaluate(async () => {
    const look = await FC.lookHash(await T.camera(21));          // a found copy of A1 (full size)
    const A1 = 'd:Client A Media/Registered images/2026/11.20.26_Gala/A1.jpg', A2 = 'd:Client A Media/Registered images/2026/11.20.26_Gala/A2.jpg';
    const B1 = 'd:Client B Media/Registered images/2026/11.22.26_Game/B1.jpg';
    const fromB = await FC.libMatch(look, B1);                    // found while searching B1
    const fromA2 = await FC.libMatch(look, A2);                   // searching A2 (same shoot): left to the alike frames
    const fromA1 = await FC.libMatch(look, A1);                   // it IS the photo searched
    const before = (await FC.copiesOf(A1)).length;
    const added = fromB && await FC_RULES.addFound(fromB.photo, 'https://news.example.com/story', 'https://news.example.com/a.jpg', 'news.example.com', fromB.dist, { by: 'a search of another photo (B1.jpg)', tag: { via: 'library' } });
    const cs = await FC.copiesOf(A1);
    return { fromB, fromA2, fromA1, A1, added, n: cs.length - before, c: cs.find(c => c.via === 'library') };
  });
  ok(mt.fromB && mt.fromB.photo === mt.A1, 'A picture found while searching another photo is matched to the right photo (' + JSON.stringify(mt.fromB) + ')');
  ok(!mt.fromA1 && !mt.fromA2, 'Never matched to the photo being searched or to its own shoot');
  ok(mt.added && mt.n === 1 && mt.c && mt.c.match === 'maybe', 'Added to that photo as a Maybe');
  // The row says how it was found.
  await page.goto(url('app.html#found')); await page.waitForTimeout(2500);
  const tag = await page.evaluate(id => { const c = { via: 'library', site: 'news.example.com' }; return ppRowTags(c) + ' | ' + NT_METHOD(c); });
  ok(/Found while searching another photo/.test(tag) && /Whole library check/.test(tag), 'The copy says "Found while searching another photo"');

  // ---- 5: the switch
  await page.goto(url('app.html#keep?tab=settings')); await page.waitForSelector('[data-act="keeplib"]');
  const sw = await page.evaluate(() => { const r = document.querySelector('[data-act="keeplib"]').closest('.krow, .row, div'); return { on: document.querySelector('[data-act="keeplib"]').checked, txt: document.body.innerText }; });
  ok(sw.on && /Whole library check/.test(sw.txt) && /photos have one/.test(sw.txt), 'Keep searching › Settings: Whole library check switch (on) with its progress');
  await page.click('[data-act="keeplib"]'); await page.waitForTimeout(600);
  ok(await page.evaluate(async () => (await FC.keep()).libCheck === false), 'The switch turns it off');
  await page.evaluate(() => FC.setKeep({ libCheck: true }));

  // ---- 7: the article date and the photo dates
  const dt = await page.evaluate(() => ({
    a: new Date(PP_WATCH.articleDay('<meta property="article:published_time" content="2026-11-25T10:00:00Z">')).toISOString().slice(0, 10),
    b: new Date(PP_WATCH.articleDay('<script>{"datePublished": "2026-11-24T08:00:00-05:00"}</script>')).toISOString().slice(0, 10),
    c: PP_WATCH.articleDay('<p>no date</p>'),
    p1: new Date(PP_WATCH.photoDay({ rel: 'X/Registered images/2026/11.20.26_Gala/IMG_1.jpg' })).toDateString(),
    p2: new Date(PP_WATCH.photoDay({ rel: 'X/2026-11-18 Game/IMG_1.jpg' })).toDateString(),
    p3: PP_WATCH.photoDay({ rel: 'X/Registered images/2026/Q4/IMG_1.jpg' }),
  }));
  ok(dt.a === '2026-11-25' && dt.b === '2026-11-24' && dt.c === 0, 'The article\'s published date is read from the page');
  ok(/Nov 20 2026/.test(dt.p1) && /Nov 18 2026/.test(dt.p2) && dt.p3 === 0, 'A photo\'s day comes from its name or folder');

  // ---- 7: the full check finds a cropped copy the quick look missed
  const fc = await page.evaluate(async () => {
    const big = T.draw(1200, 800, 77);
    const p = await T.put('Client C Media/Registered images/2026/11.20.26_Show/C1.jpg', await big.convertToBlob({ type: 'image/jpeg', quality: 0.92 }), { client: 'Client C Media' });
    await T.put('Client C Media/Registered images/2026/10.01.26_Old/C0.jpg', await T.draw(1200, 800, 78).convertToBlob({ type: 'image/jpeg' }), { client: 'Client C Media' });
    // Their copy: the middle 70% of the photo, a little smaller.
    const cr = new OffscreenCanvas(700, 467); cr.getContext('2d').drawImage(big, 180, 120, 840, 560, 0, 0, 700, 467);
    const blob = await cr.convertToBlob({ type: 'image/jpeg', quality: 0.85 });
    const img = URL.createObjectURL(blob);
    const old = globalThis.ppCalmFetch; globalThis.ppCalmFetch = u => fetch(u);
    const quick = await FC.lookHash(blob), mine = await FC.lookHash(await big.convertToBlob({ type: 'image/jpeg' }));
    let added;
    try { added = await PP_WATCH.creditFull({ url: 'https://paper.example.com/story-1', client: 'Client C Media', words: '"Photo: Someone"' }, '<meta property="article:published_time" content="2026-11-26T10:00:00Z">', [{ page: 'https://paper.example.com/story-1', img }]); }
    finally { globalThis.ppCalmFetch = old; }
    const c = (await FC.copiesOf(p.id))[0];
    return { added, quickDist: T.dist(quick, mine), c: c && { via: c.via, match: c.match, full: c.full, by: c.by, pct: c.pct } };
  });
  ok(fc.quickDist > 7, 'The quick look misses a tight crop (' + fc.quickDist + ' of 64 differ)');
  ok(fc.added && fc.c && fc.c.via === 'credit' && fc.c.full === 1 && (fc.c.match === 'same' || fc.c.match === 'maybe'), 'The full check finds it: ' + JSON.stringify(fc.c));
  const none = await page.evaluate(async () => {
    const old = globalThis.ppCalmFetch; globalThis.ppCalmFetch = u => fetch(u);
    const other = URL.createObjectURL(await T.draw(700, 467, 5).convertToBlob({ type: 'image/jpeg' }));
    try { return await PP_WATCH.creditFull({ url: 'https://paper.example.com/story-2', client: 'Client C Media', words: 'x' }, '<meta property="article:published_time" content="2026-11-26T10:00:00Z">', [{ page: 'https://paper.example.com/story-2', img: other }]); }
    finally { globalThis.ppCalmFetch = old; }
  });
  ok(none === false, 'A page with a different photo adds nothing');

  // ---- 4.121 (2026-12-03): the small fingerprint alone is not enough. Ben saw a Gorilla Glue can
  // shown as "Maybe 76%" for a portrait. The real photo check must agree before a copy is added,
  // and old fingerprint-only copies move to Removed once.
  const A1 = 'd:Client A Media/Registered images/2026/11.20.26_Gala/A1.jpg';
  const imgs = await page.evaluate(async () => {
    const toData = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
    const can = new OffscreenCanvas(500, 500), x = can.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, 500, 500); x.fillStyle = '#e86a1c'; x.fillRect(200, 60, 100, 380); x.fillStyle = '#222'; x.fillRect(215, 40, 70, 30);
    return { same: await toData(await T.camera(21)), other: await toData(await can.convertToBlob({ type: 'image/jpeg' })) };
  });
  const rs = await ctx.newPage();
  rs.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await rs.goto(url('revsearch.html?job=none')); await rs.waitForTimeout(800);
  const lc = await rs.evaluate(async ([id, imgs]) => {
    const same = await libCheck(id, { url: 'https://news.example.com/s2', img: imgs.same });
    const other = await libCheck(id, { url: 'https://shop.example.com/can', img: imgs.other });
    return { same: same && { v: same.v, pct: same.pct, n: same.n }, other };
  }, [A1, imgs]);
  await rs.close();
  ok(lc.same && (lc.same.v === 'same' || lc.same.v === 'maybe'), 'A real copy of the other photo passes the photo check: ' + JSON.stringify(lc.same));
  ok(lc.other === null, 'An unrelated product picture is thrown out by the photo check');
  const cl = await page.evaluate(async id => {
    const mk = (k, extra) => FC.DB.put('copies', { id: id + '|' + k, photo: id, client: 'Client A Media', url: 'https://' + k + '/p', key: k + '/p', pk: k + '/p', site: k, match: 'maybe', pct: 76, status: 'new', ...extra });
    await mk('guess.example.com', { via: 'library' });
    await mk('checked.example.com', { via: 'library', full: 1 });
    await mk('stolen.example.com', { via: 'library', status: 'stolen' });
    await FC.meta.set('libGuessFix', '');
    const n = await FC.dropLibGuesses(), again = await FC.dropLibGuesses();
    const st = async k => (await FC.DB.get('copies', id + '|' + k)).status;
    return { n, again, g: await st('guess.example.com'), c: await st('checked.example.com'), s: await st('stolen.example.com'),
      why: ppMaybeWhy({ via: 'library', full: 1, match: 'maybe', status: 'new', pct: 45 }) };
  }, A1);
  ok(cl.n >= 1 && cl.again === 0 && cl.g === 'removed', 'Old fingerprint-only copies move to Removed once (' + cl.n + ')');
  ok(cl.c === 'new' && cl.s === 'stolen', 'Photo-checked copies and answered copies stay');
  ok(!/fingerprint only/.test(cl.why), 'A photo-checked library copy gives the normal Why Maybe: ' + cl.why);

  // ---- 4.121: a poster's artwork on its own is not your photo of someone holding it, and one
  // post matched to several frames of one shoot is one row.
  const sg = await page.evaluate(async () => {
    const m = { pct: 52, inl: 60, tiles: 30, str: 0.9, mid: 0.6, n: 120 };
    const rule = { small: PP_VERDICT.score({ ...m, cov: 0.09, skew: 0.16 }), flat: PP_VERDICT.score({ ...m, cov: 0.09, skew: 0.01 }), old: PP_VERDICT.score(m), big: PP_VERDICT.score({ ...m, cov: 0.6, skew: 0.16 }) };
    // A street photo with the art on a sign, photographed at an angle, against the art itself.
    const art = T.draw(300, 400, 31), street = T.draw(1200, 800, 32), x = street.getContext('2d');
    x.save(); x.translate(520, 260); x.transform(0.84, 0, 0.12, 1, 0, 0); x.drawImage(art, 0, 0, 220, 300); x.restore();
    const A = await createImageBitmap(street), B = await createImageBitmap(art);
    const best = await PP_ALIGN.align(A, B, undefined, { fast: true });
    const f = PP_VERDICT.fields(best, 0);
    return { rule, f: { pct: f.pct, cov: f.cov, skew: f.skew, n: f.n, tiles: f.tiles, inl: f.inl }, v: PP_VERDICT.score(f) };
  });
  ok(sg.rule.small === 'no' && sg.rule.flat === 'maybe' && sg.rule.old === 'maybe' && sg.rule.big === 'maybe', 'A small shared part that had to be stretched or slanted is not your photo: ' + JSON.stringify(sg.rule));
  ok(sg.v === 'no' && sg.f.cov < 0.2, 'The artwork alone against a photo of the sign: ' + sg.v + ' ' + JSON.stringify(sg.f));
  const fold = await page.evaluate(async () => {
    const dir = 'd:Client A Media/Registered images/2026/11.20.26_Gala/', A1 = dir + 'A1.jpg', A2 = dir + 'A2.jpg';
    const mk = (ph, k, extra) => FC.DB.put('copies', { id: ph + '|' + k, photo: ph, client: 'Client A Media', url: 'https://www.instagram.com/' + k, key: 'instagram.com/' + k, pk: 'instagram.com/' + k, site: 'instagram.com', use: 'social', match: 'maybe', status: 'new', ...extra });
    await mk(A1, 'p/POST1/', { pct: 28 }); await mk(A2, 'p/POST1/', { pct: 52 });
    await mk(A1, 'p/POST2/', { pct: 90, match: 'same' }); await mk(A2, 'p/POST2/', { pct: 95, match: 'same' });
    await FC.meta.set('frameFold', '');
    const n = await FC.foldFramesOnce(), again = await FC.foldFramesOnce();
    const g = async (ph, k) => FC.DB.get('copies', ph + '|' + k);
    const k1 = await g(A2, 'p/POST1/'), f1 = await g(A1, 'p/POST1/'), s1 = await g(A1, 'p/POST2/'), s2 = await g(A2, 'p/POST2/');
    return { n, again, keep: k1.status, frames: (k1.frames || []).map(x => x.pct), folded: f1.status, into: f1.foldedInto === k1.id, same: [s1.status, s2.status], tag: ppFrameTag(k1) };
  });
  ok(fold.n === 1 && fold.again === 0 && fold.keep === 'new' && fold.folded === 'removed' && fold.into && fold.frames.join() === '28', 'One post matched to 2 frames of a shoot is one row, the best match kept: ' + JSON.stringify(fold));
  ok(fold.same.join() === 'new,new', 'Same matches keep their own rows');
  ok(/\+1 other frame/.test(fold.tag), 'The kept row says "+1 other frame"');

  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
