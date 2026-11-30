// The stutter meter (Ben's pick, 2026-11-30). Ticks every 100 ms and tells the search page when a
// tick came late, which happens when the computer is too busy to keep time: the moments people
// feel as a hiccup. A worker is used because the browser slows down a hidden page's own timers
// on purpose (that would look like a hiccup every second). Nothing else is measured or sent.
let last = performance.now();
setInterval(() => {
  const now = performance.now(), late = now - last - 100;
  last = now;
  // Under 60 ms late is normal timer wobble (a screen frame is 16 ms, so 60 ms is 3 or 4 frames missed); over 10 seconds is the computer sleeping, not a hiccup.
  if (late >= 60 && late < 10000) postMessage({ late: Math.round(late) });
}, 100);
