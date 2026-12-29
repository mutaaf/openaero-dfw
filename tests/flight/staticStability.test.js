// Flight test card: stick-fixed static longitudinal stability (validator, 2026-12-29).
//
// Source: 14 CFR 23.173 (static longitudinal stability) and 23.175(a): with the airplane trimmed at
// one speed and the power set for level flight at it, the elevator needed to hold each other speed
// must be AFT of the trim position for every speed below it and FORWARD of it for every speed above
// it (a pull to slow down, a push to speed up), and the curve must not reverse inside the range.
// FAA-H-8083-25B ch. 5 ("Stability"): "positive static stability ... the airplane tends to return
// to the trimmed speed". The existing 0090 card flies the same law as a time response; this card
// reads it off the elevator itself, so a model whose elevator-vs-speed slope is flat or reversed
// (an unstable airplane the hands-off card could still hide behind a strong phugoid damping) fails.
// The trim stays fixed (autoTrim false); the pilot is a slow integrator on the elevator alone.
import { describe, it, expect } from 'vitest';
import { AIRCRAFT_DATABASE } from '../../src/aircraft.js';
import { KTS_TO_MPS } from '../../src/constants.js';
import { trimThrottle } from '../../src/flightModel.js';
import { airAt } from '../../src/atmosphere.js';
import { trimAoaDeg } from '../../src/autopilot.js';
import { makeBody, fly, speedHoldPilot } from './harness.js';

const c172 = AIRCRAFT_DATABASE.c172;
const TRIM_KTS = 90, ALT_M = 1500;

// Trimmed at TRIM_KTS, level power for `kts`, flown at `kts` by the elevator alone (trim untouched).
function elevatorToHold(kts) {
  const b = Object.assign(makeBody(c172, { kts, altM: ALT_M, throttle: trimThrottle(c172, kts * KTS_TO_MPS, 0, 0, true, airAt(ALT_M)) }),
    { autoTrim: false, trimAlphaDeg: trimAoaDeg(c172, TRIM_KTS * KTS_TO_MPS, 0) });
  // speedHoldPilot flies the speed through the pitch attitude; what the card reads is the elevator
  // the airplane ends up needing there (positive = push, nose down; elevatorForPitch's sign), averaged over the last 30 s.
  const hold = speedHoldPilot(() => kts);
  let sum = 0, n = 0;
  const pilot = (x, dt) => { hold(x, dt); if (x.t > 90) { sum += x.elevInput; n++; } };
  fly(b, c172, 120, pilot);
  return { elev: sum / n, ias: b.iasKts };
}

describe('C172S stick-fixed static stability: elevator vs speed (14 CFR 23.173, 23.175(a)) (validator)', () => {
  const speeds = [65, 75, 90, 105, 115];
  const r = speeds.map((k) => ({ k, ...elevatorToHold(k) }));
  console.log('[static stability] ' + r.map((x) => `${x.k} kt -> elev ${x.elev.toFixed(3)} (IAS ${x.ias.toFixed(1)})`).join(' | '));

  it('every run holds its speed within 2 kt (the points compare like with like)', () => {
    for (const x of r) expect(Math.abs(x.ias - x.k)).toBeLessThan(2);
  });

  it('trimmed at 90 KIAS the elevator is neutral there (within 0.02), pulled (aft, negative) below it and pushed (forward, positive) above it', () => {
    const at = (k) => r.find((x) => x.k === k).elev;
    expect(Math.abs(at(TRIM_KTS))).toBeLessThan(0.02);
    for (const k of [65, 75]) expect(at(k)).toBeLessThan(-0.02);
    for (const k of [105, 115]) expect(at(k)).toBeGreaterThan(0.02);
  });

  it('the elevator rises strictly with speed across the whole range (no reversal, 23.175(a))', () => {
    for (let i = 1; i < r.length; i++) expect(r[i].elev).toBeGreaterThan(r[i - 1].elev);
  });

  it('the slope is real: at least 0.02 of elevator per 10 kt (measured ~0.04: a flat curve is neutral stability)', () => {
    const slope = (r[r.length - 1].elev - r[0].elev) / ((speeds[speeds.length - 1] - speeds[0]) / 10);
    expect(slope).toBeGreaterThan(0.02);
  });
});
