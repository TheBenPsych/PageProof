// Claims (2026-12-02, Ben): the 5 "Finish this claim" steps are gone. Stolen works like Licensed
// and the next copy opens. A Stolen copy's panel has two small buttons at the bottom:
// "Portal lines" (the legal portal's Add Infringement lines, ready to copy) and "Mark sent to
// legal". Not finished in Copies found = Stolen and not sent to legal yet.
// Saved per copy in FC meta 'claims' (strings only, so the settings backup can carry it).
let PP_CLAIMS = {};
const claimsReady = FC.meta.get('claims').then(x => { PP_CLAIMS = x || {}; }).catch(() => {});
const clOf = c => PP_CLAIMS[c && c.id] || {};
// Claim writes go one after another, so a quiet step note never overwrites an answer.
let CL_Q = Promise.resolve();
const clQueue = f => { const r = CL_Q.then(f); CL_Q = r.catch(() => {}); return r; };
function clSet(id, patch) { return clQueue(() => clSet1(id, patch)); }
async function clSet1(id, patch) {
  const all = (await FC.meta.get('claims')) || {};
  const before = all[id] ? { ...all[id] } : null;
  const e = { ...(all[id] || {}), ...patch };
  for (const k of Object.keys(e)) if (e[k] === '' || e[k] == null) delete e[k];
  if (Object.keys(e).length) all[id] = e; else delete all[id];
  PP_CLAIMS = all;
  await FC.meta.set('claims', all); FC.touch('claims');
  if (typeof FC.backupSoon === 'function') FC.backupSoon();
  // Undo puts back exactly what was there.
  return async () => { const a = (await FC.meta.get('claims')) || {}; if (before) a[id] = before; else delete a[id]; PP_CLAIMS = a; await FC.meta.set('claims', a); FC.touch('claims'); };
}
// Sent, closed, or still to finish.
const clDone = c => !!(clOf(c).sent || clOf(c).closed);
const clOpen = c => c && c.status === 'stolen' && !clDone(c);

// Short words for a row in Copies found.
function clRowTag(c) {
  if (c.status !== 'stolen') return '';
  const cl = clOf(c);
  if (cl.sent) return `<span class="tag ok" title="${esc('Sent to legal' + (cl.by ? ' by ' + cl.by : ''))}">Sent to legal ${esc(shortDate(cl.sent))}</span>`;
  if (cl.closed) return '<span class="tag grey" title="Closed: no actively registered company was found behind this site">Claim closed</span>';
  return '';
}
// The buttons at the bottom of a Stolen copy's panel.
function clFoot(c) {
  const cl = clOf(c);
  if (cl.sent || cl.closed) return `<div class="clfoot clsent"><span>${cl.sent ? `<b>Sent to legal ${esc(shortDate(cl.sent))}</b>${cl.by ? ' by ' + esc(cl.by) : ''}` : '<b>Claim closed</b> · not a viable entity'}</span><button class="btn ghost sm" style="margin-left:auto" data-act="clreopen">${cl.sent ? 'Not sent after all' : 'Open it again'}</button></div>`;
  const on = state.portalFor === c.id;
  return `<div class="clfoot clbtns"><button class="btn${on ? ' on' : ''}" data-act="clportal" aria-pressed="${on}">${ic('doc', 15)} ${on ? 'Hide portal lines' : 'Portal lines'}</button><button class="btn" data-act="clsent">${ic('check', 15)} Mark sent to legal</button></div>`;
}
const clCur = () => FCD && FCD.copies.find(x => x.id === state.open);
Object.assign(ACTS, {
  clportal: async () => {
    const c = clCur(); if (!c) return;
    state.portalFor = state.portalFor === c.id ? '' : c.id;
    await render(true);
    const pc = document.getElementById('portalcard'), sc = document.getElementById('dscroll');
    if (pc && sc) sc.scrollTop = Math.max(0, pc.offsetTop - 12);
  },
  clnotviable: async () => {
    const c = clCur(); if (!c) return;
    const base = FC.baseOf(c.site);
    const was = (typeof entOf === 'function' && entOf(c.site)) ? { ...entOf(c.site) } : null;
    if (!was || was.status !== 'Not a viable entity') await entSet(base, { status: 'Not a viable entity' });
    const undo = await clSet(c.id, { closed: 'notviable', at: '' });
    HIST.push({ label: c.site + ' claim closed', open: c.id, undo: async () => { await undo(); if (was && was.status !== 'Not a viable entity') await entSet(base, { status: was.status }); } });
    dropFC(); toastUndo('Claim closed: ' + base + ' is not a viable entity.');
    render(true);
  },
  clsent: async () => {
    const c = clCur(); if (!c) return;
    let by = ''; try { by = (typeof getName === 'function' ? await getName() : '') || ''; } catch (e) { /* no name */ }
    const undo = await clSet(c.id, { sent: new Date().toISOString(), by, at: '' });
    HIST.push({ label: (isSoc(c) && c.acct ? c.acct.handle : c.site) + ' sent to legal', undo, open: c.id });
    if (state.portalFor === c.id) state.portalFor = '';
    toastUndo((isSoc(c) && c.acct ? c.acct.handle : c.site) + ' marked sent to legal.');
    render(true);
  },
  clreopen: async () => {
    const c = clCur(); if (!c) return;
    const undo = await clSet(c.id, { sent: '', by: '', closed: '' });
    HIST.push({ label: 'claim opened again', undo, open: c.id });
    render(true);
  },
  // Picked copies (copies marked Stolen before this version): mark them all sent in one go.
  bulksent: async () => {
    const ids = state.picked.filter(id => { const c = FCD && FCD.copies.find(x => x.id === id); return c && c.status === 'stolen'; });
    if (!ids.length) return toast('Pick copies marked Stolen first.');
    let by = ''; try { by = (typeof getName === 'function' ? await getName() : '') || ''; } catch (e) { /* no name */ }
    const at = new Date().toISOString(), undos = [];
    for (const id of ids) if (!clOf({ id }).sent) undos.push(await clSet(id, { sent: at, by, at: '' }));
    HIST.push({ label: plural(ids.length, 'claim') + ' sent to legal', undo: async () => { for (const u of undos.reverse()) await u(); } });
    state.picked = [];
    toastUndo(plural(ids.length, 'claim') + ' marked as sent to legal.'); render(true);
  },
});
// Another PageProof tab changed a claim: read them again.
api.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.fcChanged && ch.fcChanged.newValue && ch.fcChanged.newValue.what === 'claims') FC.meta.get('claims').then(x => { PP_CLAIMS = x || {}; }).catch(() => {}); });
