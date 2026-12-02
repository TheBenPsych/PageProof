// Clients › Client folders (#folders). Ben's picks from the folder picker sheet (2026-12-01):
// 1 its own page (Change folder comes here, no 4-step setup), 2 one connection line on top,
// 4 folders on the left and the open folder in the middle, 6 "What gets searched" in plain words,
// 7 open a client to see what's inside (switches, year chips), 8 Your clients on the right with
// the folder check, 9 "Can't find this folder" with Find it, 11 find a client in every folder,
// 12 nothing changes until Save changes (with Undo changes), 13 a drawing of the 3 clicks in the
// Windows folder window.
//
// Google Drive rules kept here: only folder NAMES are listed (never a peek inside every folder,
// which made Drive crawl in 4.0.8), every Drive question has a time limit (FC.subfolders / dirAt),
// and nothing is ever written to Drive.

const FD = { tick: 0 };
const fdS = () => state.fd || (state.fd = { cur: null, client: '', q: '', open: new Set(), pick: null, unpick: null, force: null, star: null, saved: null, guide: false, edPath: false, busy: '', listedAt: 0 });
const fdReg = n => /^registered/i.test(n);
const fdYear = n => FC.YEAR_ONLY.test(n);
const fdEvidence = n => /^\s*(case\s*)?evidence\b/i.test(n);
const fdParent = r => { const i = r.lastIndexOf('/'); return i < 0 ? '' : r.slice(0, i); };
const fdName = r => r.split('/').pop();
const fdUnder = (r, p) => r.startsWith(p + '/');
const fdKids = r => { const k = state.csTree.get(r); return Array.isArray(k) ? k : null; };
const fdInfo = r => state.csInfo.get(r) || {};
const fdSet = a => new Set(a || []);
const fdSame = (a, b) => a.size === b.size && [...a].every(x => b.has(x));

// Names only (no client_info look for every folder), shared with setup's remembered list.
async function fdLoad(rel) {
  if (state.csTree.has(rel)) return;
  state.csTree.set(rel, 'loading');
  const cache = await csCacheGet();
  const had = cache[rel];
  if (had && Array.isArray(had.kids)) {
    state.csTree.set(rel, had.kids.map(name => ({ name, rel: (rel ? rel + '/' : '') + name })));
    for (const [name, info] of Object.entries(had.info || {})) { const r = (rel ? rel + '/' : '') + name; if (!state.csInfo.has(r)) state.csInfo.set(r, info); }
    fdDraw();
  }
  let kids;
  try { kids = await FC.subfolders(rel); } catch (e) {
    if (!had) state.csTree.set(rel, { error: String((e && e.message) || e), gone: !!(e && e.name === 'NotFoundError') });
    fdDraw(); return;
  }
  state.csTree.set(rel, kids);
  const entry = { kids: kids.map(k => k.name), info: {} };
  for (const k of kids) { const old = had && had.info && had.info[k.name]; if (old) entry.info[k.name] = old; }
  cache[rel] = entry; csCacheSave();
  fdS().listedAt = Date.now();
  fdDraw();
}
let fdDrawT = null;
function fdDraw() { if (state.shown !== 'folders' || fdDrawT) return; fdDrawT = setTimeout(() => { fdDrawT = null; if (state.shown === 'folders') render(true); }, 250); }

// What was saved, and the working copy you change on this page.
async function fdStart() {
  const s = fdS();
  if (s.saved) return;
  const clients = await FC.DB.all('clients');
  const saved = { pick: fdSet(await FC.picked()), unpick: fdSet(await FC.unpicked()), force: fdSet(await FC.forced()), star: fdSet(clients.filter(c => c.priority && c.pick).map(c => c.pick)) };
  s.saved = saved;
  s.pick = new Set(saved.pick); s.unpick = new Set(saved.unpick); s.force = new Set(saved.force); s.star = new Set(saved.star);
  // Start in the folder that holds the first ticked client, with the tree opened down to it.
  const first = [...saved.pick].sort()[0];
  if (s.cur === null) s.cur = first ? fdClientOf(first).split('/').slice(0, -1).join('/') : '';
  const parts = s.cur ? s.cur.split('/') : [];
  for (let k = 1; k <= parts.length; k++) s.open.add(parts.slice(0, k).join('/'));
  fdCheckStart();
}
const fdDirty = () => { const s = fdS(); return !!s.saved && !(fdSame(s.pick, s.saved.pick) && fdSame(s.unpick, s.saved.unpick) && fdSame(s.force, s.saved.force) && fdSame(s.star, s.saved.star)); };

