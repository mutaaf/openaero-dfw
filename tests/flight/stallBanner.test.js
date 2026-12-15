// Validator card: the stall banner in gusty air (ticket 0246, PR #391). The airplane is flown
// headless through the game's own gust model on the speed that rides the stall-warning line; the
// banner is driven by main.js's own rule (isStallWarning -> bannerLastOn -> bannerShown, evaluated
// every physics step). Reference: WCAG 2.3.1 "Three Flashes or Below Threshold"
// (https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html): no more
// than three flashes in any one second; a flash is a pair of opposing changes, so at most 3 on->off
// transitions per second. Flown at the game's 1/180 s step through 25G38 air, the bare threshold
// (main.js before #391) edges up to 8/s (C172) and 18/s (737); the held banner at most 1/s. The raw
// breach is asserted too, so the card fails if the hold ever stops being what saves it.

import { describe, it, expect } from 'vitest';
import { AIRCRAFT_DATABASE } from '../../src/aircraft.js';
import { KTS_TO_MPS } from '../../src/constants.js';
import { trimThrottle } from '../../src/flightModel.js';
import { airAt } from '../../src/atmosphere.js';
import { isStallWarning, stallWarningKts, bannerLastOn, bannerShown } from '../../src/aero.js';
import { makeBody, fly, speedHoldPilot, turbulentAir } from './harness.js';

const GUSTY = { windDirDeg: 360, windKts: 25, gustKts: 38 };
const WCAG_MAX_FLASHES_PER_S = 3;

function flyRidingTheLine(acKey, seed) {
  const spec = AIRCRAFT_DATABASE[acKey], flaps = 0;
  const warnKts = stallWarningKts(spec, flaps);
  const altM = 1500, kts = warnKts + 1;
  const b = makeBody(spec, { kts, altM, flaps });
  b.throttle = b.engineN = trimThrottle(spec, kts * KTS_TO_MPS, flaps, 0, true, airAt(altM));
  const air = turbulentAir(spec, GUSTY, { seed });
  const hold = speedHoldPilot(() => kts);
  const raw = [], held = [];
  let lastT = -1, minIas = 1e9;
  fly(b, spec, 60, (x, dt) => { air(x, dt); hold(x, dt); }, (x) => {
    if (x.t < 10) return false; // settle first
    const on = isStallWarning(x.iasKts, warnKts, x.onGround);
    lastT = bannerLastOn(on, lastT, x.t);
    raw.push([x.t, on]); held.push([x.t, bannerShown(lastT, x.t)]);
    minIas = Math.min(minIas, x.iasKts);
    return false;
  }, 1 / 180); // the game's physics step (main.js)
  return { raw, held, warnKts, minIas };
}
// The most on->off transitions inside any one-second window.
function worstPerSecond(series) {
  const offs = [];
  for (let i = 1; i < series.length; i++) if (series[i - 1][1] && !series[i][1]) offs.push(series[i][0]);
  let worst = 0;
  for (let i = 0; i < offs.length; i++) worst = Math.max(worst, offs.filter((t) => t >= offs[i] && t < offs[i] + 1).length);
  return { worst, total: offs.length };
}

describe('stall banner in gusts vs WCAG 2.3.1 (0246, validator)', () => {
  it.each(['c172', 'b738'])('%s riding the stall-warning speed in 25G38 air: the held banner flashes at most 3 times a second, the bare threshold does not', (ac) => {
    let rawWorst = 0, heldWorst = 0, raised = 0;
    for (const seed of [1, 2, 3]) {
      const r = flyRidingTheLine(ac, seed);
      const w = worstPerSecond(r.raw), h = worstPerSecond(r.held);
      console.log(`[stallBanner] ${ac} seed ${seed}: warning at ${r.warnKts.toFixed(1)} kt, min IAS ${r.minIas.toFixed(1)}; raw threshold ${w.total} off-edges (worst ${w.worst}/s), held banner ${h.total} (worst ${h.worst}/s)`);
      rawWorst = Math.max(rawWorst, w.worst); heldWorst = Math.max(heldWorst, h.worst);
      raised += r.held.filter(([, on]) => on).length;
    }
    expect(raised).toBeGreaterThan(0); // the banner does come up
    expect(heldWorst).toBeLessThanOrEqual(WCAG_MAX_FLASHES_PER_S);
    expect(rawWorst).toBeGreaterThan(WCAG_MAX_FLASHES_PER_S); // the unheld threshold breaches the rule
  }, 30000);
});
