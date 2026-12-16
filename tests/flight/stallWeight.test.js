// Flight test card (validator): the 1-g stall speed is flown, not read from a table, at three masses
// and must scale as the square root of the weight. Lift at the stall angle is L = W, so
// Vs ∝ √(W / (ρ S CLmax)) at a fixed configuration and altitude.
// Source: FAA-H-8083-25B Pilot's Handbook of Aeronautical Knowledge ch. 5 (weight raises the stall
// speed; the stall speed varies with the square root of the load factor, the same law the
// accelerated-stall cards use, FAA-H-8083-3C ch. 5). The 172S POH Fig. 2-1 maneuvering speed also
// falls as sqrt(W) and tests/flight/c172.test.js already holds that to the POH.
// A card measures: the speed at which the wing first passes its stall angle at idle, slowing
// 1 kt/s, at each mass, against 1 g Vs(2,550 lb or 65 t) × √(m / m0).
import { describe, it, expect } from 'vitest';
import { AIRCRAFT_DATABASE } from '../../src/aircraft.js';
import { stallAoaDeg } from '../../src/aero.js';
import { makeBody, fly, speedHoldPilot } from './harness.js';

const flownStall = (spec, flaps, v0, altM = 1500) => {
  const b = makeBody(spec, { kts: v0, altM, flaps });
  let kts = null;
  fly(b, spec, 120, speedHoldPilot((x) => Math.max(20, v0 - 0.5 * x.t)), (x) => {
    if (x.aoaDeg > stallAoaDeg(spec, flaps)) { kts = x.iasKts; return true; }
    return false;
  });
  return kts;
};

describe('1-g stall speed scales as √weight (FAA-H-8083-25B ch. 5)', () => {
  for (const [id, flaps, masses] of [
    ['c172', 0, [1900, 2200, 2550].map((lb) => lb / 2.20462)],
    ['b738', 3, [50000, 58000, 65000]],
  ]) {
    it(`${id}, flaps index ${flaps}: flown stall at three masses follows √(m/m0), ±3%`, () => {
      const base = AIRCRAFT_DATABASE[id];
      const m0 = masses[masses.length - 1];
      const v = (m) => {
        const spec = { ...base, massKg: m };
        return flownStall(spec, flaps, 90 + (id === 'b738' ? 60 : 0));
      };
      const ref = v(m0);
      expect(ref).not.toBeNull();
      for (const m of masses.slice(0, -1)) {
        const measured = v(m);
        expect(measured).not.toBeNull();
        const expected = ref * Math.sqrt(m / m0);
        console.log(`[stallWeight] ${id} ${Math.round(m)} kg: flown ${measured.toFixed(1)} kt, √W law ${expected.toFixed(1)} kt`);
        expect(Math.abs(measured - expected) / expected).toBeLessThanOrEqual(0.03);
      }
    });
  }
});