// A ticked year folder belongs to the client folder above it (and above Registered images).
function fdClientOf(rel) {
  const ps = rel.split('/');
  if (ps.length > 1 && fdYear(ps[ps.length - 1])) { const up = ps.slice(0, -1); if (up.length > 1 && fdReg(up[up.length - 1])) up.pop(); return up.join('/'); }
  if (ps.length > 1 && fdReg(ps[ps.length - 1])) return ps.slice(0, -1).join('/');
  return rel;
}
// The clients you have ticked: one item per client folder (its ticked years joined together).
function fdClients(pickSet) {
  const m = new Map();
  for (const p of [...pickSet].sort()) {
    const c = fdClientOf(p);
    if (!m.has(c)) m.set(c, { rel: c, picks: [] });
    m.get(c).picks.push(p);
  }
  return [...m.values()];
}
const fdClientName = rel => fdName(rel) || 'Client';
const fdState = rel => {
  const s = fdS();
  if (s.pick.has(rel)) return 'on';
  const above = [...s.pick].find(p => fdUnder(rel, p));
  if (above) return [...s.unpick].some(u => rel === u || fdUnder(rel, u)) ? 'left' : 'in';
  if ([...s.pick].some(p => fdUnder(p, rel))) return 'mix';
  return 'off';
};
// Plain words for what will be searched in this folder.
function fdWhat(rel) {
  const s = fdS(), st = fdState(rel), info = fdInfo(rel);
  if (info.ignore && st !== 'on') return st === 'in' && s.force.has(rel) ? 'Searched anyway (you switched it on)' : 'Skipped: it has client_info_ignore.txt';
  if (st === 'left') return 'Left out (you switched it off)';
  if (st === 'in') { const c = [...s.pick].find(p => fdUnder(rel, p)); return 'Searched as part of ' + fdClientName(fdClientOf(c)); }
  if (st === 'mix') {
    const inside = [...s.pick].filter(p => fdUnder(p, rel));
    const cl = fdClients(new Set(inside));
    if (cl.length === 1 && cl[0].rel === rel) { const ys = inside.map(fdName); return 'Only ' + (ys.length > 1 ? ys.slice(0, -1).join(', ') + ' and ' + ys[ys.length - 1] : ys[0]); }
    return plural(cl.length, 'client', 'clients') + ' ticked inside';
  }
  if (st === 'off') return FC.SET_ASIDE.test(fdName(rel)) ? 'Not ticked. Its name says not to use it.' : 'Not ticked';
  // Ticked
  const ck = fdCheckFor(rel), kids = fdKids(rel), reg = kids && kids.find(k => fdReg(k.name));
  const out = [...s.unpick].filter(u => fdUnder(u, rel)).length;
  let w = reg || (ck && !ck.noReg && ck.years && ck.years.length) ? 'Registered images' : kids ? 'Everything in the folder' : 'The client\'s photos';
  if (fdYear(fdName(rel)) || fdReg(fdName(rel))) w = 'This folder';
  if (ck && ck.years && ck.years.length) w += ' ' + Math.min(...ck.years) + (ck.years.length > 1 ? '–' + Math.max(...ck.years) : '');
  if (out) w += ' · ' + plural(out, 'folder', 'folders') + ' left out';
  if (!s.saved.pick.has(rel)) w += ' · just ticked';
  return w;
}

// ---------------------------------------------------------------- the folder check (from setup)
// Each saved client folder is looked at quickly (names, newest 3 years, 15 s at most a client),
// remembered for a day, and shown on its line in Your clients.
const FD_CK = 'fcFolderChecks';
function fdCheckFor(rel) { const c = (FD.checks || {})[rel]; return c && c.r; }
async function fdCheckStart(force) {
  if (FD.checking) return;
  FD.checking = true;
  try {
    if (!FD.checks) FD.checks = ((await ppApi.storage.local.get(FD_CK))[FD_CK]) || {};
    let list = [];
    try { list = await FC.clientFolders(); } catch (e) { list = []; }
    FD.missing = new Set(((await FC.missingPicks()) || []).map(m => m.rel));
    const todo = list.filter(cf => !cf.extra && (force || !FD.checks[cf.folder] || Date.now() - FD.checks[cf.folder].at > 864e5));
    let i = 0;
    const worker = async () => { while (i < todo.length) { const cf = todo[i++]; const r = await csCheckOne(cf); r.noReg = !!cf.noReg; FD.checks[cf.folder] = { at: Date.now(), r }; fdDraw(); } };
    await Promise.all(Array.from({ length: Math.min(3, todo.length) }, worker));
    await ppApi.storage.local.set({ [FD_CK]: FD.checks }).catch(() => {});
  } finally { FD.checking = false; fdDraw(); }
}

// ---------------------------------------------------------------- find a client in every folder
// Lists folder names a few levels down (not inside ticked clients, years or set-aside folders),
// three at a time, at most 150 folders, so a big Drive is never crawled.
async function fdSearchLoad() {
  if (FD.searching) return;
  FD.searching = true;
  const queue = [['', 0]], seen = new Set();
  let listed = 0;
  const s = fdS();
  try {
    while (queue.length && listed < 150 && s.q) {
      const batch = queue.splice(0, 3);
      await Promise.all(batch.map(async ([rel, d]) => {
        if (seen.has(rel)) return; seen.add(rel);
        if (!fdKids(rel)) { await fdLoad(rel); listed++; }
        const kids = fdKids(rel) || [];
        if (d >= 3) return;
        for (const k of kids) if (!s.pick.has(k.rel) && !fdYear(k.name) && !fdReg(k.name) && !FC.SET_ASIDE.test(k.name) && !/^q[1-4]\b/i.test(k.name)) queue.push([k.rel, d + 1]);
      }));
    }
  } finally { FD.searching = false; fdDraw(); }
}
function fdFind(q) {
  const t = q.trim().toLowerCase(), out = [];
  if (!t) return out;
  for (const [rel, kids] of state.csTree) {
    if (!Array.isArray(kids)) continue;
    for (const k of kids) { const id = (fdInfo(k.rel).id || '').toLowerCase(); if (k.name.toLowerCase().includes(t) || (id && id.includes(t))) out.push(k); }
  }
  return out.sort((a, b) => a.rel.localeCompare(b.rel)).slice(0, 200);
}
const fdMark = (name, q) => { const i = q ? name.toLowerCase().indexOf(q.trim().toLowerCase()) : -1; return i < 0 ? esc(name) : esc(name.slice(0, i)) + '<span class="fdmark">' + esc(name.slice(i, i + q.trim().length)) + '</span>' + esc(name.slice(i + q.trim().length)); };

