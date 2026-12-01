// Ticket 0236: say so when the satellite imagery did not load. terrainLod.js draws a failed
// tile plain rather than leave a hole and counts it (stats.failed); this lazy chunk, fetched
// with the first failed tile, swaps the Esri credit for an honest line while the ground has no
// imagery, and says it once per page. No network calls of its own.

export const IMAGERY_GRACE_S = 5; // seconds of flight before a verdict: the first tiles are still in flight
export const NO_IMAGERY_CREDIT = 'Satellite imagery unavailable: showing terrain only';

export const imageryToastText = (plain) => (plain
  ? 'No map pictures right now, so the ground is plain. You can still fly!'
  : 'No satellite imagery on this connection: the terrain is plain. Flying still works.');

// One step of the verdict. `s` = { down, l0, f0 }: l0/f0 are the counts when it last changed, so
// it comes back as soon as one tile loads after going down, and old failures do not pull it
// straight back down: only failures since the recovery count.
export function imageryStep(s, loaded, failed, flownS) {
  if (s.down) {
    if (loaded > s.l0) { s.down = false; s.l0 = loaded; s.f0 = failed; }
  } else if (flownS >= IMAGERY_GRACE_S) {
    const l = loaded - s.l0, f = failed - s.f0;
    if (f > 0 && (l === 0 || f > 3 * l)) { s.down = true; s.l0 = loaded; s.f0 = failed; }
  }
  return s.down;
}

// stats: terrainLod's live counters; credit: the Esri credit's <a>; toast(msg, ms); plain(): Kid/Learner words.
export function createImageryStatus(stats, credit, toast, plain) {
  const s = { down: false, l0: 0, f0: 0 };
  const text = credit.textContent, href = credit.getAttribute('href');
  let flown = 0, told = false, shown = false;
  return {
    update(dt, idle) {
      if (!idle) flown += dt;
      const down = imageryStep(s, stats.loaded, stats.failed, flown);
      if (down === shown) return;
      shown = down;
      credit.textContent = down ? NO_IMAGERY_CREDIT : text;
      if (down) credit.removeAttribute('href'); else credit.setAttribute('href', href);
      if (down && !told) { told = true; toast(imageryToastText(plain()), 6000, '20%'); }
    },
  };
}
