// Page walk pick 7 (2026-12-02): the big "How it works" cards fold to one line after your first
// visit. The first time a page shows its card, PageProof remembers it (ppHowSeen); after that the
// card is one slim line with the steps in words and a Show button. Show opens it until you leave
// the page or press Fold.
let PP_HOW = null;
const PP_HOW_OPEN = new Set();
const ppHowLoad = async () => {
  if (!PP_HOW) { try { PP_HOW = (await api.storage.local.get('ppHowSeen')).ppHowSeen || {}; } catch (e) { PP_HOW = {}; } }
  return PP_HOW;
};
ppHowLoad();
// key: a short name for the card, title: its heading, line: the steps in a few words, card: the full card's HTML
function ppHow(key, title, line, card) {
  if (!PP_HOW) return card;   // not read yet: show the card this once
  if (!PP_HOW[key]) {
    PP_HOW[key] = Date.now(); PP_HOW_OPEN.add(key);   // stays open for the rest of this first visit
    api.storage.local.set({ ppHowSeen: PP_HOW }).catch(() => {});
  }
  if (PP_HOW_OPEN.has(key)) return card.replace(/(<div class="kh2">)([\s\S]*?)<\/div>/, `$1$2<button class="btn kbtn sm howfold" data-act="howfold" data-v="${esc(key)}">Fold</button></div>`);
  return `<section class="card howline" data-how="${esc(key)}" aria-label="${esc(title)}"><span class="howi" aria-hidden="true">i</span><b>${esc(title)}</b><span class="howsteps">${line}</span><span class="sp"></span><button class="btn kbtn sm" data-act="howshow" data-v="${esc(key)}" aria-expanded="false">Show</button></section>`;
}
const ppHowLine = steps => steps.map(esc).join(' <b aria-hidden="true">›</b> ');
Object.assign(ACTS, {
  howshow: v => { PP_HOW_OPEN.add(v); render(true); },
  howfold: v => { PP_HOW_OPEN.delete(v); render(true); },
});
// Leaving a page folds its card again.
window.addEventListener('hashchange', () => PP_HOW_OPEN.clear());