// ---------------------------------------------------------------- drawing
const fdStarSvg = on => on ? CLI.starf : CLI.star;
async function fdStrip(d, st, root) {
  const s = fdS();
  const path = esc(d.label || (root ? root.name : ''));
  const edit = s.edPath ? `<span style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><input id="fdLabel" value="${esc(d.label || '')}" placeholder="H:\\Shared drives" aria-label="Where the top folder is, as File Explorer shows it"><button class="fdbtn sm pri" data-act="fdpathsave">Save</button><span>Your browser can't see the full path, so it's typed once. It goes in the evidence report next to the photo.</span></span>` : '';
  const change = `<button class="fdbtn" data-act="fdguide">${CLI.folder} ${root ? 'Change top folder' : 'Choose the top folder'}</button>`;
  if (!root || st === 'none') return `<div class="fdstrip warn" id="fdStrip">${kSq(KC.amber, CLI.folder, 40)}<span class="t"><b>No top folder chosen</b><span>Choose the folder that holds your clients' folders, for example H: › Shared drives.</span></span><button class="fdbtn pri" data-act="fdguide">${CLI.folder} Choose the top folder</button></div>`;
  if (st === 'prompt') return `<div class="fdstrip warn" id="fdStrip">${kSq(KC.amber, CLI.folder, 40)}<span class="t"><b>Google Drive needs one click</b><span>The browser asks again for its OK to read ${esc(root.name)}. Press Allow, then pick <b>Allow on every visit</b> in the box at the top of the window, so it doesn't ask again.</span></span><button class="fdbtn pri" data-act="fdallow">Allow</button>${change}</div>`;
  if (st === 'offline') return `<div class="fdstrip bad" id="fdStrip">${kSq(KC.red, CLI.folder, 40)}<span class="t"><b>Google Drive is not answering</b><span>Is Google Drive for desktop running? The remembered folder list is shown below.</span></span><button class="fdbtn pri" data-act="fdretry">Try again</button>${change}</div>`;
  const kept = (await ppApi.storage.local.get('fcAllowKept')).fcAllowKept;
  const when = s.listedAt ? 'the folder list was read ' + clAgo(new Date(s.listedAt).toISOString()) : 'showing the remembered folder list';
  return `<div class="fdstrip" id="fdStrip">${kSq(KC.green, CLI.folder, 40)}<span class="t"><b>Connected to ${path}</b><span>Google Drive for desktop${kept ? ' · the browser remembers its OK' : ''} · ${when} · <button class="fdbtn ghost sm" style="height:auto;padding:0;color:var(--link)" data-act="fdpath">${s.edPath ? 'Close' : 'Change how the path is written'}</button></span>${edit}</span>${change}</div>`;
}
function fdTree(root) {
  const s = fdS(), rows = [];
  const count = rel => fdClients(new Set([...s.pick].filter(p => p === rel || fdUnder(p, rel)))).length;
  const walk = (rel, d) => {
    const kids = state.csTree.get(rel);
    if (kids === 'loading' || kids === undefined) { rows.push(`<div class="msg" style="--d:${d}">Opening…</div>`); return; }
    if (kids.error) { rows.push(`<div class="msg" style="--d:${d};color:var(--bad)">Could not be opened. <button class="fdbtn ghost sm" data-act="fdreload" data-v="${esc(rel)}">Try again</button></div>`); return; }
    for (const k of kids) {
      const isClient = s.pick.has(k.rel) || [...s.pick].some(p => fdUnder(p, k.rel) && fdClientOf(p) === k.rel);
      const op = s.open.has(k.rel) && !isClient, n = count(k.rel), sel = (s.client || s.cur) === k.rel;
      rows.push(`<div class="n${sel ? ' sel' : ''}" style="--d:${d}"><button class="chev${isClient ? ' none' : ''}" data-act="fdtree" data-v="${esc(k.rel)}" aria-label="${op ? 'Close' : 'Open'} ${esc(k.name)}" aria-expanded="${op}">${op ? '▾' : '▸'}</button><button class="go" data-act="fdgo" data-v="${esc(k.rel)}" title="${esc(k.name)}">${CLI.folder}<span class="nm">${esc(k.name)}</span>${n ? `<span class="cnt" title="${plural(n, 'client', 'clients')} ticked inside">${n}</span>` : ''}${FC.SET_ASIDE.test(k.name) ? '<span class="fdskip">Skipped</span>' : ''}</button></div>`);
      if (op) walk(k.rel, d + 1);
    }
  };
  walk('', 0);
  return `<section class="fdpane" id="fdTree"><h3>${CLI.folder} Folders<span class="sp"></span><span class="fdn">${esc(root ? root.name : '')}</span></h3><div class="fdtree">${rows.join('')}</div></section>`;
}
function fdCrumb(rel, extra = '') {
  const parts = rel ? rel.split('/') : [], root = FD.rootName || 'Top folder';
  const bits = [`<button data-act="fdgo" data-v="">${esc(root)}</button>`].concat(parts.map((p, i) => i === parts.length - 1 ? `<b>${esc(p)}</b>` : `<button data-act="fdgo" data-v="${esc(parts.slice(0, i + 1).join('/'))}">${esc(p)}</button>`));
  if (!parts.length) bits[0] = `<b>${esc(root)}</b>`;
  return `<div class="fdcrumb">${bits.join(' › ')}<span class="sp"></span>${extra}</div>`;
}
function fdRow(k, q) {
  const s = fdS(), st = fdState(k.rel), info = fdInfo(k.rel), on = st === 'on', set = FC.SET_ASIDE.test(k.name);
  const checked = st === 'on' || st === 'in';
  const what = fdWhat(k.rel);
  return `<div class="r${on ? ' on' : ''}${st === 'left' || (info.ignore && !on) ? ' dim' : ''}" data-rel="${esc(k.rel)}">
    <input type="checkbox" data-act="fdpk" data-v="${esc(k.rel)}" ${checked ? 'checked' : ''} aria-label="Tick ${esc(k.name)}"${st === 'mix' ? ' data-mix="1"' : ''}>
    <button class="nm" data-act="fdgo" data-v="${esc(k.rel)}" title="Open ${esc(k.name)}">${clAv(k.name, 28)}<b>${fdMark(k.name, q)}</b>${info.id ? `<span class="fdid" title="client_info.txt names this client">ID: ${esc(info.id)}</span>` : ''}${set ? '<span class="fdskip">Set aside</span>' : ''}</button>
    <span class="what${st === 'off' ? ' faint' : ''}" title="${esc(what)}">${esc(what)}</span>
    ${on ? `<button class="fdstar${s.star.has(k.rel) ? ' on' : ''}" data-act="fdstar" data-v="${esc(k.rel)}" aria-pressed="${s.star.has(k.rel)}" title="Priority client: searched right after High priority photos" aria-label="Priority client">${fdStarSvg(s.star.has(k.rel))}</button>` : '<span></span>'}
    <button class="open" data-act="fdgo" data-v="${esc(k.rel)}" aria-label="Open ${esc(k.name)}">›</button></div>`;
}
function fdTable() {
  const s = fdS(), rel = s.cur || '', kids = state.csTree.get(rel);
  let body;
  if (kids === undefined || kids === 'loading') body = '<div class="empty">Opening… The first time, Google Drive can take a minute to list a big shared drive. PageProof remembers the list after that.</div>';
  else if (kids.error) body = `<div class="empty" style="color:var(--bad)">This folder could not be opened. Is Google Drive running? <button class="fdbtn sm" data-act="fdreload" data-v="${esc(rel)}">Try again</button></div>`;
  else if (!kids.length) body = '<div class="empty">No folders inside.</div>';
  else body = kids.map(k => fdRow(k)).join('');
  const n = Array.isArray(kids) ? kids.filter(k => fdState(k.rel) === 'on').length : 0;
  return `<section class="fdpane" id="fdMain">${fdCrumb(rel, Array.isArray(kids) ? `<span>${plural(kids.length, 'folder')} · ${n} ticked</span>` : '')}
    <div class="fdtbl"><div class="h"><span></span><span>Name</span><span>What gets searched</span><span>Priority</span><span></span></div>${body}</div></section>`;
}
function fdResults() {
  const s = fdS(), hits = fdFind(s.q), by = new Map();
  for (const h of hits) { const p = fdParent(h.rel); if (!by.has(p)) by.set(p, []); by.get(p).push(h); }
  const groups = [...by].map(([p, list]) => `<div class="grp">${esc(p ? p.split('/').join(' › ') : FD.rootName || 'Top folder')}</div>${list.map(k => fdRow(k, s.q)).join('')}`).join('');
  return `<section class="fdpane" id="fdMain"><div class="fdcrumb">Folders named <b>“${esc(s.q.trim())}”</b><span class="sp"></span><span>${plural(hits.length, 'found', 'found')}${FD.searching ? ' · still looking…' : ''} · names only, nothing opened</span><button class="fdbtn ghost sm" data-act="fdclearq">Clear</button></div>
    <div class="fdtbl">${groups || `<div class="empty">${FD.searching ? 'Looking…' : 'No folder with that name or client ID. Try part of the name.'}</div>`}</div></section>`;
}
function fdInside() {
  const s = fdS(), rel = s.client, name = fdName(rel), info = fdInfo(rel), kids = state.csTree.get(rel);
  const picked = s.pick.has(rel), years = [...s.pick].filter(p => fdClientOf(p) === rel && p !== rel);
  const reg = Array.isArray(kids) ? kids.find(k => fdReg(k.name)) : null;
  const regKids = reg ? state.csTree.get(reg.rel) : null;
  const sw = (on, act, v, label, dis) => `<button class="fdsw${on ? ' on' : ''}" data-act="${act}" data-v="${esc(v)}" role="switch" aria-checked="${on}"${dis ? ' disabled' : ''}><i></i>${label}</button>`;
  const yearChips = (list, mode) => list.length ? `<div class="fdyears">${list.map(k => { const on = mode === 'unpick' ? !s.unpick.has(k.rel) : s.pick.has(k.rel); return `<button class="${on ? '' : 'off'}" data-act="${mode === 'unpick' ? 'fdyear' : 'fdpk'}" data-v="${esc(k.rel)}" aria-pressed="${on}" title="${on ? 'Searched. Click to leave this year out.' : 'Left out. Click to search it.'}">${esc(k.name)}</button>`; }).join('')}<span class="hint">${mode === 'unpick' ? 'Click a year to leave it out.' : 'Only the years you click are searched.'}</span></div>` : '';
  let sum = 'Opening…', rows = '';
  const loading = '<div class="fdsub"><div class="r"><span></span><span class="why">Opening…</span><span></span><span></span></div></div>';
  if (!Array.isArray(kids)) rows = kids && kids.error ? `<div class="empty" style="padding:16px;color:var(--bad)">This folder could not be opened. <button class="fdbtn sm" data-act="fdreload" data-v="${esc(rel)}">Try again</button></div>` : loading;
  if (picked) {
    if (reg) {
      const yrs = Array.isArray(regKids) ? regKids.filter(k => fdYear(k.name) || /\d{4}/.test(k.name)) : [];
      const outN = yrs.filter(k => s.unpick.has(k.rel)).length;
      sum = `<b>PageProof searches:</b> ${esc(reg.name)}${yrs.length ? ' › ' + (yrs.length - outN) + ' of ' + yrs.length + ' years' : ''}. Nothing else in this folder, because it has a ${esc(reg.name)} folder.`;
      rows = `<div class="fdsub"><div class="r">${CLI.folder}<b>${esc(reg.name)}</b><span class="why">The client's photos. Everything inside is searched${outN ? ', except the years you left out' : ''}.</span>${sw(true, '', '', 'Searched', 1)}</div></div>${Array.isArray(regKids) ? yearChips(yrs, 'unpick') : loading}
        <div class="fdsub">${kids.filter(k => k !== reg).map(k => `<div class="r off">${CLI.folder}<span>${esc(k.name)}</span><span class="why">Not searched: only ${esc(reg.name)} is searched when a client has one.</span><span></span></div>`).join('')}</div>`;
    } else if (Array.isArray(kids)) {
      const outs = kids.filter(k => s.unpick.has(k.rel)).length;
      sum = `<b>PageProof searches:</b> everything in this folder${outs ? ', except ' + plural(outs, 'folder', 'folders') + ' you switched off' : ''}. It has no Registered images folder${kids.some(k => fdEvidence(k.name)) ? ', so its Case Evidence folder is left out by itself' : ''}.`;
      rows = `<div class="fdsub">${kids.map(k => {
        const i = fdInfo(k.rel), auto = i.ignore ? 'it has client_info_ignore.txt' : FC.SET_ASIDE.test(k.name) ? 'its name says not to use it' : fdEvidence(k.name) ? 'evidence, not client photos' : '';
        const on = auto ? s.force.has(k.rel) : !s.unpick.has(k.rel);
        return `<div class="r${on ? '' : ' off'}">${CLI.folder}<span>${esc(k.name)}</span><span class="why">${auto ? `<span class="fdskip">Skipped</span> ${esc(auto)}.` : fdYear(k.name) ? 'A year of photos.' : 'Searched with the rest of the client.'}</span>${auto ? sw(on, 'fdforce', k.rel, on ? 'Searched anyway' : 'Search anyway') : sw(on, 'fdyear', k.rel, on ? 'Searched' : 'Left out')}</div>`; }).join('') || '<div class="r"><span></span><span class="why">No folders inside: the photos in it are searched.</span><span></span><span></span></div>'}</div>`;
    }
  } else if (years.length || (Array.isArray(kids) && kids.some(k => fdYear(k.name)))) {
    const yrs = Array.isArray(kids) ? kids.filter(k => fdYear(k.name)) : [];
    sum = years.length ? `<b>PageProof searches:</b> only the years you clicked (${esc(years.map(fdName).join(', '))}). Tick the whole client to search every year.` : 'Not ticked. Click years to search only those, or tick the whole client.';
    rows = yearChips(yrs, 'pick');
  } else sum = 'Not ticked. Tick it to search this client\'s photos.';
  const ck = fdCheckFor(rel);
  return `<section class="fdpane" id="fdMain">${fdCrumb(rel, `<button class="fdbtn ghost sm" data-act="fdgo" data-v="${esc(fdParent(rel))}">← Back</button>`)}
    <div class="fdinside"><div class="top">${clAv(name, 44)}<span class="t"><b>${esc(name)}</b><span>${info.id ? 'Client ID ' + esc(info.id) + ' (from client_info.txt)' : 'No client_info.txt, so the client is called by the folder\'s name'}${ck ? ' · ' + esc(csCheckSay(ck)[1]) : ''}</span></span>
      ${picked ? `<button class="fdstar${s.star.has(rel) ? ' on' : ''}" data-act="fdstar" data-v="${esc(rel)}" aria-pressed="${s.star.has(rel)}" title="Priority client" aria-label="Priority client">${fdStarSvg(s.star.has(rel))}</button><button class="fdbtn" data-act="fdpk" data-v="${esc(rel)}">${CLI.x} Untick</button>` : `<button class="fdbtn pri" data-act="fdpk" data-v="${esc(rel)}">${CLI.check} Tick ${years.length ? 'every year' : 'this client'}</button>`}</div>
    <div class="sum">${sum}</div></div>${rows}</section>`;
}
async function fdBasket() {
  const s = fdS(), items = [];
  const now = fdClients(s.pick), was = fdClients(s.saved.pick);
  const nowRels = new Set(now.map(c => c.rel));
  const missing = FD.missing || new Set();
  const goneOf = c => c.picks.some(p => missing.has(p) || ((k => k && !k.some(x => x.rel === p))(fdKids(fdParent(p)))));
  const sub = c => { const g = fdName(fdParent(c.rel)), id = fdInfo(c.rel).id; const ys = c.picks.filter(p => p !== c.rel).map(fdName); const out = [...s.unpick].filter(u => fdUnder(u, c.rel)).length; return [g, id ? 'ID ' + id : '', ys.length ? (ys.length > 1 ? ys.slice(0, -1).join(', ') + ' and ' + ys[ys.length - 1] : ys[0]) + ' only' : '', out ? plural(out, 'folder', 'folders') + ' left out' : ''].filter(Boolean).join(' · '); };
  const it = (c, cls, ck, acts = true) => `<div class="it ${cls}">${clAv(fdName(c.rel), 32)}<button class="nm" data-act="fdgo" data-v="${esc(c.rel)}" title="Open ${esc(fdName(c.rel))}"><b>${esc(fdName(c.rel))}</b><small>${esc(sub(c))}</small></button>${acts ? `<span class="acts"><button class="fdstar${s.star.has(c.picks[0]) ? ' on' : ''}" data-act="fdstar" data-v="${esc(c.picks[0])}" aria-pressed="${s.star.has(c.picks[0])}" title="Priority client" aria-label="Priority client">${fdStarSvg(s.star.has(c.picks[0]))}</button><button class="x" data-act="fdunclient" data-v="${esc(c.rel)}" title="Untick" aria-label="Untick ${esc(fdName(c.rel))}">${CLI.x}</button></span>` : '<span></span>'}<span class="ck">${ck}</span></div>`;
  for (const c of now.filter(goneOf)) items.push(it(c, 'gone', `<span class="fdbad">✕ Can't find this folder.</span> Renamed or moved? <button class="fdbtn sm" data-act="fdfindit" data-v="${esc(c.rel)}">Find it</button><button class="fdbtn ghost sm" data-act="fdunclient" data-v="${esc(c.rel)}">Untick</button>`));
  for (const c of now.filter(c => !goneOf(c))) {
    const isNew = !c.picks.some(p => s.saved.pick.has(p)), r = fdCheckFor(c.rel);
    let ck;
    if (isNew) ck = '<span class="fdok">+ Just ticked.</span> Checked after you save.';
    else if (r) { const [lvl, t, dsc] = csCheckSay(r); ck = `<span class="fd${lvl === 'ok' ? 'ok' : lvl === 'warn' ? 'warn' : 'bad'}">${lvl === 'ok' ? '✓' : lvl === 'warn' ? '!' : '✕'} ${esc(t)}</span> <span title="${esc(dsc.replace(/<[^>]+>/g, ''))}">${lvl === 'ok' ? esc(dsc) : esc(dsc.replace(/<[^>]+>/g, '').split('. ')[0])}</span>`; }
    else ck = FD.checking ? '<span class="kfaint">Checking the folder…</span>' : '';
    items.push(it(c, isNew ? 'add' : '', ck));
  }
  for (const c of was.filter(c => !nowRels.has(c.rel))) items.push(it(c, 'rem', `<span class="fdbad">− Stops being searched when you save.</span> Copies found so far are kept. <button class="fdbtn ghost sm" data-act="fdundoone" data-v="${esc(c.rel)}">Keep it</button>`, false));
  const extras = await FC.extraHandles();
  for (const x of extras) items.push(`<div class="it">${clAv(x.client, 32)}<span class="nm"><b>${esc(x.client)}</b><small>Own folder: ${esc(x.h.name)} (outside the top folder)</small></span><span></span><span class="ck"></span></div>`);
  const stars = now.filter(c => s.star.has(c.picks[0])).length;
  return `<section class="fdpane" id="fdBasket"><h3>${CLI.people} Your clients<span class="sp"></span><span class="fdn">${plural(now.length + extras.length, 'client')} · ${stars} priority</span></h3>
    <div class="fdbasket">${items.join('') || '<div class="foot">Nothing ticked yet. Open a folder in the middle and tick each client\'s own folder.</div>'}
    <div class="foot"><button class="fdbtn sm" data-act="fdcheck"${FD.checking ? ' disabled' : ''}>${CLI.refresh} ${FD.checking ? 'Checking…' : 'Check the folders again'}</button><span>A ! or ✕ never stops the search. It only says what to fix.</span></div></div></section>`;
}
function fdSaveBar() {
  if (!fdDirty()) return '';
  const s = fdS(), now = new Set(fdClients(s.pick).map(c => c.rel)), was = new Set(fdClients(s.saved.pick).map(c => c.rel));
  const add = [...now].filter(r => !was.has(r)).length, rem = [...was].filter(r => !now.has(r)).length;
  const changedYears = fdClients(s.pick).filter(c => was.has(c.rel) && !fdSame(new Set(c.picks), new Set([...s.saved.pick].filter(p => fdClientOf(p) === c.rel)))).length;
  const outD = [...s.unpick].filter(u => !s.saved.unpick.has(u)).length + [...s.saved.unpick].filter(u => !s.unpick.has(u)).length + [...s.force].filter(u => !s.saved.force.has(u)).length + [...s.saved.force].filter(u => !s.force.has(u)).length;
  const starD = [...s.star].filter(u => !s.saved.star.has(u)).length + [...s.saved.star].filter(u => !s.star.has(u)).length;
  const chips = [add ? `<span class="a">+ ${plural(add, 'client')}</span>` : '', rem ? `<span class="m">− ${plural(rem, 'client')}</span>` : '', changedYears ? `<span class="l">${plural(changedYears, 'client')}: years changed</span>` : '', outD ? `<span class="l">${plural(outD, 'folder')} switched</span>` : '', starD ? `<span class="l">${plural(starD, 'priority change', 'priority changes')}</span>` : ''].join('');
  return `<div class="fdsave" id="fdSave" role="region" aria-label="Changes not saved yet"><b>Not saved yet</b><span class="chg">${chips}</span><button class="fdbtn" data-act="fdundo">Undo changes</button><button class="fdbtn pri" data-act="fdsave"${fdS().busy ? ' disabled' : ''}>${CLI.check} ${fdS().busy ? esc(fdS().busy) : 'Save changes'}</button></div>`;
}
function fdGuide(d) {
  const lab = String(d.label || 'H:\\Shared drives'), letter = (/^([A-Z]):/i.exec(lab) || [0, 'H'])[1].toUpperCase(), top = lab.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || 'Shared drives';
  const other = letter === 'G' ? 'H:' : 'G:';
  const isDrive = /shared drives|my drive/i.test(top);
  return `<div class="fdmodal" id="fdGuide" role="dialog" aria-modal="true" aria-labelledby="fdGuideT"><div class="box"><h2 id="fdGuideT">Choose the top folder</h2><p class="muted" style="margin:0">A Windows folder window opens next. Do these 3 clicks in it. Picking the same top folder again keeps your ticked clients.</p>
    <div class="fdwin" aria-hidden="true"><div class="tb"><span>Select a folder to let PageProof view files</span></div><div class="tb" style="background:#fff"><span>←</span><span>→</span><span>↑</span><div class="addr">This PC › Google Drive (${letter}:)${isDrive ? '' : ' › Shared drives'}</div></div>
      <div class="bd"><div class="lp"><div>Quick access</div><div>Desktop</div><div>Documents</div><div>This PC</div><div class="hl"><span class="fdnum">1</span>Google Drive (${letter}:)</div><div>Network</div></div>
      <div class="rp"><div class="hl" style="width:260px"><span class="fdnum">2</span>${esc(top)}</div>${/shared drives/i.test(top) ? '<div>My Drive</div>' : '<div>Other folders</div>'}<div>Other computers</div></div></div>
      <div class="ft"><span style="margin-right:auto;border:0;background:none">Folder: ${esc(top)}</span><span class="go"><span class="fdnum" style="margin-right:8px">3</span>Select Folder</span><span>Cancel</span></div></div>
    <div class="fdsteps"><div><span class="fdnum">1</span><span>Click <b>Google Drive (${letter}:)</b> on the left (${other} on some computers).</span></div><div><span class="fdnum">2</span><span>Click <b>${esc(top)}</b> once. Don't open it.</span></div><div><span class="fdnum">3</span><span>Click <b>Select Folder</b>, then <b>View files</b> in the box that follows.</span></div></div>
    <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap"><button class="fdbtn" data-act="fdguideclose">Cancel</button><button class="fdbtn pri" data-act="fdpickroot">Open the folder window</button></div></div></div>`;
}

