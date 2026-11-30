// Second check-up (Ben's pick 12): "Capture them one by one".
// All evidence (and Copies found › Not finished) shows how many Stolen copies still wait for a
// capture. This box lists them: tick the pages, type a case number where you have one, press Start.
// PageProof then opens each page, captures it, saves its evidence pack in Downloads/PageProof/<case>/
// and its match report PDF, and goes on to the next one.
// It stops and asks whenever a page looks wrong (a log-in wall, page gone, a robot check, your
// client's photo not found on the capture, or the computer's clock is off): that page is not saved,
// and its capture stays open in a tab so you can look at it and save it by hand.
// It only ever runs when you press Start. Marking a copy Stolen still never captures by itself.
const CQ = { items: [], collector: '', running: false, stopAsked: false, at: -1, batch: '', ask: null, dlg: null };
const cqWait = (batch, idx, ms) => new Promise(res => {
  const t = setTimeout(() => { api.runtime.onMessage.removeListener(on); res({ ok: false, problem: 'the capture page did not answer within ' + Math.round(ms / 60000) + ' minutes' }); }, ms);
  function on(m) { if (m && m.type === 'packDone' && m.batch === batch && +m.idx === idx) { clearTimeout(t); api.runtime.onMessage.removeListener(on); res(m); } return false; }
  api.runtime.onMessage.addListener(on);
});
const cqStatus = it => ({ wait: '', run: '<span class="cqst run">Capturing…</span>', ok: `<span class="cqst ok">${EVI.check}Saved</span>`, bad: '<span class="cqst bad">Not saved</span>', skip: '<span class="cqst">Skipped</span>' }[it.st || 'wait']);
function cqDraw() {
  const d = CQ.dlg;
  if (!d) return;
  const picked = CQ.items.filter(x => x.pick), done = CQ.items.filter(x => x.st === 'ok').length;
  const head = CQ.running ? `Capturing ${CQ.at + 1} of ${picked.length}` : done ? `${plural(done, 'page')} saved` : 'Capture them one by one';
  d.innerHTML = `<div class="cqin">
    <div class="cqh"><b id="cqT">${esc(head)}</b><button class="btn ghost sm" data-cq="close" ${CQ.running ? 'disabled data-why="Press Stop first, or wait for this page to finish."' : ''} aria-label="Close">Close</button></div>
    <p class="kmuted cqp">${CQ.running ? 'Leave this tab open. Each page opens, is captured and closes again. Its pack goes to Downloads › PageProof › the case number.' : 'Tick the pages, type a case number where you have one, then press Start. PageProof opens each page, captures it, saves the pack and goes on. It stops and asks if a page looks wrong.'}</p>
    ${CQ.ask ? `<div class="cqask" role="alert"><b>Page ${CQ.ask.n} looks wrong, so it was not saved</b><span>${esc(CQ.ask.site)}: ${esc(CQ.ask.why)}.${CQ.ask.open ? ' Its capture is open in a tab so you can look, capture it again or save it by hand.' : ''}</span><div class="row"><button class="btn primary sm" data-cq="skip">Skip it and go on</button><button class="btn sm" data-cq="stop">Stop here</button></div></div>` : ''}
    <label class="cqcol">Collected by <input id="cqWho" value="${esc(CQ.collector)}" placeholder="Your name" ${CQ.running ? 'disabled' : ''}></label>
    <div class="cqlist" role="list">
      <div class="cqr cqhd"><label><input type="checkbox" data-cq="all" ${CQ.items.every(x => x.pick) ? 'checked' : ''} ${CQ.running ? 'disabled' : ''} aria-label="Tick every page"></label><span>Page</span><span>Waiting</span><span>Case number (optional)</span><span></span></div>
      ${CQ.items.map((it, i) => `<div class="cqr${it.pick ? '' : ' off'}" role="listitem"><label><input type="checkbox" data-cq="pick" data-i="${i}" ${it.pick ? 'checked' : ''} ${CQ.running ? 'disabled' : ''} aria-label="Capture ${esc(it.site)}"></label>
        <span class="kn1"><b>${esc(it.site)}</b><span title="${esc(it.url)}">${esc(evShort(it.url))}${it.client ? ' · ' + esc(it.client) : ''}</span></span>
        <span class="kfaint">${it.days >= 1 ? plural(it.days, 'day') : 'Today'}</span>
        <input class="cqcase" data-i="${i}" value="${esc(it.caseNo)}" placeholder="Case number" aria-label="Case number for ${esc(it.site)}" ${CQ.running || it.st === 'ok' ? 'disabled' : ''}>
        <span>${cqStatus(it)}${it.file ? `<span class="kfaint cqf" title="${esc(it.file)}">${esc(it.file)}</span>` : ''}</span></div>`).join('')}
    </div>
    <div class="cqfoot"><span class="kfaint">${plural(picked.filter(x => x.st !== 'ok').length, 'page')} to capture · about a minute each</span><span class="sp"></span>
      ${CQ.running ? `<button class="btn" data-cq="stop" ${CQ.stopAsked ? 'disabled' : ''}>${CQ.stopAsked ? 'Stopping after this page…' : 'Stop after this page'}</button>` : `<button class="btn primary" data-cq="start" ${picked.some(x => x.st !== 'ok') ? '' : 'disabled data-why="Tick at least one page first."'}>${EVI.cap}Start</button>`}</div></div>`;
}
async function cqOpen() {
  if (CQ.running && CQ.dlg) { if (!CQ.dlg.open) CQ.dlg.showModal(); return; }
  const up = (await needsCapture().catch(() => ({ up: [] }))).up;
  if (!up.length) { toast('No Stolen copies are waiting for a capture.'); return; }
  const last = (await api.storage.local.get('lastCase').catch(() => ({}))).lastCase || {};
  CQ.collector = CQ.collector || last.collector || '';
  CQ.items = up.map(c => ({ id: c.id, site: c.site, url: (c.rp && c.rp.post) || c.url, client: c.clientName || c.client || '', days: ppDaysSince(c.answered || c.firstSeen), caseNo: '', pick: true, st: '' }));
  CQ.ask = null; CQ.at = -1;
  if (CQ.dlg) CQ.dlg.remove();
  const d = CQ.dlg = document.createElement('dialog');
  d.className = 'pp-ask cqbox'; d.id = 'cqBox'; d.setAttribute('aria-labelledby', 'cqT');
  document.body.appendChild(d);
  d.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape' && CQ.running) e.preventDefault(); });
  d.addEventListener('cancel', e => { if (CQ.running) e.preventDefault(); });
  d.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'cqWho') CQ.collector = t.value;
    if (t.classList.contains('cqcase')) CQ.items[+t.dataset.i].caseNo = t.value;
  });
  d.addEventListener('click', e => {
    const b = e.target.closest('[data-cq]');
    if (!b || b.disabled) return;
    const k = b.dataset.cq;
    if (k === 'close') { d.close(); d.remove(); CQ.dlg = null; render(true); return; }
    if (k === 'all') { const on = b.checked; CQ.items.forEach(x => { if (x.st !== 'ok') x.pick = on; }); cqDraw(); return; }
    if (k === 'pick') { CQ.items[+b.dataset.i].pick = b.checked; cqDraw(); return; }
    if (k === 'start') { cqRun(); return; }
    if (k === 'stop') { CQ.stopAsked = true; if (CQ.ask) { const r = CQ.ask.res; CQ.ask = null; r('stop'); } cqDraw(); return; }
    if (k === 'skip' && CQ.ask) { const r = CQ.ask.res; CQ.ask = null; r('skip'); cqDraw(); }
  });
  cqDraw();
  d.showModal();
}
async function cqRun() {
  if (CQ.running) return;
  if (!CQ.collector.trim()) { const f = CQ.dlg.querySelector('#cqWho'); f.classList.add('miss'); f.focus(); toast('Type your name in Collected by first. It goes in every pack.'); return; }
  CQ.running = true; CQ.stopAsked = false; CQ.batch = 'cq' + Date.now();
  await api.storage.local.set({ lastCase: { collector: CQ.collector.trim() } }).catch(() => {});
  await loadFC();
  const list = CQ.items.filter(x => x.pick && x.st !== 'ok');
  try {
    for (let i = 0; i < list.length && !CQ.stopAsked; i++) {
      const it = list[i];
      CQ.at = i; it.st = 'run'; cqDraw();
      const c = FCD.copies.find(x => x.id === it.id);
      if (!c) { it.st = 'skip'; continue; }
      const url = await capPrep(c);
      const r = await api.runtime.sendMessage({ type: 'captureQueued', url, batch: CQ.batch, idx: i, caseNo: it.caseNo.trim(), collector: CQ.collector.trim() }).catch(e => ({ ok: false, error: String(e && e.message || e) }));
      const m = r && r.ok ? await cqWait(CQ.batch, i, 5 * 60000) : { ok: false, problem: (r && r.error) || 'the page could not be captured', closed: 1 };
      if (m.ok) {
        it.st = 'ok'; it.file = m.zipName || '';
        await FC.markCaptured(c.id).catch(() => {});
        try { await matchReport(c, it.caseNo.trim()); } catch (e) { console.warn('PageProof match report:', e); }
        if (typeof PP_STATS !== 'undefined') PP_STATS.add('capqueue.saved');
        continue;
      }
      it.st = 'bad';
      if (typeof PP_STATS !== 'undefined') PP_STATS.add('capqueue.asked');
      try { const me = await api.tabs.getCurrent(); if (me) await api.tabs.update(me.id, { active: true }); } catch (e) { /* stays */ }
      if (i === list.length - 1) { CQ.ask = { n: i + 1, site: it.site, why: String(m.problem || m.error || 'something went wrong').replace(/\.$/, ''), open: !m.closed, res: () => {} }; break; }
      const ans = await new Promise(res => { CQ.ask = { n: i + 1, site: it.site, why: String(m.problem || m.error || 'something went wrong').replace(/\.$/, ''), open: !m.closed, res }; cqDraw(); });
      if (ans === 'stop') break;
      it.st = 'skip';
    }
  } finally {
    CQ.running = false; CQ.at = -1; cqDraw();
    const n = CQ.items.filter(x => x.st === 'ok').length;
    if (n) toast(plural(n, 'evidence pack') + ' saved in Downloads › PageProof.');
  }
}
Object.assign(ACTS, { cqopen: () => cqOpen() });
// The button, for the waiting bars in All evidence and Copies found › Not finished.
const cqBtn = n => n > 1 ? `<button class="btn kbtn" data-act="cqopen" id="cqOpen">${EVI.cap}Capture them one by one</button>` : '';
