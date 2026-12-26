// Flight test card: 737-800 phugoid period (validator, 2026-12-26).
//
// Source: Lanchester's constant-energy phugoid approximation, T = pi*sqrt(2)*V/g (Lanchester 1908;
// Etkin & Reid, Dynamics of Flight, "the phugoid approximation"): the period of a drag-free exchange
// of speed and height. Drag only lengthens it, and at a jet's L/D a real stick-fixed phugoid sits
// between 1x and about 1.4x of it (Etkin & Reid: the period barely depends on drag, only the damping does;
// the C172S card allows 1.6x for its soft pitch stiffness, ticket 0102). The POH/FCOM
// publish no phugoid number, so this pins the physics, not a handbook figure.
// Flown as the C172 card: 10 kt fast, stick neutral, trim and power untouched, period = mean spacing
// of the airspeed maxima. What it catches: a jet that bobs far faster than energy exchange allows
// (a pitch stiffness or lift-slope slip) or an over-damped one that never oscillates.
import { describe, it, expect } from 'vitest';
import { AIRCRAFT_DATABASE } from '../../src/aircraft.js';
import { trimThrottle } from '../../src/flightModel.js';
import { airAt } from '../../src/atmosphere.js';
import { aileronForBank } from '../../src/autopilot.js';
import { KTS_TO_MPS } from '../../src/constants.js';
import { makeBody, fly, attitude } from './harness.js';

const b738 = AIRCRAFT_DATABASE.b738;
const lanchester = (kts) => Math.PI * Math.SQRT2 * kts * KTS_TO_MPS / 9.80665;

function phugoidPeriodS(kts) {
  const altM = 3000;
  const throttle = trimThrottle(b738, kts * KTS_TO_MPS, 0, 0, true, airAt(altM));
  const b = Object.assign(makeBody(b738, { kts, altM, throttle, gearDown: false }), { autoTrim: false });
  fly(b, b738, 1, (x) => { x.elevInput = 0; });
  b.vel.multiplyScalar((kts + 10) / kts);
  const ias = [];
  for (let i = 0; i < 640; i++) {
    fly(b, b738, 0.5, (x) => { x.elevInput = 0; x.aileronInput = aileronForBank(0, attitude(x).bankRightDeg, -x.angVel.z); });
    ias.push(b.iasKts);
  }
  const peaks = [];
  for (let i = 1; i < ias.length - 1; i++) if (ias[i] > ias[i - 1] && ias[i] >= ias[i + 1] && ias[i] > kts + 0.5) peaks.push(i * 0.5);
  return peaks.length > 1 ? (peaks[peaks.length - 1] - peaks[0]) / (peaks.length - 1) : null;
}

describe('Boeing 737-800 phugoid period (Lanchester pi*sqrt(2)*V/g; Etkin & Reid) (validator)', () => {
  for (const kts of [220, 250, 280]) it.fails(`KNOWN GAP (0261): at ${kts} KIAS, clean, the period is 1.0-1.4x Lanchester (measured 1.87-1.99x)`, () => {
    const T = phugoidPeriodS(kts);
    const ref = lanchester(kts);
    console.log(`[b738 phugoid] ${kts} kt: ${T?.toFixed(1)} s vs Lanchester ${ref.toFixed(1)} s (${T ? (T / ref).toFixed(2) : 'n/a'}x)`);
    expect(T).not.toBeNull();
    expect(T).toBeGreaterThanOrEqual(ref);
    expect(T).toBeLessThanOrEqual(1.4 * ref);
  });
});