V.folders = async () => {
  const s = fdS();
  const d = await FC.drive(), root = await FC.rootHandle(), st = root ? await FC.driveState(false) : 'none';
  FD.rootName = root ? root.name : '';
  await fdStart();
  if (root && st !== 'prompt' && st !== 'none') {
    // Tell the automatic photo checks to wait while this page is open (they keep Google Drive busy).
    ppApi.storage.local.set({ fcSetupAt: Date.now() }).catch(() => {});
    fdLoad('');
    for (const r of s.open) fdLoad(r);
    if (s.cur) fdLoad(s.cur);
    if (s.client) { fdLoad(s.client); csInfoOne(s.client); const k = fdKids(s.client); if (k) { for (const x of k) { if (fdReg(x.name)) fdLoad(x.rel); } if (!s.pick.has(s.client) || !k.some(x => fdReg(x.name))) k.slice(0, 30).forEach(x => csInfoOne(x.rel)); } }
    for (const p of s.pick) { fdLoad(fdParent(p)); csInfoOne(fdClientOf(p)); }
  }
  const main = s.q.trim() ? fdResults() : s.client ? fdInside() : fdTable();
  const cmd = `<div class="fdcmd"><label class="fdfind">${KI.search}<input type="search" id="fdQ" placeholder="Find a client in every folder (name or client ID)" aria-label="Find a client" value="${esc(s.q)}"></label>
    <span style="flex:1"></span><button class="fdbtn ghost" data-act="fdreload" data-v="${esc(s.client || s.cur || '')}">${CLI.refresh} Read the list again</button><button class="fdbtn ghost" data-act="fdhow" aria-expanded="${!!s.how}">${CLI.doc} How should the folders look?</button><a class="fdbtn ghost" href="#clients">← Clients and photos</a></div>
    ${s.how ? `<section class="fdpane" style="padding:16px;display:flex;flex-direction:column;gap:10px">${ppFolderGuide()}</section>` : ''}`;
  const ok = root && st !== 'none';
  return head('Clients', 'Client folders', '') + `<div class="fdp">${await fdStrip(d, st, root)}${ok ? cmd + `<div class="fdgrid">${fdTree(root)}${main}${await fdBasket()}</div>` : ''}</div>${fdSaveBar()}${s.guide ? fdGuide(d) : ''}`;
};
V.folders.guard = async () => ((await FC.drive()).done ? null : 'connect');
V.folders.noAutoRedraw = true;
V.folders.after = () => {
  document.querySelectorAll('.fdtbl input[data-mix]').forEach(i => { i.indeterminate = true; });
  const i = document.getElementById('fdQ');
  if (i) i.oninput = () => {
    clearTimeout(i._t);
    i._t = setTimeout(() => { fdS().q = i.value; if (i.value.trim()) fdSearchLoad(); render(true).then(() => { const j = document.getElementById('fdQ'); if (j) { j.focus(); j.setSelectionRange(j.value.length, j.value.length); } }); }, 250);
  };
  const l = document.getElementById('fdLabel');
  if (l) l.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); ACTS.fdpathsave(); } };
};
// Leaving with changes not saved: the browser asks first.
window.addEventListener('beforeunload', e => { if (state.fd && fdDirty()) { e.preventDefault(); e.returnValue = ''; } });

