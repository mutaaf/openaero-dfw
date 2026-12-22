// Flight test card: the phugoid, long-period mode (validator, 2026-12-22).
//
// Source: Lanchester's phugoid approximation, T = pi*sqrt(2)*V/g, the period of the speed/height
// exchange at constant lift coefficient and no drag. Nelson, "Flight Stability and Automatic Control"
// 2nd ed., ch. 5 (the phugoid approximation T_p = sqrt(2) * pi * u0 / g), and FAA-H-8083-25B ch. 5, "long-period
// oscillation": a slow, lightly damped exchange of speed and height at a nearly constant angle of
// attack. Drag (L/D ~9 here) lengthens the real period and damps it (measured ~1.25-1.35 x), so the card allows -15%/+40% of
// Lanchester and asks that the swing shrinks. What it catches that the stability cards
// above do not: they check the short-period mode (pitch settles within seconds); a model whose lift,
// drag or trim slope were wrong could keep a fine short period and a phugoid that grows or whose
// period does not scale with speed.
//
// Stick fixed, trimmed for 90 KIAS (or 70/110), thrust fixed, then 8% too fast; the IAS is sampled
// at the game's 1/60 s sub-step (stability cards fly 1/60 s, ticket 0156).
import { describe, it, expect } from 'vitest';
import { AIRCRAFT_DATABASE } from '../../src/aircraft.js';
import { GRAVITY } from '../../src/constants.js';
import { makeBody, fly } from './harness.js';

const c172 = AIRCRAFT_DATABASE.c172;
const ALT_M = 1500;

function phugoid(kts, { seconds = 200 } = {}) {
  const b = makeBody(c172, { kts, altM: ALT_M, flaps: 0, gearDown: false, throttle: 0.6 });
  b.autoTrim = false; b.trimAlphaDeg = b.pitchCmd; // stick fixed: the trim stays where it was
  b.vel.multiplyScalar(1.08);
  const ias = [], tas = [];
  fly(b, c172, seconds, (x) => { x.elevInput = 0; x.aileronInput = 0; x.rudderInput = 0; x.throttle = 0.6; },
    (x) => { ias.push([x.t, x.iasKts]); tas.push(x.tasKts); return false; }, 1 / 60);
  // Local maxima of IAS, smoothed over ~1 s, at least 8 s apart.
  const peaks = [];
  const k = 30;
  for (let i = k; i < ias.length - k; i++) {
    let hi = true;
    for (let j = i - k; j <= i + k; j++) if (ias[j][1] > ias[i][1]) { hi = false; break; }
    if (hi && (!peaks.length || ias[i][0] - peaks[peaks.length - 1][0] > 8)) peaks.push(ias[i]);
  }
  const mid = tas.reduce((s, v) => s + v, 0) / tas.length * 0.514444;
  const T = peaks.length > 2 ? (peaks[peaks.length - 1][0] - peaks[0][0]) / (peaks.length - 1) : NaN;
  const lanchester = Math.PI * Math.SQRT2 * mid / GRAVITY;
  const trough = (a, bb) => Math.min(...ias.filter(([t]) => t >= a && t <= bb).map(([, v]) => v));
  console.log(`[phugoid C172] ${kts} KIAS: period ${T.toFixed(1)} s (Lanchester ${lanchester.toFixed(1)} s, `
    + `${peaks.length} peaks), first peak ${peaks[0]?.[1].toFixed(1)} kt, last ${peaks[peaks.length - 1]?.[1].toFixed(1)} kt`);
  return { T, lanchester, peaks, trough, b };
}

describe('phugoid, Lanchester T = pi*sqrt(2)*V/g (Nelson ch. 5, validator)', () => {
  it('C172, 90 KIAS, stick fixed: a lightly damped swing of 0.85-1.4 x Lanchester\'s period that dies away', () => {
    const r = phugoid(90);
    expect(r.peaks.length).toBeGreaterThanOrEqual(4);
    expect(r.T).toBeGreaterThan(r.lanchester * 0.85);
    expect(r.T).toBeLessThan(r.lanchester * 1.4);
    // Damped, not growing: the later peaks over the trim speed are lower than the first.
    expect(r.peaks[r.peaks.length - 1][1]).toBeLessThan(r.peaks[0][1] - 0.5);
  });

  it('the period grows with the speed (T ∝ V): 110 KIAS over 70 KIAS within 20% of the speed ratio', () => {
    const slow = phugoid(70), fast = phugoid(110);
    expect(fast.T).toBeGreaterThan(slow.T);
    const ratio = fast.T / slow.T, want = fast.lanchester / slow.lanchester;
    expect(ratio).toBeGreaterThan(want * 0.8);
    expect(ratio).toBeLessThan(want * 1.2);
  });
});
