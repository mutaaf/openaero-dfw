// Flight test card: how the stall speed moves with weight and altitude (validator, 2026-12-21).
//
// Source: FAA-H-8083-25B Pilot's Handbook of Aeronautical Knowledge ch. 5 and FAA-H-8083-3C ch. 4:
// the stall speed rises with the square root of the weight (lift = weight at the stall angle of attack, so
// Vs ∝ √W), and the INDICATED stall speed does not change with altitude (the stall angle of attack gives a
// fixed dynamic pressure, which is what the airspeed indicator reads). Cessna 172S POH Sec. 5 gives its
// stall speeds at the 2,550 lb maximum only, so the weight card is a ratio against the same model's own
// flight at that weight; the 53 KCAS absolute lives in c172.test.js.
// What it catches that the POH-point stall cards do not: a stall speed fitted at one weight and one
// altitude can still drift with either (a density or mass term applied twice), and the game flies
// light and at Colorado-high fields.
import { describe, it, expect } from 'vitest';
import { AIRCRAFT_DATABASE } from '../../src/aircraft.js';
import { stallAoaDeg } from '../../src/aero.js';
import { makeBody, fly, speedHoldPilot } from './harness.js';

const c172 = AIRCRAFT_DATABASE.c172;
const LB_KG = 0.45359237;

// Decelerate 1 kt/s from 70 KIAS, wings level, idle, and report the IAS where α reaches the stall angle.
function stallKts(spec, altM) {
  const b = makeBody(spec, { kts: 70, altM, flaps: 0 });
  let kts = null;
  fly(b, spec, 60, speedHoldPilot((x) => Math.max(20, 70 - x.t)), (x) => {
    if (x.aoaDeg > stallAoaDeg(spec, 0)) { kts = x.iasKts; return true; }
    return false;
  });
  return kts;
}

describe('C172S stall speed scaling (validator)', () => {
  const base = stallKts(c172, 1500);

  it('the reference flight stalls in the air, near the POH 53 KCAS', () => {
    expect(base).not.toBeNull();
    expect(base).toBeGreaterThan(48);
    expect(base).toBeLessThan(58);
  });

  for (const lb of [2000, 2300]) {
    it(`${lb} lb stalls at √(${lb}/${(c172.massKg / LB_KG).toFixed(0)}) of the full-weight speed (FAA-H-8083-25B, ±3%)`, () => {
      const spec = { ...c172, massKg: lb * LB_KG };
      const v = stallKts(spec, 1500);
      const expected = base * Math.sqrt(spec.massKg / c172.massKg);
      console.log(`[stall scaling] ${lb} lb: ${v.toFixed(1)} KIAS vs √W law ${expected.toFixed(1)} (full weight ${base.toFixed(1)})`);
      expect(Math.abs(v - expected) / expected).toBeLessThan(0.03);
    });
  }

  it('the indicated stall speed holds from 1,500 m to 3,000 m (FAA-H-8083-25B: IAS stall is altitude-independent, ±3%)', () => {
    const hi = stallKts(c172, 3000);
    console.log(`[stall scaling] 1,500 m ${base.toFixed(1)} KIAS, 3,000 m ${hi.toFixed(1)} KIAS`);
    expect(Math.abs(hi - base) / base).toBeLessThan(0.03);
  });
});
