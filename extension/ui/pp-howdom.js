// Page walk pick 7 (2026-12-02), for New search and the tool pages (they are their own pages
// inside PageProof): the big "What ... does" card folds to one slim line after your first visit.
// Same remembered list (ppHowSeen) as the other pages, see ui/pp-how.js.
const PPHD = { seen: null, open: new Set() };
PPHD.wait = (self.ppApi || chrome).storage.local.get('ppHowSeen').then(r => { PPHD.seen = r.ppHowSeen || {}; }).catch(() => { PPHD.seen = {}; });
// card: the full card element, key: a short name, title: its heading, steps: a few words per step
function ppHowDom(card, key, title, steps) {
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const line = mk('section', 'card howline'); line.dataset.how = key; line.setAttribute('aria-label', title);
  const st = mk('span', 'howsteps'); steps.forEach((s, i) => { if (i) { const b = mk('b', '', ' › '); b.setAttribute('aria-hidden', 'true'); st.append(b); } st.append(s); });
  const show = mk('button', 'btn kbtn sm howbtn', 'Show'); show.type = 'button';
  const ic = mk('span', 'howi', 'i'); ic.setAttribute('aria-hidden', 'true');
  line.append(ic, mk('b', '', title), st, mk('span', 'sp'), show);
  const fold = mk('button', 'btn kbtn sm howfold', 'Fold'); fold.type = 'button';
  const head = card.querySelector('.kh2, h2');
  if (head) head.append(fold);
  show.onclick = () => { PPHD.open.add(key); line.replaceWith(card); };
  fold.onclick = () => { PPHD.open.delete(key); card.replaceWith(line); };
  const pick = () => {
    if (!PPHD.seen[key]) { PPHD.seen[key] = Date.now(); PPHD.open.add(key); (self.ppApi || chrome).storage.local.set({ ppHowSeen: PPHD.seen }).catch(() => {}); }
    return PPHD.open.has(key) ? card : line;
  };
  if (PPHD.seen) return pick();
  PPHD.wait.then(() => { if (pick() === line && card.isConnected) card.replaceWith(line); });
  return card;
}
