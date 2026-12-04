// Big shoots test: the part shared by the test page (app.html#bigtest, ui/pp-bigtest.js) and the
// pinned search tab (runner.html, which says when a test is done, 2026-12-04 pick 6).
// Ben (2026-12-03): prove Smart big shoots works before the team and management rely on it.
// You pick a Drive folder by hand (a test shoot). Its photos never become client photos: they are
// not added to Clients, Keep searching or the daily batch, and nothing goes to Copies found.
// PageProof sorts the folder the Smart way, then runs two big searches side by side:
//   1. Smart: only the frames Smart would search (lead frames and likely frames)
//   2. Every frame: every other frame of the folder (Full check), or 1 in 5 of them (Quick check)
// The report then shows what Smart would have caught or missed, and the searches and time it saves.
// Drive is only read (the folder is picked read-only). Nothing in it is ever changed.
const BT_MAX = 3000, BT_JOB = 50, BT_READ = 8, BT_PREP = 3, BT_SAMPLE = 5, BT_RATE = 45000;
// Runs fn on every item, a few at a time (Drive answers each file slowly, but answers several at once).
async function btPool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } }));
}

const PP_BIGTEST = (() => {
  const key = id => 'bigTest:' + id;
  async function list() { const l = await FC.meta.get('bigTests'); return Array.isArray(l) ? l : []; }
  async function get(id) { return id ? FC.meta.get(key(id)) : null; }
  async function put(t) {
    await FC.meta.set(key(t.id), t);
    const l = (await list()).filter(x => x.id !== t.id);
    l.unshift({ id: t.id, name: t.name, created: t.created, state: t.state, n: t.frames.length, folder: t.folder, mode: t.mode || 'full', stopped: t.stopped || '' });
    await FC.meta.set('bigTests', l.slice(0, 20));
  }
  async function drop(id) {
    const t = await get(id);
    if (t) await stopJobs(t);
    await FC.meta.set(key(id), null);
    await FC.meta.set('bigTests', (await list()).filter(x => x.id !== id));
    await RS_DB.del('handles', 'bt:' + id).catch(() => {});
    await setFirst(id, false);
  }
  // The test folder is remembered (read only), so a stopped test carries on with one click (pick 4).
  async function remember(id, dir) { try { await RS_DB.put('handles', 'bt:' + id, dir); } catch (e) { /* the folder is picked again instead */ } }
  async function folderOf(id) { try { return await RS_DB.get('handles', 'bt:' + id); } catch (e) { return null; } }
  // "Test goes first" (pick 5): Keep searching starts nothing new while this test searches.
  async function setFirst(id, on) {
    const l = ((await api.storage.local.get('fcTestFirst')).fcTestFirst || []).filter(x => x !== id);
    if (on) l.push(id);
    await api.storage.local.set({ fcTestFirst: l });
  }
  async function isFirst(id) { return ((await api.storage.local.get('fcTestFirst')).fcTestFirst || []).includes(id); }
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
  // Sort the folder exactly the way Smart big shoots sorts a client's shoot.
  async function sortFrames(frames) {
    const k = await FC.keep();
    const bigFrom = [50, 100, 200].includes(+k.bigFrom) ? +k.bigFrom : 100;
    const leads = [2, 3].includes(+k.bigLeads) ? +k.bigLeads : 1;
    const wl = FC.bigWords(k.likelyWords, FC.BIG_WORDS_LIKELY), wr = FC.bigWords(k.restWords, FC.BIG_WORDS_REST);
    const shoots = new Map();
    for (const f of frames) { if (f.bad) continue; const s = FC.shootKey(f); if (!shoots.has(s)) shoots.set(s, []); shoots.get(s).push(f); }
    let sets = 0, big = 0;
    for (const ps of shoots.values()) { const r = FC.sortShoot(ps, bigFrom, wl, wr, leads); if (r.big) { big++; sets += r.sets.length; } }
    for (const f of frames) {
      if (f.bad) { f.ph = 0; continue; }
      f.ph = FC.resting(f, null, k) ? 2 : 1;
      f.why = FC.likelyOf(f).slice(0, 3);
      f.lead = f.bigSet === f.id ? 1 : 0;
    }
    return { bigFrom, leads, shoots: shoots.size, big, sets };
  }
  // The plan before any searching (pick 2): how many searches each side needs, and about how long.
  async function plan(t) {
    const ok = t.frames.filter(f => !f.bad), smart = ok.filter(f => f.ph === 1).length, other = ok.length - smart;
    const rate = (await FC.meta.get('bigTestRate').catch(() => 0)) || BT_RATE;
    const sample = Math.ceil(other / BT_SAMPLE);
    return { photos: ok.length, bad: t.frames.length - ok.length, sets: (t.sort && t.sort.sets) || 0, smart, other, sample, rate, measured: rate !== BT_RATE,
      msSmart: smart * rate, msFull: other * rate, msQuick: sample * rate };
  }
  // A stable random pick of 1 in 5 of the other frames for a Quick check (pick 1).
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function sample(t) {
    if (t.sampled) return;
    const rest = t.frames.filter(f => f.ph === 2 || f.ph === 3);
    if (t.mode === 'quick') {
      // Shuffle by a hash of the test and file name, then take every 5th: exactly 1 in 5, spread at random.
      const order = rest.slice().sort((a, b) => hash(t.id + a.id) - hash(t.id + b.id));
      const take = new Set(order.filter((f, i) => i % BT_SAMPLE === 0).map(f => f.id));
      for (const f of rest) f.ph = take.has(f.id) ? 2 : 3;
    } else for (const f of rest) f.ph = 2;
    t.sampled = 1;
  }
  // Step 2: get each photo ready (a search copy drawn from its pixels) and start the searches:
  // all Smart frames first, then the other frames, at most 50 photos a search.
  async function prepareAndStart(t, handles, onStep, stop = () => false) {
    t.jobs = t.jobs || { 1: [], 2: [] };
    for (const ph of [1, 2]) {
      const todo = t.frames.filter(f => f.ph === ph && !f.job && !f.bad);
      for (let i = 0; i < todo.length; i += BT_JOB) {
        if (stop()) return false;
        const chunk = todo.slice(i, i + BT_JOB), pics = [];
        const got = new Array(chunk.length);
        await btPool(chunk, BT_PREP, async (f, k) => {
          if (stop()) return;
          const h = handles.get(f.id);
          if (!h) { f.missing = 1; return; }
          try { const p = await RS_JOB.prepare(await h.getFile(), { btId: f.id }); if (p.error) f.bad = 1; else { got[k] = p; f.tb = await smallThumb(p.thumb); } }
          catch (e) { f.bad = 1; }
          onStep && onStep();
        });
        if (stop()) return false;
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
  const jobIds = t => [...(t.jobs ? t.jobs[1] || [] : []), ...(t.jobs ? t.jobs[2] || [] : [])];
  async function stopJobs(t) {
    const ids = new Set(jobIds(t));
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
  const byName = (a, b) => String(a.name).localeCompare(String(b.name), undefined, { numeric: true });
  const sim = (a, b) => (a && b && a.length === 16 && b.length === 16 ? Math.round((1 - FC.hamming(a, b) / 64) * 100) : null);
  // Why Smart skipped a frame that found a copy (pick 13).
  function missWhy(f, frames) {
    const lead = f.bigSet && f.bigSet !== f.id ? frames.find(x => x.id === f.bigSet) : null;
    const set = f.bigSet ? frames.filter(x => x.bigSet === f.bigSet && !x.bad) : [];
    const out = { lead: lead ? { name: lead.name, tb: lead.tb || '' } : null, setN: set.length, lines: [], sim: lead ? sim(f.look, lead.look) : null };
    if (f.restWord) out.lines.push(`It is in a folder named "${f.restWord}", and Smart rests frames in folders with that word.`);
    else if (f.soft) out.lines.push('It looked blurry, very dark or washed out in its small preview, so Smart rested it.');
    if (lead) out.lines.push(`It is in a look-alike set of ${set.length} frames. Its lead, ${lead.name}, was searched and found no copies, so the set stayed rested.`);
    else if (!f.restWord && !f.soft) out.lines.push('Smart rested it.');
    out.lines.push('Nothing marked it as likely: it was not edited, rated, captioned, cropped, renamed or in a Selects folder.');
    return out;
  }
  // The numbers: which pages each frame found, and what Smart alone would have caught.
  async function report(t) {
    const jobs = new Map();
    for (const id of jobIds(t)) jobs.set(id, await RS_DB.get('jobs', id).catch(() => null));
    const fr = t.frames.filter(f => !f.bad && !f.missing && f.job);
    const by = new Map(), pages = new Map();
    let t0 = { 1: Infinity, 2: Infinity }, t1 = { 1: 0, 2: 0 }, done = { 1: 0, 2: 0 }, of = { 1: 0, 2: 0 };
    for (const f of fr) {
      const j = jobs.get(f.job), p = j && j.pics[f.ji];
      of[f.ph]++;
      const st = { f, done: !!(p && doneRun(p)), pages: [] };
      if (p && st.done) {
        done[f.ph]++;
        if (p.t0) t0[f.ph] = Math.min(t0[f.ph], p.t0);
        for (const r of Object.values(p.runs || {})) if (r.at) t1[f.ph] = Math.max(t1[f.ph], r.at);
        for (const l of p.links || []) {
          if (!isCopy(l)) continue;
          const pk = FC.pageKey(l.url);
          if (!st.pages.includes(pk)) st.pages.push(pk);
          if (!pages.has(pk)) pages.set(pk, { pk, url: l.url, site: l.site || '', frames: [], same: false });
          const e = pages.get(pk); if (!e.frames.includes(f.id)) e.frames.push(f.id); if (PP_VERDICT.score(l) === 'same') e.same = true;
        }
      }
      by.set(f.id, st);
    }
    const quick = t.mode === 'quick';
    const of3 = t.frames.filter(f => f.ph === 3 && !f.bad).length;
    // Smart searches the lead and likely frames. A set whose Smart frame found a copy is woken:
    // its other frames are searched too (that is what Smart does when a lead finds a copy).
    const hitSets = new Set();
    for (const st of by.values()) if (st.f.ph === 1 && st.pages.length && st.f.bigSet) hitSets.add(st.f.bigSet);
    const how = f => f.ph === 1 ? (f.why && f.why.length ? 'likely' : (f.lead || f.lead2) ? 'lead' : 'small') : f.bigSet && hitSets.has(f.bigSet) ? 'woken' : 'rest';
    const smartF = new Set([...by.values()].filter(st => how(st.f) !== 'rest').map(st => st.f.id));
    for (const e of pages.values()) {
      e.smart = e.frames.some(id => smartF.has(id));
      const hs = e.frames.filter(id => smartF.has(id)).map(id => how(by.get(id).f));
      e.how = ['lead', 'likely', 'small', 'woken'].find(h => hs.includes(h)) || 'rest';
    }
    const all = [...pages.values()], caught = all.filter(e => e.smart), missed = all.filter(e => !e.smart);
    const ms = ph => (t1[ph] && t0[ph] < Infinity ? Math.max(0, t1[ph] - t0[ph]) : 0);
    const n1 = done[1], n2 = done[2], wall = ms(1) + ms(2), perPhoto = (n1 + n2) ? wall / (n1 + n2) : 0;
    // Quick check: frames that were not sampled count for the every-frame side as the sample goes.
    const n3 = quick && of[2] ? Math.round(of3 * n2 / of[2]) : 0;
    const woken3 = quick && of[2] ? Math.round(t.frames.filter(f => f.ph === 3 && !f.bad && f.bigSet && hitSets.has(f.bigSet)).length * n2 / of[2]) : 0;
    const smartN = [...smartF].filter(id => by.get(id).done).length + woken3;
    const sets = new Set(fr.map(f => f.bigSet).filter(Boolean)).size;
    const finished = n1 === of[1] && n2 === of[2];
    // Quick check: the misses the 1-in-5 sample found, scaled to the whole folder, with a range.
    const factor = quick && of[2] ? (of[2] + of3) / of[2] : 1, m = missed.length;
    const est = quick ? { m, factor, mid: Math.round(m * factor), low: m ? Math.max(m, Math.floor(Math.max(0, m - 2 * Math.sqrt(m)) * factor)) : 0, high: m ? Math.ceil((m + 2 * Math.sqrt(m)) * factor) : Math.ceil(3 * factor) } : null;
    if (finished && perPhoto > 0) await FC.meta.set('bigTestRate', Math.round(perPhoto)).catch(() => {});
    const F = id => t.frames.find(f => f.id === id) || {};
    const rows = all.sort((a, b) => (a.smart - b.smart) || a.site.localeCompare(b.site)).map(e => {
      const f = F(e.frames[0]);
      return { ...e, fthumb: f.tb || '', fname: (e.frames[0] || '').split('/').pop(), nf: e.frames.length, miss: e.smart ? null : missWhy(f, t.frames) };
    });
    // A few real look-alike sets for the report (pick 11): the biggest sets with pictures.
    const groups = new Map();
    for (const f of t.frames) if (!f.bad && f.bigSet && f.tb) { if (!groups.has(f.bigSet)) groups.set(f.bigSet, []); groups.get(f.bigSet).push(f); }
    const gallery = [...groups.values()].filter(g => g.length >= 3).sort((a, b) => b.length - a.length).slice(0, 3).map(g => {
      g.sort(byName);
      const rank = f => (f.lead ? 0 : f.lead2 ? 1 : f.why && f.why.length ? 2 : 3);
      const show = g.slice().sort((a, b) => rank(a) - rank(b) || byName(a, b)).slice(0, 6).sort(byName);
      return { n: g.length, frames: show.map(f => ({ tb: f.tb, name: f.name, label: f.lead ? 'Lead' : f.lead2 ? 'Lead' : f.why && f.why.length ? 'Likely: ' + String(f.why[0]).toLowerCase() : 'Rested', lead: !!(f.lead || f.lead2) })) };
    });
    return { frames: t.frames.filter(f => !f.bad && !f.missing).length, bad: t.frames.filter(f => f.bad || f.missing).length, sets, leads: fr.filter(f => f.lead || f.lead2).length, likely: fr.filter(f => f.why && f.why.length).length,
      ph1: of[1], ph2: of[2], of3, quick, n1, n2, n3, all: n1 + n2 + n3, smartN, wokenN: [...by.values()].filter(st => how(st.f) === 'woken').length + woken3, hitSets: hitSets.size,
      ms1: ms(1), ms2: ms(2), perPhoto, pages: all.length, caught: caught.length, missed: m, est, finished, gallery,
      framesWith: [...by.values()].filter(st => st.pages.length).length, fp: new Map([...by.values()].filter(st => st.done).map(st => [st.f.id, st.pages])), rows };
  }
  // The headline sentence (report, Windows notice and the combined report).
  function headline(r) {
    const pct = (a, b) => (b ? Math.round(a / b * 100) : 0);
    if (!r.pages && !(r.est && r.est.high)) return 'No copies were found in this folder, so there was nothing for Smart to miss.';
    if (!r.pages) return `No copies were found in the sample. Estimated for the whole folder: 0 to ${r.est.high} pages missed (from a 1 in ${BT_SAMPLE} sample).`;
    const s = `Smart caught ${r.caught} of ${r.pages} pages` + (r.missed || r.quick ? ` (${pct(r.caught, r.pages)}%)` : '') + ` with ${pct(r.smartN, r.all)}% of the searches.`;
    if (r.quick) return s + ` Estimated for the whole folder: ${r.est.low === r.est.high ? r.est.low : r.est.low + ' to ' + r.est.high} pages missed (from a 1 in ${BT_SAMPLE} sample).`;
    if (!r.missed) return `Smart caught every copy found: ${r.caught} of ${r.pages} pages, with ${pct(r.smartN, r.all)}% of the searches.`;
    return s + ` ${r.missed === 1 ? '1 page was' : r.missed + ' pages were'} only found by searching every frame.`;
  }
  // What if (pick 14): replay a finished Full check with 1, 2 or 3 lead frames per set. No new searching:
  // every frame was searched, so what each frame found is already known.
  function whatIf(t, r, n) {
    const fr = t.frames.filter(f => !f.bad && !f.missing && f.job && r.fp.has(f.id));
    const S = new Set(fr.filter(f => f.ph === 1 && !f.lead && !f.lead2).map(f => f.id));
    const sets = new Map();
    for (const f of fr) if (f.bigSet) { if (!sets.has(f.bigSet)) sets.set(f.bigSet, []); sets.get(f.bigSet).push(f); }
    for (const [lid, g] of sets) {
      const order = g.slice().sort(byName), lead = order.find(f => f.id === lid) || order[order.length >> 1];
      for (const id of FC.pickLeads(order, lead, n)) S.add(id);
    }
    const hit = new Set();
    for (const id of S) { const f = fr.find(x => x.id === id); if (f && f.bigSet && (r.fp.get(id) || []).length) hit.add(f.bigSet); }
    const searched = new Set([...S, ...fr.filter(f => f.bigSet && hit.has(f.bigSet)).map(f => f.id)]);
    const found = new Set(); for (const id of searched) for (const pk of r.fp.get(id) || []) found.add(pk);
    return { n, searches: searched.size, all: fr.length, caught: found.size, pages: r.pages, missed: Math.max(0, r.pages - found.size), ms: searched.size * (r.perPhoto || 0), msAll: fr.length * (r.perPhoto || 0) };
  }
  async function progress(t) {
    let n = 0, of = 0, run = 0;
    for (const id of jobIds(t)) {
      const j = await RS_DB.get('jobs', id).catch(() => null);
      if (!j) continue;
      for (const p of j.pics) { of++; if (doneRun(p)) n++; }
      if (!j.finished) run++;
    }
    return { n, of, run };
  }
  // The pinned search tab calls this when a search of a test ends: true once, when the whole test is done.
  async function finishCheck(id) {
    const t = await get(id);
    if (!t || t.told || t.stopped || !['running', 'done'].includes(t.state)) return null;
    for (const jid of jobIds(t)) { const j = await RS_DB.get('jobs', jid).catch(() => null); if (!j || !(j.finished || j.pics.every(doneRun))) return null; }
    t.told = new Date().toISOString(); t.state = 'done'; t.done = t.done || t.told;
    await put(t);
    await setFirst(id, false);
    return { t, r: await report(t) };
  }
  return { list, get, put, drop, remember, folderOf, setFirst, isFirst, walk, readFrame, sortFrames, plan, sample, prepareAndStart, stopJobs, report, headline, whatIf, progress, finishCheck, isCopy };
})();
