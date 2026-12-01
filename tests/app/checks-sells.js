// Big batch pick 6 (2026-12-01): Where each client sells. A list of agencies and sites on the
// client's page (Clients and photos › a client). Copies already there become Licensed (Undo
// works), later copies there are Licensed by themselves, and a search doesn't download their
// pictures.
process.env.NP = process.env.NP || '300'; process.env.NC = process.env.NC || '80';
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1440, height: 900 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);
  await seed(page);
  // A New copy of Client A Media on an agency site.
  const cid = await page.evaluate(async () => {
    const p = (await FC.DB.by('photos', 'client', 'Client A Media'))[0];
    const c = { id: p.id + '|agency.example.com/x', photo: p.id, client: 'Client A Media', url: 'https://www.agency.example.com/x', key: 'agency.example.com/x', pk: 'agency.example.com/x', site: 'agency.example.com', title: '', thumb: '', img: '', engines: ['google'], match: 'same', pct: 90, status: 'new', firstSeen: new Date().toISOString(), lastSeen: new Date().toISOString(), times: 1 };
    await FC.DB.put('copies', c);
    return c.id;
  });
  await page.evaluate(() => { location.hash = 'photos?client=' + encodeURIComponent('Client A Media'); });
  await page.waitForSelector('#photoSells');
  ok(await page.evaluate(() => /Where this client sells/.test(document.getElementById('photoSells').textContent) && document.querySelectorAll('#sellKind option').length === 4), 'The client\'s page has "Where this client sells" with 4 kinds of site');
  await page.waitForTimeout(1500);
  await page.fill('#sellSite', 'https://www.Agency.example.com/photos/123');
  await page.click('[data-act="selladd"]'); await page.waitForTimeout(800);
  let r = await page.evaluate(async id => ({ c: (await FC.DB.get('copies', id)).status, cl: await FC.DB.get('clients', 'Client A Media'), row: document.querySelector('#photoSells .clsr') && document.querySelector('#photoSells .clsr').textContent, toast: document.getElementById('toast').textContent }), cid);
  ok(r.cl.licensed.includes('example.com') || r.cl.licensed.includes('agency.example.com'), 'Added as the client\'s site (address tidied): ' + r.cl.licensed.join());
  ok(r.c === 'licensed', 'The copy already there is Licensed now');
  ok(/Picture agency/.test(r.row || '') && /Undo/.test(r.toast), 'The row says what kind of site, and Undo is offered');
  // Undo puts it all back.
  await page.evaluate(() => [...document.querySelectorAll('#toast button')].find(b => /Undo/.test(b.textContent)).click()); await page.waitForTimeout(800);
  r = await page.evaluate(async id => ({ c: (await FC.DB.get('copies', id)).status, cl: await FC.DB.get('clients', 'Client A Media') }), cid);
  ok(r.c === 'new' && !(r.cl.licensed || []).length, 'Undo: the copy is New again and the site is off the list');
  // Add again, then Take off.
  await page.fill('#sellSite', 'agency.example.com'); await page.selectOption('#sellKind', 'own');
  await page.click('[data-act="selladd"]'); await page.waitForTimeout(800);
  ok(await page.evaluate(() => /Client's own site/.test(document.getElementById('photoSells').textContent)), 'The kind picked is shown');
  // A search: a link there for this client's photo is not downloaded.
  const s = await page.evaluate(async () => {
    const p = (await FC.DB.by('photos', 'client', 'Client A Media'))[0], q = (await FC.DB.by('photos', 'client', 'Client B Media'))[0];
    const f = document.createElement('iframe'); f.src = 'revsearch.html'; document.body.appendChild(f);
    await new Promise(r => f.onload = r); await new Promise(r => setTimeout(r, 800));
    const w = f.contentWindow;
    return [await w.sellsHere({ fcId: p.id }, { site: 'agency.example.com', url: 'https://agency.example.com/a' }), await w.sellsHere({ fcId: q.id }, { site: 'agency.example.com', url: 'https://agency.example.com/a' }), await w.sellsHere({ fcId: p.id }, { site: 'other.com', url: 'https://other.com/a' })];
  });
  ok(s[0] === true && s[1] === false && s[2] === false, 'A search skips downloading only this client\'s sell sites: ' + s.join());
  await page.click('#photoSells [data-act="sellrm"]'); await page.waitForTimeout(800);
  ok(await page.evaluate(async () => !((await FC.DB.get('clients', 'Client A Media')).licensed || []).length && !document.querySelector('#photoSells .clsr')), 'Take off removes the site');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
