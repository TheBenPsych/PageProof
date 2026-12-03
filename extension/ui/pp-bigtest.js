// Tools › Big shoots test: app.html#bigtest
// Ben (2026-12-03): prove Smart big shoots works before the team and management rely on it.
// You pick a Drive folder by hand (a test shoot). Its photos never become client photos: they are
// not added to Clients, Keep searching or the daily batch, and nothing goes to Copies found.
// PageProof sorts the folder the Smart way, then runs two big searches side by side:
//   1. Smart: only the frames Smart would search (lead frames and likely frames)
//   2. Every frame: every other frame of the folder
// The report then shows what Smart would have caught or missed, and the searches and time it saves.
// Drive is only read (the folder is picked read-only). Nothing in it is ever changed.
const BTI = (() => {
  const s = (p, z = 16) => `<svg viewBox="0 0 16 16" width="${z}" height="${z}" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  return {
    test: s('<path d="M6 1.8h4M7 1.8v4.4L3 13a1 1 0 0 0 .9 1.4h8.2A1 1 0 0 0 13 13L9 6.2V1.8"/><path d="M4.6 10.2h6.8"/>'),
    folder: s('<path d="M1.8 4.2a1 1 0 0 1 1-1h3.4l1.5 1.6h5.5a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1H2.8a1 1 0 0 1-1-1z"/>'),
    print: s('<path d="M4 6V2h8v4M4 11.5H2.5v-5h11v5H12"/><rect x="4" y="9.5" width="8" height="4.5"/>'),
    stop: s('<rect x="4" y="4" width="8" height="8" rx="1"/>'),
    play: s('<path d="M5 3.2v9.6L12.6 8z"/>'),
    check: s('<path d="m3 8.5 3.2 3L13 4.5"/>'),
    x: s('<path d="M4 4l8 8M12 4l-8 8"/>'),
    chev: s('<path d="m6 3.5 4.5 4.5L6 12.5"/>', 14),
  };
})();
const BT_MAX = 3000, BT_JOB = 50, BT_READ = 8, BT_PREP = 3;
// Runs fn on every item, a few at a time (Drive answers each file slowly, but answers several at once).
async function btPool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } }));
}
const BT = { dir: null, handles: null, busy: '', n: 0, of: 0, err: '', open: '', name: '', hide: false, stopAsk: false, polled: 0 };

const PP_BIGTEST = (() => {
  const key = id => 'bigTest:' + id;
  async function list() { const l = await FC.meta.get('bigTests'); return Array.isArray(l) ? l : []; }
  async function get(id) { return id ? FC.meta.get(key(id)) : null; }
  async function put(t) {
    await FC.meta.set(key(t.id), t);
    const l = (await list()).filter(x => x.id !== t.id);
    l.unshift({ id: t.id, name: t.name, created: t.created, state: t.state, n: t.frames.length, folder: t.folder });
    await FC.meta.set('bigTests', l.slice(0, 20));
  }
  async function drop(id) {
    const t = await get(id);
    if (t) await stopJobs(t);
    await FC.meta.set(key(id), null);
    await FC.meta.set('bigTests', (await list()).filter(x => x.id !== id));
  }
  // Every photo file in the folder and its folders (read only).
  async function walk(dir, pre, out) {
    for await (const [name, h] of dir.entries()) {
      if (out.length >= BT_MAX) return out;
      if (h.kind === 'directory') { if (!name.startsWith('.')) await walk(h, pre + name + '/', out); }
      else if (RS_UTIL.IMAGE_EXT.test(name)) out.push([pre + name, h]);
    }
    return out;
  }
  // Step 1: read the small preview inside each photo (about 64 KB): its look, sharpness and file info.
  async function readFrame(rel, file) {
    const f = { id: rel, name: rel.split('/').pop(), folder: rel.slice(0, rel.lastIndexOf('/') + 1) };
    let r = null;
    if (/\.jpe?g$/i.test(f.name)) { try { r = await FC.previewRead(file); } catch (e) { r = null; } }
    if (r && r.info) f.info = r.info;
    if (r && r.look) { f.look = r.look; if (r.q) { f.lum = r.q.lum; f.sharp = r.q.sharp; } return f; }
    // No preview inside: a small drawing of the whole photo instead.
    try {
      const b = await createImageBitmap(file), k = Math.min(1, 320 / Math.max(b.width, b.height));
      const c = new OffscreenCanvas(Math.max(1, Math.round(b.width * k)), Math.max(1, Math.round(b.height * k)));
      c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); if (b.close) b.close();
      f.look = FC.lookOfBitmap(c); const q = FC.previewQuality(c); f.lum = q.lum; f.sharp = q.sharp;
      if (!f.info) f.info = { w: 0, h: 0 };
    } catch (e) { f.bad = 1; }
    return f;
  }
  // Step 2: sort the folder exactly the way Smart big shoots sorts a client's shoot.
  async function sortFrames(frames) {
    const k = await FC.keep();
    const bigFrom = [50, 100, 200].includes(+k.bigFrom) ? +k.bigFrom : 100;
    const wl = FC.bigWords(k.likelyWords, FC.BIG_WORDS_LIKELY), wr = FC.bigWords(k.restWords, FC.BIG_WORDS_REST);
    const shoots = new Map();
    for (const f of frames) { if (f.bad) continue; const s = FC.shootKey(f); if (!shoots.has(s)) shoots.set(s, []); shoots.get(s).push(f); }
    let sets = 0, big = 0;
    for (const ps of shoots.values()) { const r = FC.sortShoot(ps, bigFrom, wl, wr); if (r.big) { big++; sets += r.sets.length; } }
    for (const f of frames) {
      if (f.bad) { f.ph = 0; continue; }
      f.ph = FC.resting(f, null, k) ? 2 : 1;
      f.why = FC.likelyOf(f).slice(0, 3);
      f.lead = f.bigSet === f.id ? 1 : 0;
    }
    return { bigFrom, shoots: shoots.size, big, sets };
  }
  // Step 3: get each photo ready (a search copy drawn from its pixels) and start the searches:
  // all Smart frames first, then every other frame, at most 50 photos a search.
  async function prepareAndStart(t, handles, onStep) {
    t.jobs = t.jobs || { 1: [], 2: [] };
    for (const ph of [1, 2]) {
      const todo = t.frames.filter(f => f.ph === ph && !f.job);
      for (let i = 0; i < todo.length; i += BT_JOB) {
        if (BT.stopAsk) return false;
        const chunk = todo.slice(i, i + BT_JOB), pics = [];
        const got = new Array(chunk.length);
        await btPool(chunk, BT_PREP, async (f, k) => {
          if (BT.stopAsk) return;
          const h = handles.get(f.id);
          if (!h) { f.missing = 1; return; }
          try { const p = await RS_JOB.prepare(await h.getFile(), { btId: f.id }); if (p.error) f.bad = 1; else { got[k] = p; f.tb = await smallThumb(p.thumb); } }
          catch (e) { f.bad = 1; }
          onStep && onStep();
        });
        if (BT.stopAsk) return false;
        pics.push(...got.filter(Boolean));
        if (!pics.length) continue;
        const job = await RS_JOB.create(pics, { kind: 'new' });
        if (!job) throw new Error('No search site is ticked. Tick at least one in Settings › Searching.');
        job.bigTest = { id: t.id, ph, part: t.jobs[ph].length + 1 };
        await RS_DB.put('jobs', job.id, job);
        pics.forEach((p, k) => { const f = t.frames.find(x => x.id === p.btId); if (f) { f.job = job.id; f.ji = k; } });
        t.jobs[ph].push(job.id);
        await RS_JOB.open(job, { quiet: true });
        await put(t);
      }
    }
    return true;
  }
  async function smallThumb(url) {
    try {
      const b = await createImageBitmap(await (await fetch(url)).blob()), k = Math.min(1, 96 / Math.max(b.width, b.height));
      const c = new OffscreenCanvas(Math.max(1, Math.round(b.width * k)), Math.max(1, Math.round(b.height * k)));
      c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
      const bl = await c.convertToBlob({ type: 'image/jpeg', quality: 0.7 });
      return await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(bl); });
    } catch (e) { return ''; }
  }
  async function stopJobs(t) {
    const ids = new Set([...(t.jobs ? [...(t.jobs[1] || []), ...(t.jobs[2] || [])] : [])]);
    const q = ((await api.storage.local.get('fcBgJobs')).fcBgJobs || []).filter(id => !ids.has(id));
    await api.storage.local.set({ fcBgJobs: q });
    for (const id of ids) { const j = await RS_DB.get('jobs', id).catch(() => null); if (j && !j.finished) { j.stoppedAt = new Date().toISOString(); j.finished = j.stoppedAt; await RS_DB.put('jobs', id, j); } }
  }
  // A link the search kept as a copy (Same or Maybe), the way the search results page counts it.
  function isCopy(l) {
    if (!l || !l.url) return false;
    try { if (typeof RS_LISTS !== 'undefined' && RS_LISTS.isHidden(l.site, l.url)) return false; } catch (e) { /* lists not read */ }
    if (l.rescued) return true;
    if (l.pct == null) return false;
    const v = PP_VERDICT.score(l);
    if (!['same', 'maybe'].includes(v)) return false;
    if (l.onPage === 'notSeen' || l.onPage === 'card') return false;
    return true;
  }
  const doneRun = p => Object.values(p.runs || {}).every(r => !['wait', 'go', 'captcha'].includes(r.state));
  const ranAny = p => Object.values(p.runs || {}).some(r => r.state === 'done');
  // The numbers: which pages each frame found, and what Smart alone would have caught.
  async function report(t) {
    const jobs = new Map();
    for (const id of [...(t.jobs ? t.jobs[1] || [] : []), ...(t.jobs ? t.jobs[2] || [] : [])]) jobs.set(id, await RS_DB.get('jobs', id).catch(() => null));
    const fr = t.frames.filter(f => !f.bad && !f.missing && f.job);
    const by = new Map(), pages = new Map();
    let t0 = { 1: Infinity, 2: Infinity }, t1 = { 1: 0, 2: 0 }, done = { 1: 0, 2: 0 }, of = { 1: 0, 2: 0 };
    for (const f of fr) {
      const j = jobs.get(f.job), p = j && j.pics[f.ji];
      of[f.ph]++;
      const st = { f, done: !!(p && doneRun(p)), ran: !!(p && ranAny(p)), pages: [], thumb: (p && p.thumb) || '' };
      if (p && st.done) {
        done[f.ph]++;
        if (p.t0) t0[f.ph] = Math.min(t0[f.ph], p.t0);
        for (const r of Object.values(p.runs || {})) if (r.at) t1[f.ph] = Math.max(t1[f.ph], r.at);
        for (const l of p.links || []) {
          if (!isCopy(l)) continue;
          const pk = FC.pageKey(l.url);
          if (!st.pages.includes(pk)) st.pages.push(pk);
          if (!pages.has(pk)) pages.set(pk, { pk, url: l.url, site: l.site || '', thumb: String(l.thumb || '').length < 40000 ? l.thumb || '' : '', frames: [], same: false });
          const e = pages.get(pk); if (!e.frames.includes(f.id)) e.frames.push(f.id); if (PP_VERDICT.score(l) === 'same') e.same = true;
        }
      }
      by.set(f.id, st);
    }
    // Smart searches the lead and likely frames. A set whose Smart frame found a copy is woken:
    // its other frames are searched too (that is what Smart does when a lead finds a copy).
    const hitSets = new Set();
    for (const st of by.values()) if (st.f.ph === 1 && st.pages.length && st.f.bigSet) hitSets.add(st.f.bigSet);
    const how = f => f.ph === 1 ? (f.why && f.why.length ? 'likely' : f.lead ? 'lead' : 'small') : f.bigSet && hitSets.has(f.bigSet) ? 'woken' : 'rest';
    const smartF = new Set([...by.values()].filter(st => how(st.f) !== 'rest').map(st => st.f.id));
    for (const e of pages.values()) {
      e.smart = e.frames.some(id => smartF.has(id));
      const hs = e.frames.filter(id => smartF.has(id)).map(id => how(by.get(id).f));
      e.how = ['lead', 'likely', 'small', 'woken'].find(h => hs.includes(h)) || 'rest';
    }
    const all = [...pages.values()], caught = all.filter(e => e.smart), missed = all.filter(e => !e.smart);
    const ms = ph => (t1[ph] && t0[ph] < Infinity ? Math.max(0, t1[ph] - t0[ph]) : 0);
    const n1 = done[1], n2 = done[2], wall = ms(1) + ms(2), perPhoto = (n1 + n2) ? wall / (n1 + n2) : 0;
    const smartN = [...smartF].filter(id => by.get(id).done).length;
    const sets = new Set(fr.map(f => f.bigSet).filter(Boolean)).size;
    const finished = n1 === of[1] && n2 === of[2];
    return { frames: fr.length, bad: t.frames.filter(f => f.bad || f.missing).length, sets, leads: fr.filter(f => f.lead).length, likely: fr.filter(f => f.why && f.why.length).length,
      ph1: of[1], ph2: of[2], n1, n2, smartN, wokenN: [...by.values()].filter(st => how(st.f) === 'woken').length, hitSets: hitSets.size,
      ms1: ms(1), ms2: ms(2), perPhoto, pages: all.length, caught: caught.length, missed: missed.length, finished,
      framesWith: [...by.values()].filter(st => st.pages.length).length,
      rows: all.sort((a, b) => (a.smart - b.smart) || a.site.localeCompare(b.site)).slice(0, 400).map(e => ({ ...e, fthumb: (t.frames.find(f => f.id === e.frames[0]) || {}).tb || '', fname: (e.frames[0] || '').split('/').pop(), nf: e.frames.length })) };
  }
  async function progress(t) {
    let n = 0, of = 0, run = 0;
    for (const id of [...(t.jobs ? t.jobs[1] || [] : []), ...(t.jobs ? t.jobs[2] || [] : [])]) {
      const j = await RS_DB.get('jobs', id).catch(() => null);
      if (!j) continue;
      for (const p of j.pics) { of++; if (doneRun(p)) n++; }
      if (!j.finished) run++;
    }
    return { n, of, run };
  }
  return { list, get, put, drop, walk, readFrame, sortFrames, prepareAndStart, stopJobs, report, progress, isCopy };
})();

// ---- the page
const btMin = ms => { const m = Math.round(ms / 60000); if (m < 1) return 'under a minute'; if (m < 90) return m + ' min'; const h = ms / 3600000; return (h < 36 ? Math.round(h * 10) / 10 + ' hours' : Math.round(h / 24 * 10) / 10 + ' days'); };
const btPct = (a, b) => (b ? Math.round(a / b * 100) : 0);
const btHow = { lead: 'Lead frame', likely: 'Likely frame', small: 'Small shoot (all searched)', woken: 'Woken set', rest: 'Only the every-frame search' };
function btName(t) { return t.hide ? 'Test shoot' : esc(t.name || t.folder || 'Test shoot'); }

async function btReportHtml(t) {
  const r = await PP_BIGTEST.report(t);
  const all = r.n1 + r.n2, saved = Math.max(0, all - r.smartN);
  const smartMs = r.perPhoto * r.smartN, fullMs = r.perPhoto * all;
  const verdict = !r.pages ? 'No copies were found in this folder, so there was nothing for Smart to miss.' :
    r.missed === 0 ? `Smart caught every copy found: ${r.caught} of ${r.pages} pages, with ${btPct(r.smartN, all)}% of the searches.` :
    `Smart caught ${r.caught} of ${r.pages} pages (${btPct(r.caught, r.pages)}%) with ${btPct(r.smartN, all)}% of the searches. ${plural(r.missed, 'page was', 'pages were')} only found by searching every frame (listed below).`;
  const bar = (label, n, max, c) => `<div class="btbar"><span>${label}</span><i style="--w:${max ? Math.max(1, n / max * 100) : 0}%;--c:${c}"></i><b class="num">${n.toLocaleString()}</b></div>`;
  const row = e => `<tr class="${e.smart ? '' : 'miss'}"><td>${e.fthumb ? `<img src="${e.fthumb}" alt="">` : ''}</td><td><b class="btsite">${esc(e.site)}</b><span class="kfaint btu">${esc(String(e.url).slice(0, 90))}</span></td><td>${esc(e.fname)}${e.nf > 1 ? ` <span class="kfaint">+${e.nf - 1} more</span>` : ''}</td><td>${e.smart ? `<span class="tag ok">${btHow[e.how] || 'Smart'}</span>` : '<span class="tag warn">Missed by Smart</span>'}</td><td>${e.same ? 'Same' : 'Maybe'}</td></tr>`;
  return `<section class="card btrep" id="btReport">
    <div class="btrh"><div><div class="kfaint">PageProof · Smart big shoots test</div><h2>${btName(t)}</h2><div class="kfaint">${r.frames.toLocaleString()} photos · ${plural(r.sets, 'look-alike set')} · started ${esc(new Date(t.created).toLocaleString())}${r.finished ? '' : ' · <b>still running: numbers so far</b>'}</div></div>
      <div class="btra noprint"><label class="achk"><input type="checkbox" data-act="bthide" ${t.hide ? 'checked' : ''}> Hide the name</label><button class="btn kbtn primary" data-act="btprint">${BTI.print}Print or save as PDF</button></div></div>
    <p class="btverdict" id="btVerdict">${verdict}</p>
    <div class="ktiles2 cltiles4 bttiles">
      ${clTile(KC.blue, KI.photo, all.toLocaleString() + ' → ' + r.smartN.toLocaleString(), 'Searches', `${btPct(saved, all)}% fewer with Smart`)}
      ${clTile(KC.green, KI.clock, r.perPhoto ? btMin(fullMs) + ' → ' + btMin(smartMs) : '…', 'Search time', 'at the speed measured in this test')}
      ${clTile(KC.teal, KI.copies, r.pages ? r.caught + ' of ' + r.pages : '0', 'Copies (pages) Smart caught', r.pages ? btPct(r.caught, r.pages) + '% caught' : 'none found')}
      ${clTile(r.missed ? KC.amber : KC.green, r.missed ? BTI.x : BTI.check, r.missed.toLocaleString(), 'Missed by Smart', r.missed ? 'only found by searching every frame' : 'nothing missed')}</div>
    <div class="btgrid"><div class="btcol"><div class="kh3">Searches</div>${bar('Every frame', all, all, '#9AA4B2')}${bar('Smart', r.smartN, all, KC.blue)}
      <div class="kh3">What Smart searched</div><ul class="btul"><li>${plural(r.leads, 'lead frame')} (one for each look-alike set)</li><li>${plural(r.likely, 'likely frame')} (edited, captioned, rated, cropped, renamed or in a Selects folder)</li><li>${plural(r.wokenN, 'frame')} of ${plural(r.hitSets, 'set')} woken because a lead or likely frame found a copy</li><li>${plural(all - r.smartN, 'frame')} rested (no search of their own)</li></ul></div>
      <div class="btcol"><div class="kh3">How the test worked</div><ol class="btul"><li>PageProof read the folder and sorted it the Smart way, exactly as it sorts a client's shoot.</li><li>Search 1 searched only the frames Smart would search.</li><li>Search 2 searched every other frame, once.</li><li>A copy page found in search 2 that Smart's frames never found counts as missed. A set whose lead found a copy counts as searched by Smart, because Smart wakes that set.</li></ol>
      <p class="kfaint">Copies are pages the search kept as Same or Maybe. Times are the searches' own times on this computer (${r.perPhoto ? Math.round(r.perPhoto / 1000) + ' s a photo' : 'not measured yet'}). These photos were not added to any client and nothing was changed in Drive.</p></div></div>
    ${r.pages ? `<div class="kh3">Copies found (${r.pages})</div><table class="bttab"><thead><tr><th></th><th>Page</th><th>Frame</th><th>Found by</th><th>Match</th></tr></thead><tbody>${r.rows.map(row).join('')}</tbody></table>` : ''}
    ${r.bad ? `<p class="kfaint">${plural(r.bad, 'photo')} could not be opened and ${r.bad === 1 ? 'was' : 'were'} left out.</p>` : ''}
  </section>`;
}

V.bigtest = async () => {
  const tests = await PP_BIGTEST.list();
  const id = routeArg('id') || BT.open || '';
  const t = id ? await PP_BIGTEST.get(id) : null;
  const hd = head('Tools', 'Big shoots test', 'Test Smart big shoots on a folder you pick. Its photos are not added to any client, Keep searching or the daily batch.');
  // ---- one test
  if (t) {
    BT.open = t.id;
    let body = '';
    if (t.state === 'running' || t.state === 'done') {
      const pr = await PP_BIGTEST.progress(t);
      const fin = pr.of && pr.n >= pr.of;
      if (fin && t.state !== 'done') { t.state = 'done'; t.done = new Date().toISOString(); await PP_BIGTEST.put(t); }
      body = `${fin ? '' : `<section class="card btrun" id="btRun">${kSq(KC.blue, BTI.play, 36)}<div><b>Searching: ${pr.n.toLocaleString()} of ${pr.of.toLocaleString()} photos done</b><span>The Smart frames go first, then every other frame. It runs in the background like any big search (see All searches), so this page can be closed. Keep the browser open.</span><div class="kbarline"><i style="width:${btPct(pr.n, pr.of)}%"></i></div></div><button class="btn kbtn" data-act="btstop">${BTI.stop}Stop the test</button></section>`}
        ${await btReportHtml(t)}`;
    } else if (BT.busy) {
      body = `<section class="card btrun" id="btRun">${kSq(KC.blue, BTI.folder, 36)}<div><b>${esc(BT.busy)}: ${BT.n.toLocaleString()} of ${BT.of.toLocaleString()}${(r => r ? ' · about ' + btMin((BT.of - BT.n) / r) + ' left' : '')(BT.t0 && BT.n - (BT.n0 || 0) >= 10 ? (BT.n - (BT.n0 || 0)) / (Date.now() - BT.t0) : 0)}</b><span>${esc(BT.why || '')} Keep this page open until step 2 is done; after that the searches run in the background.</span><div class="kbarline"><i style="width:${btPct(BT.n, BT.of)}%"></i></div></div><button class="btn kbtn" data-act="btstop">${BTI.stop}Stop</button></section>`;
    } else {
      body = `<section class="card btrun" id="btRun">${kSq(KC.amber, BTI.folder, 36)}<div><b>This test stopped before all its searches were started</b><span>Pick the same folder again to carry on where it stopped, or delete the test.</span></div><button class="btn kbtn primary" data-act="btresume">${BTI.folder}Pick the folder again</button></section>
        ${t.jobs ? await btReportHtml(t) : ''}`;
    }
    return hd + `<div class="rvn kpn btpage"><div class="btback noprint"><a class="klink" href="#bigtest" data-act="btlist">‹ All tests</a><span class="sp"></span><button class="klink" data-act="btdel" data-v="${esc(t.id)}">Delete this test</button></div>${BT.err ? `<div class="kbar warn slim" id="btErr"><div><b>${esc(BT.err)}</b></div></div>` : ''}${body}</div>`;
  }
  BT.open = '';
  const rows = tests.map(x => `<a class="btrow" href="#bigtest?id=${encodeURIComponent(x.id)}" data-act="btopen" data-v="${esc(x.id)}">${kSq(x.state === 'done' ? KC.green : KC.blue, BTI.test, 32)}<span class="kn1"><b>${esc(x.name || x.folder || 'Test shoot')}</b><span class="kfaint">${(x.n || 0).toLocaleString()} photos · ${esc(new Date(x.created).toLocaleDateString())} · ${x.state === 'done' ? 'Report ready' : 'Running'}</span></span>${BTI.chev}</a>`).join('');
  return hd + `<div class="rvn kpn btpage">
    <section class="card btstart" id="btStart">${kSq(KC.blue, BTI.test, 48)}<div class="btst"><b>Start a test</b>
      <ol class="btul"><li>Pick a folder with one big shoot (for example a celebrity shoot from Drive). PageProof only reads it.</li><li>PageProof sorts it the Smart way: look-alike sets, lead frames, likely frames.</li><li>It searches the Smart frames first, then every other frame once.</li><li>You get a report you can print: searches saved, time saved, and any copy Smart would have missed.</li></ol>
      <label class="btlab">Name for the report <input id="btName" type="text" maxlength="60" placeholder="e.g. Red carpet test A" value="${esc(BT.name)}"></label>
      <p class="kfaint">A folder of 500 photos runs about as long as a 500-photo big search. Keep searching carries on at half speed meanwhile.</p>
      ${BT.err ? `<div class="kbar warn slim" id="btErr"><div><b>${esc(BT.err)}</b></div></div>` : ''}
      <button class="btn kbtn primary big" data-act="btpick">${BTI.folder}Pick the test folder</button></div></section>
    ${tests.length ? `<section class="card btlist" id="btList"><div class="kh2">Tests</div>${rows}</section>` : ''}</div>`;
};
V.bigtest.after = () => { const i = document.getElementById('btName'); if (i) i.addEventListener('input', () => { BT.name = i.value; }); };

async function btRun(t, handles) {
  BT.stopAsk = false; BT.err = '';
  try {
    if (!t.sorted) {
      BT.busy = 'Step 1 of 2: reading each photo\'s small preview'; BT.why = 'Quick: about 64 KB per photo. This sorts the folder into look-alike sets, lead frames and likely frames.'; BT.n = 0; BT.of = t.frames.length; render(true);
      let last = 0;
      BT.t0 = Date.now(); BT.n0 = 0;
      await btPool(t.frames, BT_READ, async f => {
        if (BT.stopAsk) return;
        if (!f.read) { const h = handles.get(f.id); try { Object.assign(f, await PP_BIGTEST.readFrame(f.id, await h.getFile())); } catch (e) { f.bad = 1; } f.read = 1; }
        BT.n++; if (Date.now() - last > 700) { last = Date.now(); render(true); }
      });
      if (BT.stopAsk) { await PP_BIGTEST.put(t); return; }
      t.sort = await PP_BIGTEST.sortFrames(t.frames); t.sorted = 1;
      await PP_BIGTEST.put(t);
    }
    BT.busy = 'Step 2 of 2: getting each photo ready to search'; BT.why = 'Slower: each full photo is downloaded from Drive to make its search copy. The Smart frames go first and start searching right away (see All searches); the other frames join the line as they get ready.'; BT.n = BT.n0 = t.frames.filter(f => f.job || f.bad).length; BT.of = t.frames.length; BT.t0 = Date.now(); render(true);
    let last = 0;
    const ok = await PP_BIGTEST.prepareAndStart(t, handles, () => { BT.n++; if (Date.now() - last > 700) { last = Date.now(); render(true); } });
    if (ok) t.state = 'running';
    await PP_BIGTEST.put(t);
  } catch (e) { BT.err = String(e.message || e); await PP_BIGTEST.put(t).catch(() => {}); }
  finally { BT.busy = ''; render(true); }
}
async function btPickFolder() {
  try { return await window.showDirectoryPicker({ id: 'pageproof-bigtest', mode: 'read' }); }
  catch (e) { if (e && e.name === 'AbortError') return null; throw e; }
}
Object.assign(ACTS, {
  btpick: async () => {
    BT.err = '';
    const dir = await btPickFolder().catch(e => { BT.err = 'Could not open that folder: ' + (e.message || e); return null; });
    if (!dir) return render(true);
    const files = await PP_BIGTEST.walk(dir, '', []);
    if (!files.length) { BT.err = 'No photos in that folder.'; return render(true); }
    const handles = new Map(files);
    const t = { id: 'bt' + Date.now(), name: (BT.name || '').trim() || dir.name, folder: dir.name, created: new Date().toISOString(), state: 'reading', hide: false,
      frames: files.map(([rel]) => ({ id: rel, name: rel.split('/').pop(), folder: rel.slice(0, rel.lastIndexOf('/') + 1) })), jobs: { 1: [], 2: [] } };
    if (files.length >= BT_MAX) toast('Only the first ' + BT_MAX.toLocaleString() + ' photos are used for one test.');
    await PP_BIGTEST.put(t);
    BT.open = t.id; BT.name = '';
    history.replaceState(null, '', '#bigtest?id=' + t.id);
    btRun(t, handles);
  },
  btresume: async () => {
    const t = await PP_BIGTEST.get(BT.open); if (!t) return;
    const dir = await btPickFolder().catch(() => null); if (!dir) return;
    const handles = new Map(await PP_BIGTEST.walk(dir, '', []));
    if (!t.frames.some(f => handles.has(f.id))) { BT.err = 'That is not the same folder: none of its photos match this test.'; return render(true); }
    btRun(t, handles);
  },
  btstop: async () => {
    if (BT.busy) { BT.stopAsk = true; return; }
    const t = await PP_BIGTEST.get(BT.open); if (!t) return;
    await PP_BIGTEST.stopJobs(t);
    t.state = 'done'; t.stopped = new Date().toISOString(); await PP_BIGTEST.put(t);
    toast('Test stopped. The report shows what was searched so far.'); render(true);
  },
  btopen: async v => { BT.open = v; BT.err = ''; },
  btlist: async () => { BT.open = ''; BT.err = ''; },
  btdel: async v => { await PP_BIGTEST.drop(v); BT.open = ''; history.replaceState(null, '', '#bigtest'); toast('Test deleted. Its photos in Drive are untouched.'); render(true); },
  bthide: async () => { const t = await PP_BIGTEST.get(BT.open); if (!t) return; t.hide = !t.hide; await PP_BIGTEST.put(t); render(true); },
  btprint: async () => { document.body.classList.add('btprinting'); setTimeout(() => { window.print(); setTimeout(() => document.body.classList.remove('btprinting'), 500); }, 50); },
});
// While a test runs, its page refreshes every 20 seconds.
setInterval(() => { if (state.shown === 'bigtest' && BT.open && !BT.busy && !document.hidden) render(true); }, 20000);
// Tools › All tools: a small card for the test.
async function btToolCard() {
  const l = await PP_BIGTEST.list().catch(() => []);
  return `<section class="card pdt" id="btTool"><div class="kh2">Big shoots test</div><span class="kmuted">Test Smart big shoots on a folder you pick and print a report for the team.${l.length ? ` ${plural(l.length, 'test')} so far.` : ''}</span><a class="btn kbtn" href="#bigtest">${BTI.test}Open the test</a></section>`;
}