Object.assign(ACTS, {
  fdgo: v => {
    const s = fdS();
    v = v || '';
    s.q = '';
    const c = v ? fdClientOf(v) : '';
    const isClient = v && (s.pick.has(v) || [...s.pick].some(p => fdClientOf(p) === c) || [...s.saved.pick].some(p => fdClientOf(p) === c));
    if (isClient) { s.client = c; s.cur = fdParent(c); }
    else { s.client = ''; s.cur = v; s.open.add(v); }
    const parts = s.cur ? s.cur.split('/') : [];
    for (let k = 1; k <= parts.length; k++) s.open.add(parts.slice(0, k).join('/'));
    fdLoad(v); render(true);
  },
  fdtree: v => { const s = fdS(); if (s.open.has(v)) s.open.delete(v); else { s.open.add(v); fdLoad(v); } render(true); },
  fdpk: v => {
    const s = fdS();
    const above = [...s.pick].find(p => fdUnder(v, p));
    if (above && !s.pick.has(v)) {
      // Inside a ticked client: untick = leave it out, tick again = search it again.
      if (s.unpick.has(v)) s.unpick.delete(v); else { s.unpick.add(v); for (const o of [...s.unpick]) if (fdUnder(o, v)) s.unpick.delete(o); }
    } else if (s.pick.has(v)) {
      s.pick.delete(v); s.star.delete(v);
      for (const o of [...s.unpick]) if (fdUnder(o, v)) s.unpick.delete(o);
      for (const o of [...s.force]) if (fdUnder(o, v)) s.force.delete(o);
    } else {
      // Ticking a folder takes in every folder inside it.
      const kept = [...s.pick].filter(p => fdUnder(p, v));
      const star = kept.some(p => s.star.has(p));
      for (const p of kept) { s.pick.delete(p); s.star.delete(p); }
      s.pick.add(v); if (star) s.star.add(v);
      csInfoOne(v); fdLoad(v);
    }
    render(true);
  },
  fdunclient: v => {
    const s = fdS();
    for (const p of [...s.pick]) if (fdClientOf(p) === v) { s.pick.delete(p); s.star.delete(p); }
    for (const o of [...s.unpick]) if (fdUnder(o, v)) s.unpick.delete(o);
    for (const o of [...s.force]) if (fdUnder(o, v)) s.force.delete(o);
    render(true);
  },
  fdundoone: v => {
    const s = fdS();
    for (const p of s.saved.pick) if (fdClientOf(p) === v) { s.pick.add(p); if (s.saved.star.has(p)) s.star.add(p); }
    for (const o of s.saved.unpick) if (fdUnder(o, v)) s.unpick.add(o);
    for (const o of s.saved.force) if (fdUnder(o, v)) s.force.add(o);
    render(true);
  },
  fdyear: v => { const s = fdS(); if (s.unpick.has(v)) s.unpick.delete(v); else s.unpick.add(v); render(true); },
  fdforce: v => { const s = fdS(); if (s.force.has(v)) s.force.delete(v); else s.force.add(v); render(true); },
  fdstar: v => { const s = fdS(); if (s.star.has(v)) s.star.delete(v); else s.star.add(v); render(true); },
  fdundo: () => { const s = fdS(); s.pick = new Set(s.saved.pick); s.unpick = new Set(s.saved.unpick); s.force = new Set(s.saved.force); s.star = new Set(s.saved.star); toast('Changes undone. Nothing was saved.'); render(true); },
  fdfindit: v => {
    const s = fdS(), name = fdName(v), id = fdInfo(v).id;
    // Look for the start of its name (a renamed "Robert Miller -Ben" is often "Robert Miller - Ben").
    s.q = id || name.replace(/\s*[-–]\s*\w+\s*$/, '').trim() || name;
    s.client = '';
    fdSearchLoad(); render(true);
  },
  fdclearq: () => { fdS().q = ''; render(true); },
  fdhow: () => { const s = fdS(); s.how = !s.how; render(true); },
  fdcheck: () => { fdCheckStart(true); render(true); },
  fdreload: v => {
    v = v || '';
    state.csTree.delete(v);
    if (v) { const k = fdKids(v); (k || []).forEach(x => { state.csTree.delete(x.rel); }); }
    fdLoad(v); render(true);
  },
  fdretry: async () => { await FC.driveState(true).catch(() => {}); render(true); },
  fdallow: async () => { if (await FC.allowDrive()) { state.csTree = new Map(); render(true); } },
  fdpath: () => { const s = fdS(); s.edPath = !s.edPath; render(true); },
  fdpathsave: async () => { const l = document.getElementById('fdLabel'); if (l) await FC.setDrive({ label: l.value.trim() || 'G:\\Shared drives' }); fdS().edPath = false; toast('Saved. New evidence reports use this path.'); render(true); },
  fdguide: () => { fdS().guide = true; render(true); },
  fdguideclose: () => { fdS().guide = false; render(true); },
  fdpickroot: async () => {
    const s = fdS();
    const before = await FC.rootHandle();
    let h;
    try { h = await FC.pickRoot(); } catch (e) { if (e.name !== 'AbortError') toast('That folder could not be opened.'); return; }
    s.guide = false;
    if ((before && before.name === h.name) || await FC.keepsPicks(h)) { state.csTree = new Map(); toast('Same top folder: your ticked clients are kept.'); render(true); return; }
    // A different top folder: the old ticks belong to the old one. Tick clients again, then save.
    await csCacheClear(); state.csTree = new Map(); state.csInfo = new Map();
    s.pick = new Set(); s.unpick = new Set(); s.force = new Set(); s.star = new Set(); s.cur = ''; s.client = ''; s.open = new Set();
    s.edPath = true;
    toast('New top folder. Tick your clients in it, check the path, then press Save changes.');
    render(true);
  },
  fdsave: async () => {
    const s = fdS();
    if (s.busy) return;
    s.busy = 'Saving…'; render(true);
    try {
      const picks = await FC.setPicked([...s.pick], [...s.unpick], [...s.force]);
      const list = await FC.quickClients();
      const names = new Set(list.map(c => c.name));
      // Clients you unticked: forgotten if nothing was found for them, otherwise kept (not searched).
      const copies = await FC.allCopies();
      for (const c of await FC.DB.all('clients')) {
        if (names.has(c.name) || (c.from && names.has(c.from)) || c.extra) continue;
        if (!copies.some(x => x.client === c.name)) {
          const ps = await FC.DB.by('photos', 'client', c.name);
          await FC.DB.delMany('photos', ps.map(p => p.id));
          await FC.DB.del('clients', c.name);
        } else if (c.searching === true) { c.searching = false; await FC.DB.put('clients', c); }
      }
      for (const c of list) {
        if (c.extra) continue;
        const old = (await FC.DB.get('clients', c.name)) || {};
        const isNew = !old.pick || !s.saved.pick.has(old.pick);
        // New clients start searching; ones you had already keep their on/off from Clients and photos.
        const searching = isNew ? true : old.searching === false ? false : picks.includes(c.pick) ? true : old.searching;
        await FC.DB.put('clients', { ...old, ...c, searching, priority: s.star.has(c.pick) });
      }
      FC.queueDirty();
      s.saved = { pick: new Set(s.pick), unpick: new Set(s.unpick), force: new Set(s.force), star: new Set(s.star) };
      s.busy = '';
      toast('Saved. New clients are read now; Keep searching picks them up by itself.');
      api.runtime.sendMessage({ type: 'fcKeepWake' }).catch(() => {});
      FC.scan({ progress: t => { state.scanText = t; } }).then(() => { state.scanText = ''; fdCheckStart(true); }).catch(() => {});
    } catch (e) { s.busy = ''; toast('Those folders could not be saved: ' + ((e && e.message) || e)); }
    render(true);
  },
});
